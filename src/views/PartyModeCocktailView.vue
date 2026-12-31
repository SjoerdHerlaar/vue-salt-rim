<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import OverlayLoader from "@/components/OverlayLoader.vue";
import PartyModeError from "@/components/PartyMode/PartyModeError.vue";
import { canChooseBottle, chooseBottles, getRecipeLines, getUsedBottles, type Bottle, type Choice, type RecipeLine } from "@/composables/partyMode/bottleChoice";
import { toHtml } from "@/composables/partyMode/instructions";
import type { MadeDrink } from "@/composables/partyMode/madeDrink";
import { useTitle } from "@/composables/title";
import { useSaltRimToast } from "@/composables/toast";
import { unitHandler } from "@/composables/useUnits";
import type { components } from "@/api/api";

type Cocktail = components["schemas"]["Cocktail"];

const MAX_DRINKS = 10;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const appState = new AppState();
const toast = useSaltRimToast();
const cocktail = ref<Cocktail | null>(null);
const lines = ref<RecipeLine[]>([]);
const drinks = ref(1);
// The bottles that someone picked. The choice follows them as long as there is enough.
const picked = ref<Choice>([]);
const isLoading = ref(false);
const isMaking = ref(false);
const hasError = ref(false);

const choice = computed(() => chooseBottles(lines.value, drinks.value, picked.value));
const canAddDrink = computed(() => drinks.value < MAX_DRINKS && chooseBottles(lines.value, drinks.value + 1) !== null);
const recipe = computed(() =>
    lines.value.map((line, index) => ({
        ...line,
        chosen: choice.value?.[index] ?? null,
        bottles: line.bottles.map((bottle) => ({ bottle, isPossible: canChooseBottle(lines.value, drinks.value, index, bottle) })),
    })),
);

load();

async function load() {
    isLoading.value = true;
    hasError.value = false;
    try {
        const [cocktailResponse, stockResponse] = await Promise.all([BarAssistantClient.getCocktail(route.params.id.toString()), BarAssistantClient.getBarStock(appState.bar.id)]);
        if (!cocktailResponse?.data || !stockResponse?.data) {
            throw new Error("Empty response");
        }
        cocktail.value = cocktailResponse.data;
        lines.value = getRecipeLines(cocktailResponse.data, stockResponse.data);
        useTitle(cocktailResponse.data.name);
    } catch (e) {
        console.error(e);
        hasError.value = true;
    } finally {
        isLoading.value = false;
    }
}

function pick(index: number, bottle: Bottle) {
    picked.value = lines.value.map((_, i) => (i === index ? bottle : (choice.value?.[i] ?? null)));
}

function printAmount(amount: Bottle["amount"]) {
    return unitHandler.print(amount, appState.defaultUnit, drinks.value).trim();
}

function printLeft(bottle: Bottle) {
    return bottle.totalMl === null ? "" : t("party-mode.bottle-left", { volume: unitHandler.print({ amount: bottle.totalMl, units: "ml" }, appState.defaultUnit) });
}

async function make() {
    if (!cocktail.value || !choice.value || isMaking.value) {
        return;
    }

    isMaking.value = true;
    try {
        const ingredients = getUsedBottles(lines.value, choice.value);
        // Without tracked stock there is nothing to take
        const change =
            ingredients.length > 0
                ? await BarAssistantClient.makeCocktail(appState.bar.id, { cocktail_id: cocktail.value.id, scale: drinks.value, require_enough_stock: true, ingredients })
                : undefined;
        const madeDrink: MadeDrink = {
            changeId: change?.data?.id ?? null,
            drinks: drinks.value,
            // An optional ingredient without enough left is not part of this drink
            ingredients: recipe.value
                .filter((line) => !line.optional || line.chosen !== null)
                .map((line) => ({ name: line.chosen?.name ?? line.name, amount: printAmount(line.chosen?.amount ?? line.amount), note: line.note })),
        };
        // Replaces this page, so that the back button doesn't lead to a second "I'm making this"
        await router.replace({ name: "party-mode.making", params: { id: cocktail.value.id }, state: { madeDrink: { ...madeDrink } } });
    } catch (e: any) {
        // 404 is a bottle that was removed
        if (e.status === 409 || e.status === 404) {
            toast.error(t("party-mode.just-ran-out", { name: cocktail.value.name }), { duration: 6000 });
            goBack();
        } else {
            console.error(e);
            toast.error(t("party-mode.load-error"), { duration: 6000 });
        }
    } finally {
        isMaking.value = false;
    }
}

function goBack() {
    // Going back also keeps the place in the list
    if (window.history.state?.back?.startsWith("/party-mode/cocktails")) {
        router.back();
    } else {
        router.push({ name: "party-mode.cocktails", query: route.query });
    }
}
</script>

<template>
    <div class="cocktail">
        <OverlayLoader v-if="isLoading" />
        <PartyModeError v-if="hasError" @retry="load" />
        <template v-else-if="cocktail">
            <div class="cocktail__intro">
                <img class="cocktail__image" :src="cocktail.images?.[0]?.url ?? '/no-cocktail.jpg'" alt="" />
                <button type="button" class="button button--outline cocktail__back" @click="goBack">{{ t("party-mode.all-cocktails") }}</button>
            </div>
            <div class="cocktail__recipe">
                <h1 class="cocktail__name">{{ cocktail.name }}</h1>
                <p v-if="cocktail.glass">{{ cocktail.glass.name }}</p>
                <p v-if="choice === null" class="cocktail__warning" role="alert">{{ t("party-mode.not-enough") }}</p>
                <div class="drinks" role="group" :aria-label="t('party-mode.drinks')">
                    <button type="button" class="drinks__button" :aria-label="t('party-mode.one-drink-less')" :disabled="drinks === 1" @click="drinks--">−</button>
                    <output class="drinks__count">{{ drinks }}</output>
                    <button type="button" class="drinks__button" :aria-label="t('party-mode.one-drink-more')" :disabled="!canAddDrink" @click="drinks++">+</button>
                </div>
                <ul class="ingredients">
                    <li v-for="(line, index) in recipe" :key="index" class="ingredient">
                        <div class="ingredient__line">
                            <span>
                                {{ line.bottles.length > 1 ? line.name : (line.chosen?.name ?? line.name) }}
                                <small v-if="line.optional">({{ t("party-mode.optional") }})</small>
                                <small v-if="line.note">{{ line.note }}</small>
                            </span>
                            <strong>{{ printAmount(line.chosen?.amount ?? line.amount) }}</strong>
                        </div>
                        <div v-if="line.bottles.length > 1" class="bottles" role="group" :aria-label="t('party-mode.choose-bottle', { name: line.name })">
                            <button
                                v-for="{ bottle, isPossible } in line.bottles"
                                :key="bottle.ingredientId"
                                type="button"
                                class="bottle"
                                :class="{ 'bottle--chosen': line.chosen?.ingredientId === bottle.ingredientId }"
                                :aria-pressed="line.chosen?.ingredientId === bottle.ingredientId"
                                :disabled="!isPossible"
                                @click="pick(index, bottle)"
                            >
                                {{ bottle.name }}
                                <small>{{ isPossible ? printLeft(bottle) : t("party-mode.too-little-left") }}</small>
                            </button>
                        </div>
                    </li>
                </ul>
                <h2 class="cocktail__heading">{{ t("instructions") }}</h2>
                <div class="has-markdown" v-html="toHtml(cocktail.instructions)"></div>
                <template v-if="cocktail.garnish">
                    <h2 class="cocktail__heading">{{ t("garnish") }}</h2>
                    <div class="has-markdown" v-html="toHtml(cocktail.garnish)"></div>
                </template>
                <div class="make">
                    <button type="button" class="button button--dark make__button" :disabled="choice === null || isMaking" @click="make">{{ t("party-mode.make") }}</button>
                </div>
            </div>
        </template>
    </div>
</template>

<style scoped>
.cocktail {
    position: relative;
    display: flex;
    flex: 1;
    align-items: flex-start;
    gap: 2rem;
    font-size: 1.2rem;
}

.cocktail__intro {
    display: flex;
    flex: 2;
    flex-direction: column;
    gap: var(--gap-size-3);
    position: sticky;
    top: var(--gap-size-3);
}

.cocktail__image {
    width: 100%;
    max-height: 65dvh;
    border-radius: var(--radius-3);
    object-fit: cover;
}

.cocktail__back {
    min-height: 56px;
    font-size: 1.25rem;
}

.cocktail__recipe {
    flex: 3;
    min-width: 0;
}

.cocktail__name {
    font-family: var(--font-heading);
    font-size: 2.5rem;
    font-weight: var(--fw-bold);
    line-height: 1.15;
}

.cocktail__heading {
    margin: 1.5rem 0 0.5rem;
    font-size: 1.4rem;
    font-weight: var(--fw-bold);
}

.cocktail__warning {
    margin-top: var(--gap-size-3);
    color: var(--clr-red-600);
    font-weight: var(--fw-bold);
}

.dark-theme .cocktail__warning {
    color: var(--clr-red-300);
}

.drinks {
    display: flex;
    align-items: center;
    margin: var(--gap-size-3) 0;
}

.drinks__button {
    width: 60px;
    height: 60px;
    border: 0;
    border-radius: 50%;
    background-color: var(--clr-purple-600);
    color: #fff;
    font-size: 2rem;
    line-height: 1;
    cursor: pointer;
    touch-action: manipulation;
}

.drinks__button:disabled {
    opacity: 0.35;
    cursor: default;
}

.drinks__count {
    min-width: 72px;
    font-size: 2rem;
    font-weight: var(--fw-bold);
    text-align: center;
}

.ingredients {
    margin: 0;
    padding: 0;
    list-style: none;
}

.ingredient {
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--clr-gray-300);
}

.ingredient__line {
    display: flex;
    justify-content: space-between;
    gap: var(--gap-size-3);
}

.ingredient__line strong {
    flex-shrink: 0;
}

.bottles {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-size-2);
    margin-top: 0.5rem;
}

.bottle {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 60px;
    padding: 0.5rem 1rem;
    border: 2px solid var(--clr-gray-400);
    border-radius: var(--radius-3);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
}

.bottle--chosen {
    border-color: var(--clr-purple-600);
    background-color: var(--clr-purple-600);
    color: #fff;
}

.bottle:disabled {
    opacity: 0.5;
    cursor: default;
}

/* Always in view, also with a long recipe */
.make {
    position: sticky;
    bottom: 0;
    padding: var(--gap-size-3) 0;
    background-color: var(--clr-body-bg);
}

.make__button {
    width: 100%;
    min-height: 72px;
    font-size: 1.5rem;
}

@media (orientation: portrait) {
    .cocktail {
        flex-direction: column;
        align-items: stretch;
    }

    .cocktail__intro {
        position: static;
    }

    .cocktail__image {
        max-height: 35dvh;
    }
}
</style>

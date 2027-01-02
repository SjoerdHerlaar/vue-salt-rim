<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import OverlayLoader from "@/components/OverlayLoader.vue";
import IngredientSearch from "@/components/PartyMode/IngredientSearch.vue";
import NewBottleForm from "@/components/PartyMode/NewBottleForm.vue";
import PartyModeError from "@/components/PartyMode/PartyModeError.vue";
import { addedBottle, BOTTLE_SIZES, FILL_LEVELS, type ChosenIngredient, type FillLevel, type Ingredient } from "@/composables/partyMode/newBottle";
import { useTitle } from "@/composables/title";
import { useSaltRimToast } from "@/composables/toast";
import { unitHandler } from "@/composables/useUnits";

type Step = "barcode" | "ingredient" | "new" | "level" | "check";

const PER_PAGE = 200;

const { t } = useI18n();
const router = useRouter();
const toast = useSaltRimToast();
const appState = new AppState();

// The steps that someone went through, the last one is on the screen
const steps = ref<Step[]>(["barcode"]);
const ingredients = ref<Ingredient[]>([]);
const isAllowed = ref(true);
const isLoading = ref(false);
const hasError = ref(false);
const isBusy = ref(false);

const barcodeInput = useTemplateRef<HTMLInputElement>("barcodeInput");
const barcode = ref("");
const isBarcodeInvalid = ref(false);
const search = ref("");
const ingredient = ref<ChosenIngredient | null>(null);
const bottleSize = ref<number | "">(700);
const fillLevel = ref<FillLevel>("full");
// Made by an earlier try that failed after this, so that a second try doesn't make it again
const newIngredient = ref<{ id: number; key: string } | null>(null);

const step = computed(() => steps.value[steps.value.length - 1]);
const needsIngredients = computed(() => step.value === "ingredient" || step.value === "new");
const isSizeValid = computed(() => Number(bottleSize.value) > 0 && Number(bottleSize.value) <= 100_000);

useTitle(t("party-mode.add-bottle"));
load();

// The barcode can be typed or scanned while the ingredients are still loading
onMounted(() => barcodeInput.value?.focus());

async function load() {
    isLoading.value = true;
    hasError.value = false;
    try {
        // The bar in the app state can be older than the last change of the settings
        const [bar, found] = await Promise.all([BarAssistantClient.getBar(appState.bar.id), getAllIngredients()]);
        if (!bar?.data) {
            throw new Error("Empty response");
        }
        isAllowed.value = bar.data.access.can_add_bottles;
        ingredients.value = found;
    } catch (e) {
        console.error(e);
        hasError.value = true;
    } finally {
        isLoading.value = false;
    }
}

/** Everything at once, so that searching is instant */
async function getAllIngredients() {
    const found: Ingredient[] = [];
    let page = 1;
    let lastPage = 1;
    do {
        const response = await BarAssistantClient.getIngredients({ include: "parentIngredient", per_page: PER_PAGE, page });
        found.push(...(response?.data ?? []));
        lastPage = response?.meta?.last_page ?? 1;
        page++;
    } while (page <= lastPage);

    return found;
}

function goTo(next: Step) {
    steps.value.push(next);
}

async function checkBarcode() {
    isBarcodeInvalid.value = false;
    const value = barcode.value.trim();
    if (!value || isBusy.value) {
        return;
    }

    isBusy.value = true;
    try {
        const product = (await BarAssistantClient.getBarcodeProduct(appState.bar.id, value))?.data;
        if (!product) {
            throw new Error("Empty response");
        }
        ingredient.value = { id: product.ingredient.id, name: product.ingredient.name, strength: null, type: null };
        bottleSize.value = product.bottle_size_ml;
        goTo("level");
    } catch (e: any) {
        if (e.status === 404) {
            goTo("ingredient");
        } else if (e.status === 422) {
            isBarcodeInvalid.value = true;
        } else {
            showError(e);
        }
    } finally {
        isBusy.value = false;
    }
}

function skipBarcode() {
    barcode.value = "";
    isBarcodeInvalid.value = false;
    goTo("ingredient");
}

function choose(chosen: ChosenIngredient) {
    ingredient.value = chosen;
    goTo("level");
}

async function getIngredientId(chosen: ChosenIngredient): Promise<number> {
    if (chosen.id !== null) {
        return chosen.id;
    }

    const key = JSON.stringify(chosen);
    if (newIngredient.value?.key !== key) {
        const id = await BarAssistantClient.saveIngredient({ name: chosen.name, strength: chosen.strength ?? 0, parent_ingredient_id: chosen.type?.id ?? null });
        newIngredient.value = { id: Number(id), key };
    }

    return newIngredient.value.id;
}

async function add() {
    if (!ingredient.value || isBusy.value) {
        return;
    }

    isBusy.value = true;
    try {
        const size = Number(bottleSize.value);
        const ingredientId = await getIngredientId(ingredient.value);
        const change = await BarAssistantClient.addBottles(appState.bar.id, {
            ingredient_id: ingredientId,
            bottle_size_ml: size,
            count: 1,
            open_volume_ml: fillLevel.value === "full" ? null : Math.round(size * FILL_LEVELS[fillLevel.value] * 100) / 100,
            // Someone who brings a bottle doesn't know what is in the one that is already open
            keep_open_bottle: true,
            barcode: barcode.value.trim() || null,
        });
        addedBottle.value = {
            name: ingredient.value.name,
            changeId: change?.data?.id ?? null,
            newIngredientId: ingredient.value.id === null ? ingredientId : null,
        };
        // Replaces this page, so that going back doesn't add the bottle twice
        await router.replace({ name: "party-mode" });
    } catch (e) {
        showError(e);
    } finally {
        isBusy.value = false;
    }
}

function showError(e: unknown) {
    console.error(e);
    toast.error(t("party-mode.load-error"), { duration: 6000 });
}

function formatSize(size: number) {
    return unitHandler.print({ amount: size, units: "ml" }, "ml");
}
</script>

<template>
    <div class="add-bottle">
        <OverlayLoader v-if="isBusy || (isLoading && needsIngredients)" />
        <PartyModeError v-if="hasError" @retry="load" />
        <p v-else-if="!isAllowed" class="add-bottle__message">{{ t("party-mode.bottle.not-allowed") }}</p>
        <template v-else>
            <button v-if="steps.length > 1" type="button" class="button button--outline add-bottle__back" :disabled="isBusy" @click="steps.pop()">
                {{ t("party-mode.bottle.back") }}
            </button>

            <form v-if="step === 'barcode'" class="step" @submit.prevent="checkBarcode">
                <h1 class="step__title">{{ t("party-mode.bottle.scan-barcode") }}</h1>
                <label for="party-barcode">{{ t("party-mode.bottle.barcode-hint") }}</label>
                <input
                    id="party-barcode"
                    ref="barcodeInput"
                    v-model="barcode"
                    class="form-input step__input"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    @input="isBarcodeInvalid = false"
                />
                <p v-if="isBarcodeInvalid" class="step__warning" role="alert">{{ t("party-mode.bottle.barcode-invalid") }}</p>
                <div class="step__actions">
                    <button type="button" class="button button--outline step__next" @click="skipBarcode">{{ t("party-mode.bottle.no-barcode") }}</button>
                    <button type="submit" class="button button--dark step__next" :disabled="!barcode.trim() || isBusy">{{ t("party-mode.bottle.next") }}</button>
                </div>
            </form>

            <div v-else-if="step === 'ingredient'" class="step">
                <h1 class="step__title">{{ t("party-mode.bottle.which") }}</h1>
                <IngredientSearch
                    v-model:search="search"
                    :ingredients="ingredients"
                    :label="t('party-mode.bottle.search')"
                    @selected="choose({ id: $event.id, name: $event.name, strength: null, type: null })"
                />
                <div class="step__sticky">
                    <button type="button" class="button button--dark step__next" @click="goTo('new')">{{ t("party-mode.bottle.not-in-list") }}</button>
                </div>
            </div>

            <div v-else-if="step === 'new'" class="step">
                <h1 class="step__title">{{ t("party-mode.bottle.new") }}</h1>
                <NewBottleForm :ingredients="ingredients" :initial-name="search" :initial="ingredient?.id === null ? ingredient : null" @selected="choose" />
            </div>

            <form v-else-if="step === 'level'" class="step" @submit.prevent="goTo('check')">
                <h1 class="step__title">{{ ingredient?.name }}</h1>
                <button v-if="steps[steps.length - 2] === 'barcode'" type="button" class="step__link" @click="goTo('ingredient')">{{ t("party-mode.bottle.wrong-bottle") }}</button>
                <h2 class="step__heading">{{ t("party-mode.bottle.size") }}</h2>
                <div class="choices" role="group" :aria-label="t('party-mode.bottle.size')">
                    <button
                        v-for="size in BOTTLE_SIZES"
                        :key="size"
                        type="button"
                        class="choice"
                        :class="{ 'choice--chosen': size === bottleSize }"
                        :aria-pressed="size === bottleSize"
                        @click="bottleSize = size"
                    >
                        {{ formatSize(size) }}
                    </button>
                </div>
                <label class="step__other-size">
                    {{ t("party-mode.bottle.other-size") }}
                    <input v-model="bottleSize" class="form-input step__input" type="number" inputmode="decimal" min="0.01" max="100000" step="0.01" autocomplete="off" required />
                </label>
                <h2 class="step__heading">{{ t("party-mode.bottle.level") }}</h2>
                <div class="choices" role="group" :aria-label="t('party-mode.bottle.level')">
                    <button
                        v-for="(_, level) in FILL_LEVELS"
                        :key="level"
                        type="button"
                        class="choice"
                        :class="{ 'choice--chosen': level === fillLevel }"
                        :aria-pressed="level === fillLevel"
                        @click="fillLevel = level"
                    >
                        {{ t(`party-mode.bottle.levels.${level}`) }}
                    </button>
                </div>
                <button type="submit" class="button button--dark step__next" :disabled="!isSizeValid">{{ t("party-mode.bottle.next") }}</button>
            </form>

            <div v-else-if="ingredient" class="step">
                <h1 class="step__title">{{ t("party-mode.bottle.check") }}</h1>
                <dl class="summary">
                    <dt>{{ t("party-mode.bottle.bottle") }}</dt>
                    <dd>{{ ingredient.name }}</dd>
                    <template v-if="ingredient.id === null">
                        <dt>{{ t("party-mode.bottle.type-short") }}</dt>
                        <dd>{{ ingredient.type?.name ?? t("party-mode.bottle.type-unknown") }}</dd>
                        <dt>{{ t("party-mode.bottle.strength-short") }}</dt>
                        <dd>{{ ingredient.strength }}%</dd>
                    </template>
                    <dt>{{ t("party-mode.bottle.size-short") }}</dt>
                    <dd>{{ formatSize(Number(bottleSize)) }}</dd>
                    <dt>{{ t("party-mode.bottle.level") }}</dt>
                    <dd>{{ t(`party-mode.bottle.levels.${fillLevel}`) }}</dd>
                    <template v-if="barcode.trim()">
                        <dt>{{ t("party-mode.bottle.barcode") }}</dt>
                        <dd>{{ barcode.trim() }}</dd>
                    </template>
                </dl>
                <button type="button" class="button button--dark step__next" :disabled="isBusy" @click="add">{{ t("party-mode.bottle.add") }}</button>
            </div>
        </template>
    </div>
</template>

<style scoped>
.add-bottle {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--gap-size-3);
    font-size: 1.25rem;
}

.add-bottle__message {
    width: 100%;
    padding: 3rem 0;
    text-align: center;
}

.add-bottle__back {
    min-height: 52px;
    font-size: 1.15rem;
}

.step {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-3);
    width: 100%;
    max-width: 900px;
    margin: 0 auto;
}

.step__title {
    font-family: var(--font-heading);
    font-size: 2.5rem;
    font-weight: var(--fw-bold);
    line-height: 1.15;
}

.step__heading {
    font-weight: var(--fw-bold);
}

.step__input {
    min-height: 56px;
    font-size: 1.25rem;
}

.step__other-size {
    display: flex;
    align-items: center;
    gap: var(--gap-size-3);
}

.step__other-size .step__input {
    width: 160px;
}

.step__warning {
    color: var(--clr-red-600);
    font-weight: var(--fw-bold);
}

.dark-theme .step__warning {
    color: var(--clr-red-300);
}

.step__link {
    align-self: flex-start;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
}

.step__actions {
    display: flex;
    gap: var(--gap-size-3);
}

.step__actions > * {
    flex: 1;
}

/* Always in view, also with a long list */
.step :deep(.step__sticky) {
    position: sticky;
    bottom: 0;
    padding: var(--gap-size-3) 0;
    background-color: var(--clr-body-bg);
}

.step :deep(.step__sticky > *) {
    width: 100%;
}

.step :deep(.step__next) {
    min-height: 72px;
    font-size: 1.5rem;
}

.step :deep(.choices) {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-size-2);
}

.step :deep(.choice) {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 60px;
    padding: 0.5rem 1.25rem;
    border: 2px solid var(--clr-gray-400);
    border-radius: var(--radius-3);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
}

.step :deep(.choice--chosen) {
    border-color: var(--clr-purple-600);
    background-color: var(--clr-purple-600);
    color: #fff;
}

.summary {
    display: grid;
    grid-template-columns: auto 1fr;
    margin: 0;
    font-size: 1.5rem;
}

.summary dt,
.summary dd {
    margin: 0;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--clr-gray-300);
}

.summary dd {
    padding-left: 2rem;
    font-weight: var(--fw-bold);
    overflow-wrap: anywhere;
}
</style>

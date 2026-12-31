<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import OverlayLoader from "@/components/OverlayLoader.vue";
import PartyModeError from "@/components/PartyMode/PartyModeError.vue";
import { toHtml } from "@/composables/partyMode/instructions";
import { getMadeDrink } from "@/composables/partyMode/madeDrink";
import { useTitle } from "@/composables/title";
import { useSaltRimToast } from "@/composables/toast";
import type { components } from "@/api/api";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const toast = useSaltRimToast();
const appState = new AppState();
const madeDrink = getMadeDrink();
const cocktail = ref<components["schemas"]["Cocktail"] | null>(null);
const isLoading = ref(false);
const isCancelling = ref(false);
const isTooLate = ref(false);
const hasError = ref(false);

if (madeDrink) {
    load();
} else {
    // Only an address that someone typed has no drink
    router.replace({ name: "party-mode.cocktail", params: { id: route.params.id.toString() } });
}

async function load() {
    isLoading.value = true;
    hasError.value = false;
    try {
        const response = await BarAssistantClient.getCocktail(route.params.id.toString());
        if (!response?.data) {
            throw new Error("Empty response");
        }
        cocktail.value = response.data;
        useTitle(response.data.name);
    } catch (e) {
        console.error(e);
        hasError.value = true;
    } finally {
        isLoading.value = false;
    }
}

function goToMainMenu() {
    // Replaces this page, so that the next guest can't go back and cancel this drink
    router.replace({ name: "party-mode" });
}

async function cancel() {
    isCancelling.value = true;
    try {
        if (madeDrink?.changeId) {
            await BarAssistantClient.undoStockChange(appState.bar.id, madeDrink.changeId);
        }
        toast.default(t("party-mode.cancelled", { name: cocktail.value?.name ?? "" }), { duration: 4000 });
        goToMainMenu();
    } catch (e: any) {
        if (e.status === 409) {
            isTooLate.value = true;
        } else {
            console.error(e);
            toast.error(t("party-mode.load-error"), { duration: 6000 });
        }
    } finally {
        isCancelling.value = false;
    }
}
</script>

<template>
    <div class="making">
        <OverlayLoader v-if="isLoading" />
        <PartyModeError v-if="hasError" @retry="load" />
        <template v-else-if="cocktail && madeDrink">
            <h1 class="making__name">{{ cocktail.name }}</h1>
            <p>
                {{ t("party-mode.making", { count: madeDrink.drinks }, madeDrink.drinks) }}<template v-if="cocktail.glass"> · {{ cocktail.glass.name }}</template>
            </p>
            <div class="making__recipe">
                <ul class="ingredients">
                    <li v-for="(ingredient, index) in madeDrink.ingredients" :key="index" class="ingredient">
                        <span>
                            {{ ingredient.name }}
                            <small v-if="ingredient.note">{{ ingredient.note }}</small>
                        </span>
                        <strong>{{ ingredient.amount }}</strong>
                    </li>
                </ul>
                <div class="steps">
                    <div class="has-markdown" v-html="toHtml(cocktail.instructions)"></div>
                    <template v-if="cocktail.garnish">
                        <h2 class="steps__heading">{{ t("garnish") }}</h2>
                        <div class="has-markdown" v-html="toHtml(cocktail.garnish)"></div>
                    </template>
                </div>
            </div>
            <div class="actions">
                <p v-if="isTooLate" class="actions__warning" role="alert">{{ t("party-mode.cancel-too-late") }}</p>
                <button v-else type="button" class="button button--outline actions__button" :disabled="isCancelling" @click="cancel">{{ t("party-mode.cancel") }}</button>
                <button type="button" class="button button--dark actions__button" :disabled="isCancelling" @click="goToMainMenu">{{ t("party-mode.done") }}</button>
            </div>
        </template>
    </div>
</template>

<style scoped>
.making {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    font-size: 1.5rem;
}

.making__name {
    font-family: var(--font-heading);
    font-size: 3rem;
    font-weight: var(--fw-bold);
    line-height: 1.15;
}

.making__recipe {
    display: grid;
    flex: 1;
    grid-template-columns: 2fr 3fr;
    align-content: start;
    gap: 3rem;
    margin-top: 1.5rem;
}

.ingredients {
    margin: 0;
    padding: 0;
    list-style: none;
}

.ingredient {
    display: flex;
    justify-content: space-between;
    gap: var(--gap-size-3);
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--clr-gray-300);
}

.ingredient strong {
    flex-shrink: 0;
}

.steps__heading {
    margin: 1.5rem 0 0.5rem;
    font-weight: var(--fw-bold);
}

/* Always in view, also with a long recipe */
.actions {
    position: sticky;
    bottom: 0;
    display: flex;
    align-items: center;
    gap: var(--gap-size-3);
    padding: var(--gap-size-3) 0;
    background-color: var(--clr-body-bg);
}

.actions__button,
.actions__warning {
    flex: 1;
}

.actions__button {
    min-height: 72px;
    font-size: 1.5rem;
}

.actions__warning {
    font-size: 1.2rem;
}

@media (orientation: portrait) {
    .making__recipe {
        grid-template-columns: 1fr;
        gap: 1.5rem;
    }
}
</style>

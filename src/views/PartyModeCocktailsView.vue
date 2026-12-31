<script setup lang="ts">
import { computed, onActivated, ref } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink, useRoute, useRouter } from "vue-router";
import BarAssistantClient from "@/api/BarAssistantClient";
import IconClose from "@/components/Icons/IconClose.vue";
import OverlayLoader from "@/components/OverlayLoader.vue";
import PartyModeError from "@/components/PartyMode/PartyModeError.vue";
import { filterCocktails, findUsefulFilters } from "@/composables/partyMode/cocktailFilters";
import { useTitle } from "@/composables/title";
import type { components } from "@/api/api";

type Cocktail = components["schemas"]["Cocktail"];

const PER_PAGE = 200;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const cocktails = ref<Cocktail[]>([]);
const isLoading = ref(false);
const hasError = ref(false);

// Kept in the address, so they are still there when someone comes back from a cocktail
const search = computed({
    get: () => route.query.search?.toString() ?? "",
    set: (value) => updateQuery({ search: value || undefined }),
});
const activeFilter = computed(() => route.query.filter?.toString() ?? null);
const filters = computed(() => findUsefulFilters(cocktails.value));
const shown = computed(() => filterCocktails(cocktails.value, search.value, activeFilter.value));

load();

// The layout keeps this page alive. The stock can be different when someone comes back.
onActivated(() => {
    useTitle(t("party-mode.make-cocktail"));
    if (cocktails.value.length > 0) {
        load();
    }
});

function updateQuery(changes: Record<string, string | undefined>) {
    router.replace({ query: { ...route.query, ...changes } });
}

function toggleFilter(filter: string) {
    updateQuery({ filter: activeFilter.value === filter ? undefined : filter });
}

/** Everything at once, so that searching is instant and there are only filters with a result */
async function load() {
    isLoading.value = true;
    hasError.value = false;
    try {
        const found: Cocktail[] = [];
        let page = 1;
        let lastPage = 1;
        do {
            const response = await BarAssistantClient.getCocktails({
                "filter[enough_stock]": true,
                include: "images,ingredients.ingredient",
                sort: "name",
                per_page: PER_PAGE,
                page,
            });
            found.push(...(response?.data ?? []));
            lastPage = response?.meta?.last_page ?? 1;
            page++;
        } while (page <= lastPage);
        cocktails.value = found;
    } catch (e) {
        console.error(e);
        // The list from before is better than none
        hasError.value = cocktails.value.length === 0;
    } finally {
        isLoading.value = false;
    }
}
</script>

<template>
    <div class="cocktails">
        <OverlayLoader v-if="isLoading && cocktails.length === 0" />
        <PartyModeError v-if="hasError" @retry="load" />
        <template v-else-if="cocktails.length > 0">
            <div class="search">
                <input
                    v-model="search"
                    class="form-input search__input"
                    type="text"
                    enterkeyhint="search"
                    autocomplete="off"
                    :placeholder="t('party-mode.search')"
                    :aria-label="t('party-mode.search')"
                />
                <button v-if="search" type="button" class="search__clear" :aria-label="t('party-mode.clear-search')" @click="search = ''">
                    <IconClose />
                </button>
            </div>
            <div v-if="filters.length > 0" class="filters" role="group" :aria-label="t('party-mode.filters')">
                <button
                    v-for="filter in filters"
                    :key="filter"
                    type="button"
                    class="filter"
                    :class="{ 'filter--active': filter === activeFilter }"
                    :aria-pressed="filter === activeFilter"
                    @click="toggleFilter(filter)"
                >
                    {{ t(`party-mode.filter.${filter}`) }}
                </button>
            </div>
            <div class="grid">
                <RouterLink v-for="cocktail in shown" :key="cocktail.id" class="card" :to="{ name: 'party-mode.cocktail', params: { id: cocktail.id }, query: route.query }">
                    <img class="card__image" :src="cocktail.images?.[0]?.url ?? '/no-cocktail.jpg'" alt="" loading="lazy" />
                    <span class="card__name">{{ cocktail.name }}</span>
                </RouterLink>
            </div>
            <p v-if="shown.length === 0" class="empty">{{ t("party-mode.nothing-found") }}</p>
        </template>
        <p v-else-if="!isLoading" class="empty">{{ t("party-mode.nothing-available") }}</p>
    </div>
</template>

<style scoped>
.cocktails {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--gap-size-3);
}

.search {
    position: relative;
}

.search__input {
    width: 100%;
    min-height: 56px;
    font-size: 1.25rem;
}

.search__clear {
    position: absolute;
    top: 0;
    right: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 100%;
    border: 0;
    background: none;
    color: var(--clr-gray-700);
    cursor: pointer;
}

.search__clear svg {
    width: 28px;
    height: 28px;
}

.filters {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-size-2);
}

.filter {
    min-height: 52px;
    padding: 0 1.5rem;
    border: 2px solid var(--clr-purple-600);
    border-radius: 26px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 1.15rem;
    font-weight: var(--fw-bold);
    cursor: pointer;
    touch-action: manipulation;
}

.filter--active {
    background-color: var(--clr-purple-600);
    color: #fff;
}

.grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: var(--gap-size-3);
}

.card {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--radius-3);
    background-color: var(--clr-gray-50);
    box-shadow: var(--shadow-elevation-low);
    color: inherit;
    text-decoration: none;
    touch-action: manipulation;
}

.dark-theme .card {
    background-color: var(--clr-gray-800);
    box-shadow: var(--shadow-elevation-low-dark);
}

.card__image {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
}

.card__name {
    padding: 0.75rem 1rem 1rem;
    font-size: 1.25rem;
    font-weight: var(--fw-bold);
    line-height: 1.25;
}

.empty {
    padding: 3rem 0;
    font-size: 1.25rem;
    text-align: center;
}
</style>

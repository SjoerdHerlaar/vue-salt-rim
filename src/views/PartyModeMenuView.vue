<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";
import IconCocktail from "@/components/Icons/IconCocktail.vue";
import IconIngredients from "@/components/Icons/IconIngredients.vue";
import BottleAdded from "@/components/PartyMode/BottleAdded.vue";
import { useTitle } from "@/composables/title";

const { t } = useI18n();

useTitle(t("party-mode.title"));
</script>

<template>
    <div class="menu">
        <BottleAdded />
        <nav class="tiles">
            <RouterLink class="tile" :to="{ name: 'party-mode.cocktails' }">
                <IconCocktail aria-hidden="true" />
                {{ t("party-mode.make-cocktail") }}
            </RouterLink>
            <RouterLink class="tile" :to="{ name: 'party-mode.add-bottle' }">
                <IconIngredients aria-hidden="true" />
                {{ t("party-mode.add-bottle") }}
            </RouterLink>
        </nav>
    </div>
</template>

<style scoped>
.menu {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--gap-size-3);
}

.tiles {
    display: grid;
    flex: 1;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap-size-3);
}

.tile {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1.5rem;
    border-radius: var(--radius-3);
    background-color: var(--clr-purple-600);
    box-shadow: var(--shadow-elevation-medium);
    color: #fff;
    font-size: 2rem;
    font-weight: var(--fw-bold);
    text-align: center;
    text-decoration: none;
    touch-action: manipulation;
    user-select: none;
}

.tile:active {
    background-color: var(--clr-purple-800);
}

.tile svg {
    width: 140px;
    height: 140px;
}

@media (orientation: portrait) {
    .tiles {
        grid-template-columns: 1fr;
        grid-template-rows: 1fr 1fr;
    }
}
</style>

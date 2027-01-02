<script setup lang="ts">
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";
import { searchIngredients, type Ingredient } from "@/composables/partyMode/newBottle";

const props = defineProps<{ ingredients: Ingredient[]; label: string; /** Without what is on the shelf */ hideUntilSearch?: boolean }>();
const search = defineModel<string>("search", { default: "" });
const emit = defineEmits<{ selected: [ingredient: Ingredient] }>();

const { t } = useI18n();
const id = useId();
const results = computed(() => (props.hideUntilSearch && !search.value.trim() ? [] : searchIngredients(props.ingredients, search.value)));
</script>

<template>
    <div class="ingredient-search">
        <label class="ingredient-search__label" :for="id">{{ label }}</label>
        <input :id="id" v-model="search" class="form-input ingredient-search__input" type="text" enterkeyhint="search" autocomplete="off" @keydown.enter.prevent />
        <div class="choices">
            <button v-for="ingredient in results" :key="ingredient.id" type="button" class="choice" @click="emit('selected', ingredient)">
                {{ ingredient.name }}
                <small v-if="ingredient.hierarchy?.parent_ingredient">{{ ingredient.hierarchy.parent_ingredient.name }}</small>
            </button>
        </div>
        <p v-if="search.trim() && results.length === 0" role="status">{{ t("party-mode.bottle.nothing-found") }}</p>
    </div>
</template>

<style scoped>
.ingredient-search {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-2);
}

.ingredient-search__label {
    font-weight: var(--fw-bold);
}

.ingredient-search__input {
    min-height: 56px;
    font-size: 1.25rem;
}
</style>

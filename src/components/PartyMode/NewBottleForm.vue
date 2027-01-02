<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import IngredientSearch from "@/components/PartyMode/IngredientSearch.vue";
import { findByName, findCommonTypes, type ChosenIngredient, type Ingredient } from "@/composables/partyMode/newBottle";

const props = defineProps<{ ingredients: Ingredient[]; initialName: string; /** What was filled in before going back */ initial: ChosenIngredient | null }>();
const emit = defineEmits<{ selected: [ingredient: ChosenIngredient] }>();

const { t } = useI18n();
const name = ref(props.initial?.name ?? props.initialName);
const type = ref(props.initial?.type ?? null);
const isTypeUnknown = ref(props.initial !== null && props.initial.type === null);
const typeSearch = ref("");
// A number input gives an empty string when it is cleared
const strength = ref<number | "">(props.initial?.strength ?? "");

const commonTypes = computed(() => findCommonTypes(props.ingredients));
const isTypeChosen = computed(() => type.value !== null || isTypeUnknown.value);

function chooseType(ingredient: Ingredient | null) {
    type.value = ingredient && { id: ingredient.id, name: ingredient.name };
    isTypeUnknown.value = ingredient === null;
    typeSearch.value = "";
}

function submit() {
    // The same name twice would split the stock over two ingredients
    const existing = findByName(props.ingredients, name.value);
    emit("selected", {
        id: existing?.id ?? null,
        name: existing?.name ?? name.value.trim(),
        strength: Number(strength.value),
        type: type.value,
    });
}
</script>

<template>
    <form class="new-bottle" @submit.prevent="submit">
        <div>
            <label class="new-bottle__label" for="new-bottle-name">{{ t("party-mode.bottle.name") }}</label>
            <input id="new-bottle-name" v-model="name" class="form-input new-bottle__input" type="text" maxlength="100" autocomplete="off" pattern=".*\S.*" required />
        </div>
        <div>
            <label class="new-bottle__label" for="new-bottle-strength">{{ t("party-mode.bottle.strength") }}</label>
            <input
                id="new-bottle-strength"
                v-model="strength"
                class="form-input new-bottle__input"
                type="number"
                inputmode="decimal"
                min="0"
                max="100"
                step="0.1"
                autocomplete="off"
                aria-describedby="new-bottle-strength-hint"
                required
            />
            <p id="new-bottle-strength-hint">{{ t("party-mode.bottle.strength-hint") }}</p>
        </div>
        <div>
            <p class="new-bottle__label">{{ t("party-mode.bottle.type") }}</p>
            <p v-if="type" class="new-bottle__type" role="status">{{ type.name }}</p>
            <div class="choices" role="group" :aria-label="t('party-mode.bottle.type')">
                <button
                    v-for="commonType in commonTypes"
                    :key="commonType.id"
                    type="button"
                    class="choice"
                    :class="{ 'choice--chosen': type?.id === commonType.id }"
                    :aria-pressed="type?.id === commonType.id"
                    @click="chooseType(commonType)"
                >
                    {{ commonType.name }}
                </button>
                <button type="button" class="choice" :class="{ 'choice--chosen': isTypeUnknown }" :aria-pressed="isTypeUnknown" @click="chooseType(null)">
                    {{ t("party-mode.bottle.type-unknown") }}
                </button>
            </div>
        </div>
        <IngredientSearch v-model:search="typeSearch" :ingredients="ingredients" :label="t('party-mode.bottle.type-search')" hide-until-search @selected="chooseType" />
        <div class="step__sticky">
            <button type="submit" class="button button--dark step__next" :disabled="!isTypeChosen">{{ t("party-mode.bottle.next") }}</button>
        </div>
    </form>
</template>

<style scoped>
.new-bottle {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-3);
}

.new-bottle__label {
    display: block;
    margin-bottom: var(--gap-size-2);
    font-weight: var(--fw-bold);
}

.new-bottle__input {
    width: 100%;
    min-height: 56px;
    font-size: 1.25rem;
}

.new-bottle__type {
    margin-bottom: var(--gap-size-2);
}
</style>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import OverlayLoader from "@/components/OverlayLoader.vue";
import { useSaltRimToast } from "@/composables/toast";
import { unitHandler } from "@/composables/useUnits";
import { useBarStock, type IngredientStock } from "@/composables/bar/useBarStock";
import { useLowStockToast } from "@/composables/bar/useLowStockToast";
import { useStockFormat } from "@/composables/bar/useStockFormat";
import type { components } from "@/api/api";

type Cocktail = components["schemas"]["Cocktail"];
type CocktailIngredient = components["schemas"]["CocktailIngredient"];

interface Bottle {
    name: string;
    amount: string;
    stock: IngredientStock;
}

const props = defineProps<{ cocktail: Cocktail; scaleFactor: number; units: string }>();
const emit = defineEmits<{ made: [changeId: string | null]; closed: [] }>();

const { t } = useI18n();
const toast = useSaltRimToast();
const appState = new AppState();
const { refreshStock, stockOf } = useBarStock();
const { formatBottle, formatLevel } = useStockFormat();
const { notifyLowStock } = useLowStockToast();
const isLoading = ref(false);
// The chosen bottle per recipe ingredient, null when it should not be subtracted
const chosen = ref<Record<number, Bottle | null>>({});

const recipe = computed(() => (props.cocktail.ingredients ?? []).map((line) => ({ ingredient: line.ingredient, bottles: findBottles(line) })));
const inStock = computed(() => recipe.value.filter((line) => line.bottles.length > 0));
const notInStock = computed(() => recipe.value.filter((line) => line.bottles.length === 0));
const used = computed(() =>
    inStock.value.flatMap(({ ingredient }) => {
        const bottle = chosen.value[ingredient.id];

        return bottle ? [{ recipe_ingredient_id: ingredient.id, ingredient_id: bottle.stock.ingredient_id, bottle_size_ml: bottle.stock.bottle_size_ml }] : [];
    }),
);

/** Bottles that can be used for a line of the recipe: the ingredient itself first, then its variants and substitutes */
function findBottles(line: CocktailIngredient): Bottle[] {
    // Units like "leaves" have no volume, the backend skips them
    if (line.formatted.ml.units !== "ml" && !/topup|to top/i.test(line.units)) {
        return [];
    }

    const candidates = [
        { ingredient: line.ingredient, amount: line },
        ...(line.is_specified ? [] : (line.variants_in_shelf ?? [])).map((variant) => ({ ingredient: variant, amount: line })),
        ...(line.substitutes ?? []).map((sub) => ({ ingredient: sub.ingredient, amount: sub.amount !== null && sub.units !== null ? sub : line })),
    ];
    const unique = candidates.filter((c, index) => candidates.findIndex((other) => other.ingredient.id === c.ingredient.id) === index);

    return unique.flatMap(({ ingredient, amount }) =>
        stockOf(ingredient.id)
            .filter((stock) => stock.total_ml > 0)
            .map((stock) => ({
                name: ingredient.name,
                // Only the lower amount of a range is subtracted
                amount: unitHandler.print({ amount: amount.amount, units: amount.units }, props.units, props.scaleFactor),
                stock,
            })),
    );
}

async function load() {
    isLoading.value = true;
    await refreshStock();
    chosen.value = Object.fromEntries(inStock.value.map((line) => [line.ingredient.id, line.bottles[0]]));
    isLoading.value = false;
}

async function submit() {
    isLoading.value = true;
    try {
        const change = await BarAssistantClient.makeCocktail(appState.bar.id, { cocktail_id: props.cocktail.id, scale: props.scaleFactor, ingredients: used.value });
        toast.default(t("stock.cocktail-made", { name: props.cocktail.name }));
        notifyLowStock(change?.data);
        emit("made", change?.data.id ?? null);
    } catch (e: any) {
        toast.error(e.message);
    } finally {
        isLoading.value = false;
    }
}

load();
</script>

<template>
    <form @submit.prevent="submit">
        <OverlayLoader v-if="isLoading" />
        <div class="dialog-title">{{ t("stock.make-cocktail") }}</div>
        <p v-if="inStock.length > 0">{{ t("stock.make-cocktail-hint") }}</p>
        <p v-else-if="!isLoading">{{ t("stock.nothing-in-stock") }}</p>
        <div v-for="{ ingredient, bottles } in inStock" :key="ingredient.id" class="form-group">
            <label class="form-label" :for="`used-bottle-${ingredient.id}`">{{ ingredient.name }}<template v-if="chosen[ingredient.id]">: {{ chosen[ingredient.id]?.amount }}</template></label>
            <select :id="`used-bottle-${ingredient.id}`" v-model="chosen[ingredient.id]" class="form-select">
                <option v-for="bottle in bottles" :key="`${bottle.stock.ingredient_id}-${bottle.stock.bottle_size_ml}`" :value="bottle">
                    {{ bottle.name }}, {{ formatBottle(bottle.stock) }} ({{ formatLevel(bottle.stock) }})
                </option>
                <option :value="null">{{ t("stock.do-not-subtract") }}</option>
            </select>
        </div>
        <p v-if="inStock.length > 0 && notInStock.length > 0" class="form-input-hint">
            {{ t("stock.not-subtracted", { names: notInStock.map((line) => line.ingredient.name).join(", ") }) }}
        </p>
        <div class="dialog-actions">
            <button type="button" class="button button--outline" @click="emit('closed')">{{ t("cancel") }}</button>
            <button type="submit" class="button button--dark" :disabled="isLoading || used.length === 0">{{ t("stock.subtract") }}</button>
        </div>
    </form>
</template>

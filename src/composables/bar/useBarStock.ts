import { ref } from "vue";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import type { components } from "@/api/api";

export type IngredientStock = components["schemas"]["IngredientStock"];

/**
 * Stock of the current bar, always empty when the bar does not track stock.
 */
export function useBarStock() {
    const appState = new AppState();
    const stock = ref<IngredientStock[]>([]);

    async function refreshStock() {
        if (appState.bar.settings?.stock_tracking_enabled !== true) {
            return;
        }

        try {
            stock.value = (await BarAssistantClient.getBarStock(appState.bar.id))?.data ?? [];
        } catch {
            // Stock is extra information, the page still works without it
            stock.value = [];
        }
    }

    function stockOf(ingredientId?: number) {
        return stock.value.filter((s) => s.ingredient_id === ingredientId);
    }

    return { refreshStock, stockOf };
}

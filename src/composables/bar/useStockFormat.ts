import { useI18n } from "vue-i18n";
import AppState from "@/AppState";
import { unitHandler } from "@/composables/useUnits";
import type { IngredientStock } from "@/composables/bar/useBarStock";

export function useStockFormat() {
    const { t } = useI18n();
    const appState = new AppState();

    function formatVolume(ml: number) {
        return unitHandler.print({ amount: ml, units: "ml" }, appState.defaultUnit);
    }

    function formatBottle(stock: IngredientStock) {
        return t("stock.bottle", { size: formatVolume(stock.bottle_size_ml) });
    }

    function formatLevel(stock: IngredientStock) {
        if (stock.total_ml <= 0) {
            return t("stock.empty");
        }

        const parts = [];
        if (stock.open_volume_ml > 0) {
            parts.push(t("stock.open", { volume: formatVolume(stock.open_volume_ml) }));
        }
        if (stock.sealed_count > 0) {
            parts.push(t("stock.sealed", { count: stock.sealed_count }));
        }

        return parts.join(" + ");
    }

    return { formatBottle, formatLevel };
}

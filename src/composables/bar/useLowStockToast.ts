import { useI18n } from "vue-i18n";
import { useSaltRimToast } from "@/composables/toast";
import type { components } from "@/api/api";

/** Tells which ingredients ran low and were put on the shopping list */
export function useLowStockToast() {
    const { t } = useI18n();
    const toast = useSaltRimToast();

    function notifyLowStock(change?: components["schemas"]["StockChange"]) {
        if (change && change.added_to_shopping_list.length > 0) {
            // Longer than normal, because there are names to read
            toast.default(t("stock.low-stock-added", { names: change.added_to_shopping_list.join(", ") }), { duration: 5000 });
        }
    }

    return { notifyLowStock };
}

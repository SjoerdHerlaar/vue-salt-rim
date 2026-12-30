<template>
    <PageHeader>
        {{ $t("stock.title") }}
    </PageHeader>
    <div class="settings-page">
        <div class="settings-page__nav">
            <Navigation />
        </div>
        <form class="settings-page__content" @submit.prevent="submit">
            <OverlayLoader v-if="isLoading" />
            <div class="block-container block-container--padded">
                <SaltRimCheckbox
                    id="stock-tracking-enabled"
                    v-model="isTrackingEnabled"
                    :label="$t('stock.tracking-enabled')"
                    :description="$t('stock.tracking-enabled-description')"
                ></SaltRimCheckbox>
                <SaltRimCheckbox
                    v-if="isTrackingEnabled"
                    id="keep-full-stock-history"
                    v-model="keepsFullHistory"
                    :label="$t('stock.keep-full-history')"
                    :description="$t('stock.keep-full-history-description')"
                ></SaltRimCheckbox>
                <div v-if="isTrackingEnabled" class="form-group low-stock">
                    <label class="form-label" for="low-stock-threshold">{{ $t("stock.low-stock-threshold") }}</label>
                    <input id="low-stock-threshold" v-model="lowStockThreshold" class="form-input" type="number" min="0" step="0.01" />
                    <p class="form-input-hint">{{ $t("stock.low-stock-threshold-hint") }}</p>
                </div>
            </div>
            <div class="form-actions">
                <button class="button button--dark" type="submit" :disabled="isLoading">{{ $t("save") }}</button>
            </div>
            <ScaleUnitSettings v-if="isTrackingSaved" />
        </form>
    </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import OverlayLoader from "@/components/OverlayLoader.vue";
import PageHeader from "@/components/PageHeader.vue";
import SaltRimCheckbox from "@/components/SaltRimCheckbox.vue";
import ScaleUnitSettings from "@/components/Stock/ScaleUnitSettings.vue";
import Navigation from "@/components/Settings/SettingsNavigation.vue";
import { barBus } from "@/composables/eventBus";
import { useTitle } from "@/composables/title";
import { useSaltRimToast } from "@/composables/toast";

const { t } = useI18n();
const toast = useSaltRimToast();
const appState = new AppState();
const isLoading = ref(false);
const isTrackingEnabled = ref(false);
const keepsFullHistory = ref(false);
// Empty when low stock should not go on the shopping list
const lowStockThreshold = ref<number | "">("");
// The scale unit only works when tracking is on, not when it is just checked
const isTrackingSaved = ref(false);

useTitle(t("stock.title"));

fetchSettings();

async function fetchBar() {
    return (await BarAssistantClient.getBar(appState.bar.id))?.data;
}

async function fetchSettings() {
    isLoading.value = true;
    try {
        const settings = (await fetchBar())?.settings;
        isTrackingEnabled.value = settings?.stock_tracking_enabled ?? false;
        keepsFullHistory.value = settings?.keep_full_stock_history ?? false;
        lowStockThreshold.value = settings?.low_stock_threshold_ml ?? "";
        isTrackingSaved.value = isTrackingEnabled.value;
    } catch (e: any) {
        toast.error(e.message);
    } finally {
        isLoading.value = false;
    }
}

async function submit() {
    isLoading.value = true;
    try {
        await BarAssistantClient.updateBarStockSettings(appState.bar.id, {
            stock_tracking_enabled: isTrackingEnabled.value,
            keep_full_stock_history: keepsFullHistory.value,
            low_stock_threshold_ml: lowStockThreshold.value || null,
        });

        isTrackingSaved.value = isTrackingEnabled.value;

        // The rest of the app reads the bar from the app state
        const bar = await fetchBar();
        if (bar) {
            appState.setBar(bar);
            barBus.emit("barUpdated", bar);
        }
        toast.default(t("stock.settings-updated"));
    } catch (e: any) {
        toast.error(e.message);
    } finally {
        isLoading.value = false;
    }
}
</script>

<style scoped>
.low-stock {
    margin-top: var(--gap-size-3);
}
</style>

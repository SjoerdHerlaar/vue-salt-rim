<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useClipboard } from "@vueuse/core";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import DateFormatter from "@/components/DateFormatter.vue";
import SaltRimDialog from "@/components/Dialog/SaltRimDialog.vue";
import { useSaltRimToast } from "@/composables/toast";
import type { components } from "@/api/api";

type ScaleUnit = components["schemas"]["ScaleUnit"];

const REFRESH_MS = 10_000;
const TEST_REFRESH_MS = 1_000;
const TEST_TIMEOUT_MS = 60_000;

const { t } = useI18n();
const toast = useSaltRimToast();
const { copy } = useClipboard({ legacy: true });
const appState = new AppState();
const unit = ref<ScaleUnit | null>(null);
const token = ref<string | null>(null);
const showTokenDialog = ref(false);
const isCreatingToken = ref(false);
const testStatus = ref<"waiting" | "received" | "timeout" | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
let isUnmounted = false;
let testDeadline = 0;
let readingBeforeTest: string | undefined;

const isLocalhost = ["localhost", "127.0.0.1"].includes(new URL(BarAssistantClient.getBaseUrl(), window.location.origin).hostname);
const config = computed(() =>
    [`SERVER = "${new URL(BarAssistantClient.getBaseUrl(), window.location.origin).href}"`, `BAR_ID = ${appState.bar.id}`, `TOKEN = "${token.value}"`].join("\n"),
);

async function fetchUnit() {
    unit.value = (await BarAssistantClient.getScaleUnit(appState.bar.id))?.data ?? null;
}

/** Keeps the status up to date, and more often while testing */
async function refresh() {
    clearTimeout(timer);
    try {
        await fetchUnit();
    } catch {
        // Try again next time, the last known status stays visible
    }

    if (testStatus.value === "waiting") {
        const reading = unit.value?.last_reading;
        if (reading && reading.received_at !== readingBeforeTest) {
            testStatus.value = "received";
        } else if (Date.now() > testDeadline) {
            testStatus.value = "timeout";
        }
    }

    if (!isUnmounted) {
        clearTimeout(timer);
        timer = setTimeout(refresh, testStatus.value === "waiting" ? TEST_REFRESH_MS : REFRESH_MS);
    }
}

async function startTest() {
    try {
        await fetchUnit();
    } catch (e: any) {
        toast.error(e.message);
        return;
    }

    readingBeforeTest = unit.value?.last_reading?.received_at;
    testDeadline = Date.now() + TEST_TIMEOUT_MS;
    testStatus.value = "waiting";
    refresh();
}

async function createToken() {
    isCreatingToken.value = true;
    try {
        const response = await BarAssistantClient.saveToken({ name: `${t("stock.unit")} - ${appState.bar.name}`, abilities: ["stock.write"] });
        token.value = response?.data.token ?? null;
        showTokenDialog.value = token.value !== null;
    } catch (e: any) {
        toast.error(e.message);
    } finally {
        isCreatingToken.value = false;
    }
}

async function copyConfig() {
    await copy(config.value);
    toast.default(t("stock.unit-config-copied"));
}

refresh();

onUnmounted(() => {
    isUnmounted = true;
    clearTimeout(timer);
});
</script>

<template>
    <div class="block-container block-container--padded scale-unit">
        <h3 class="block-container__title">{{ t("stock.unit") }}</h3>
        <p class="scale-unit__status">
            <template v-if="unit?.last_seen_at">
                <strong>{{ t(unit.is_online ? "stock.unit-online" : "stock.unit-offline") }}</strong> &middot; {{ t("stock.unit-last-seen") }}
                <DateFormatter :date="unit.last_seen_at" format="long" />
            </template>
            <template v-else-if="unit">{{ t("stock.unit-never-seen") }}</template>
        </p>
        <p v-if="testStatus" class="scale-unit__test" role="status">
            <template v-if="testStatus === 'received'">
                {{ t("stock.unit-test-received", { barcode: unit?.last_reading?.barcode, weight: unit?.last_reading?.weight_g }) }}
            </template>
            <template v-else>{{ t(`stock.unit-test-${testStatus}`) }}</template>
        </p>
        <div class="scale-unit__actions">
            <SaltRimDialog v-model="showTokenDialog" @dialog-closed="token = null">
                <template #trigger>
                    <button type="button" class="button button--outline" :disabled="isCreatingToken" @click="createToken">{{ t("stock.unit-create-token") }}</button>
                </template>
                <template #dialog>
                    <div class="dialog-title">{{ t("stock.unit-create-token") }}</div>
                    <p>{{ t("stock.unit-config-hint") }}</p>
                    <textarea class="form-input scale-unit__config" :value="config" :aria-label="t('stock.unit-create-token')" rows="5" readonly></textarea>
                    <p v-if="isLocalhost" class="form-input-hint">{{ t("stock.unit-localhost-hint") }}</p>
                    <div class="dialog-actions">
                        <button type="button" class="button button--outline" @click="showTokenDialog = false">{{ t("close") }}</button>
                        <button type="button" class="button button--dark" @click="copyConfig">{{ t("copy") }}</button>
                    </div>
                </template>
            </SaltRimDialog>
            <button type="button" class="button button--outline" :disabled="testStatus === 'waiting'" @click="startTest">{{ t("stock.unit-test") }}</button>
        </div>
    </div>
</template>

<style scoped>
.scale-unit {
    margin-top: var(--gap-size-3);
}

.scale-unit__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-size-2);
    margin-top: 1rem;
}

.scale-unit__config {
    font-family: monospace;
    white-space: pre;
    overflow-x: auto;
}
</style>

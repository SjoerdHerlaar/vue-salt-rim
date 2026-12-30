<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import SaltRimDialog from "@/components/Dialog/SaltRimDialog.vue";
import MakeCocktailForm from "@/components/Stock/MakeCocktailForm.vue";
import { useSaltRimToast } from "@/composables/toast";
import type { components } from "@/api/api";

const props = defineProps<{ cocktail: components["schemas"]["Cocktail"]; scaleFactor: number; units: string }>();

const { t } = useI18n();
const toast = useSaltRimToast();
const appState = new AppState();
const showDialog = ref(false);
const isUndoing = ref(false);
// The stock change of the last "I made this", empty when there is nothing to undo
const lastChangeId = ref<string | null>(null);

function onMade(changeId: string | null) {
    lastChangeId.value = changeId;
    showDialog.value = false;
}

async function undo() {
    if (!lastChangeId.value) {
        return;
    }

    isUndoing.value = true;
    try {
        await BarAssistantClient.undoStockChange(appState.bar.id, lastChangeId.value);
        lastChangeId.value = null;
        toast.default(t("stock.cocktail-undone", { name: props.cocktail.name }));
    } catch (e: any) {
        if (e.status === 409) {
            // Someone changed the stock after this, so it can't be undone anymore
            lastChangeId.value = null;
            toast.error(t("stock.undo-too-late"));
        } else {
            toast.error(e.message);
        }
    } finally {
        isUndoing.value = false;
    }
}
</script>

<template>
    <div class="make-cocktail">
        <SaltRimDialog v-model="showDialog">
            <template #trigger>
                <button type="button" class="button button--dark" @click="showDialog = true">{{ t("stock.make-cocktail") }}</button>
            </template>
            <template #dialog>
                <MakeCocktailForm :cocktail="cocktail" :scale-factor="scaleFactor" :units="units" @made="onMade" @closed="showDialog = false" />
            </template>
        </SaltRimDialog>
        <button v-if="lastChangeId" type="button" class="button button--outline" :disabled="isUndoing" @click="undo">{{ t("stock.undo") }}</button>
    </div>
</template>

<style scoped>
.make-cocktail {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-size-2);
    margin-top: 1rem;
}
</style>

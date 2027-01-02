<script setup lang="ts">
import { onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useTimeoutFn } from "@vueuse/core";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import { addedBottle } from "@/composables/partyMode/newBottle";
import { useSaltRimToast } from "@/composables/toast";

// Long enough to notice a mistake, and gone before the next guest wonders about it
const VISIBLE_MS = 30_000;

const { t } = useI18n();
const toast = useSaltRimToast();
const appState = new AppState();
const isUndoing = ref(false);

useTimeoutFn(() => {
    if (!isUndoing.value) {
        addedBottle.value = null;
    }
}, VISIBLE_MS);

// The next guest should not find it when they come back from another page
onUnmounted(() => {
    addedBottle.value = null;
});

async function undo() {
    const bottle = addedBottle.value;
    if (!bottle?.changeId || isUndoing.value) {
        return;
    }

    isUndoing.value = true;
    try {
        await BarAssistantClient.undoStockChange(appState.bar.id, bottle.changeId);
        if (bottle.newIngredientId !== null) {
            await BarAssistantClient.deleteIngredient(bottle.newIngredientId).catch((e) => {
                // The bottle is gone, a name without a bottle does no harm
                console.error(e);
            });
        }
        toast.default(t("party-mode.bottle.undone", { name: bottle.name }), { duration: 4000 });
        addedBottle.value = null;
    } catch (e: any) {
        if (e.status === 409) {
            toast.error(t("party-mode.bottle.undo-too-late"), { duration: 6000 });
            addedBottle.value = null;
        } else {
            console.error(e);
            toast.error(t("party-mode.load-error"), { duration: 6000 });
        }
    } finally {
        isUndoing.value = false;
    }
}
</script>

<template>
    <div v-if="addedBottle" class="added" role="status">
        <span>{{ t("party-mode.bottle.added", { name: addedBottle.name }) }}</span>
        <button v-if="addedBottle.changeId" type="button" class="button button--outline added__undo" :disabled="isUndoing" @click="undo">{{ t("party-mode.bottle.undo") }}</button>
    </div>
</template>

<style scoped>
.added {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--gap-size-3);
    min-height: 56px;
    font-size: 1.25rem;
    overflow-wrap: anywhere;
}

.added__undo {
    min-height: 56px;
    padding: 0 2rem;
    font-size: 1.25rem;
}
</style>

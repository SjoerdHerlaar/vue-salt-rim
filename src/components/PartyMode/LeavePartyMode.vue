<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import SaltRimDialog from "@/components/Dialog/SaltRimDialog.vue";
import IconClose from "@/components/Icons/IconClose.vue";
import { stopPartyMode } from "@/composables/partyMode/session";

const props = defineProps<{ isIdle: boolean }>();

const { t } = useI18n();
const router = useRouter();
const appState = new AppState();
const showDialog = ref(false);
const isLoading = ref(false);
const pin = ref("");
const error = ref("");
const pinInput = useTemplateRef("pinInput");

watch(showDialog, async () => {
    pin.value = "";
    error.value = "";
    await nextTick();
    pinInput.value?.focus();
});

// Don't leave a half typed PIN on the screen
watch(
    () => props.isIdle,
    () => {
        if (props.isIdle) {
            showDialog.value = false;
        }
    },
);

async function submit() {
    isLoading.value = true;
    error.value = "";
    try {
        await BarAssistantClient.checkPartyModePin(appState.bar.id, { pin: pin.value });
        stopPartyMode();
        await router.replace({ name: "home" });
    } catch (e: any) {
        if (e.status === 422) {
            error.value = t("party-mode.wrong-pin");
        } else if (e.status === 429) {
            error.value = t("party-mode.too-many-tries");
        } else {
            error.value = e.message;
        }
        pin.value = "";
        pinInput.value?.focus();
    } finally {
        isLoading.value = false;
    }
}
</script>

<template>
    <SaltRimDialog v-model="showDialog">
        <template #trigger>
            <button type="button" class="leave" :aria-label="t('party-mode.leave')" @click="showDialog = true">
                <IconClose />
            </button>
        </template>
        <template #dialog>
            <form @submit.prevent="submit">
                <h2 class="dialog-title">{{ t("party-mode.leave") }}</h2>
                <div class="form-group">
                    <label class="form-label" for="leave-pin">{{ t("party-mode.pin") }}</label>
                    <!-- Not a password field, because the browser would offer to save the PIN and fill it in for guests -->
                    <input
                        id="leave-pin"
                        ref="pinInput"
                        v-model="pin"
                        class="form-input leave-pin"
                        type="text"
                        inputmode="numeric"
                        pattern="[0-9]{4,8}"
                        :title="t('party-mode.pin-format')"
                        autocomplete="off"
                        required
                    />
                    <p class="leave-error" role="alert">{{ error }}</p>
                </div>
                <div class="dialog-actions">
                    <button type="button" class="button button--outline" @click="showDialog = false">{{ t("cancel") }}</button>
                    <button type="submit" class="button button--dark" :disabled="isLoading">{{ t("party-mode.leave") }}</button>
                </div>
            </form>
        </template>
    </SaltRimDialog>
</template>

<style scoped>
.leave {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    border: 0;
    background: none;
    color: inherit;
    cursor: pointer;
}

.leave svg {
    width: 36px;
    height: 36px;
}

.leave-pin {
    font-size: 1.5rem;
    -webkit-text-security: disc;
}

.leave-error {
    min-height: 1.5em;
    color: var(--clr-red-600);
}

.dark-theme .leave-error {
    color: var(--clr-red-300);
}
</style>

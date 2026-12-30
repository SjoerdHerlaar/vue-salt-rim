<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import OverlayLoader from "@/components/OverlayLoader.vue";
import PageHeader from "@/components/PageHeader.vue";
import SaltRimCheckbox from "@/components/SaltRimCheckbox.vue";
import Navigation from "@/components/Settings/SettingsNavigation.vue";
import { barBus } from "@/composables/eventBus";
import { useTitle } from "@/composables/title";
import { useSaltRimToast } from "@/composables/toast";

const { t } = useI18n();
const toast = useSaltRimToast();
const appState = new AppState();
const isLoading = ref(false);
const isPinSet = ref(false);
const canStart = ref(false);
const guestsSeeOnlyAvailable = ref(false);
const membersCanAddBottles = ref(false);
// The server only keeps a hash, so the current PIN can't be shown
const pin = ref("");

useTitle(t("party-mode.title"));

fetchSettings();

async function fetchBar() {
    return (await BarAssistantClient.getBar(appState.bar.id))?.data;
}

async function fetchSettings() {
    isLoading.value = true;
    try {
        const settings = (await fetchBar())?.settings;
        isPinSet.value = settings?.party_mode_pin_set ?? false;
        guestsSeeOnlyAvailable.value = settings?.guests_see_only_available_cocktails ?? false;
        membersCanAddBottles.value = settings?.members_can_add_bottles ?? false;
        canStart.value = appState.canStartPartyMode();
    } catch (e: any) {
        toast.error(e.message);
    } finally {
        isLoading.value = false;
    }
}

async function submit() {
    isLoading.value = true;
    try {
        await BarAssistantClient.updatePartyModeSettings(appState.bar.id, {
            guests_see_only_available_cocktails: guestsSeeOnlyAvailable.value,
            members_can_add_bottles: membersCanAddBottles.value,
        });
        // Left empty, the PIN stays the same
        if (pin.value) {
            await BarAssistantClient.updatePartyModePin(appState.bar.id, { pin: pin.value });
            isPinSet.value = true;
            pin.value = "";
        }

        // The rest of the app reads the bar from the app state
        const bar = await fetchBar();
        if (bar) {
            appState.setBar(bar);
            canStart.value = appState.canStartPartyMode();
            barBus.emit("barUpdated", bar);
        }
        toast.default(t("party-mode.settings-updated"));
    } catch (e: any) {
        toast.error(e.message);
    } finally {
        isLoading.value = false;
    }
}
</script>

<template>
    <PageHeader>
        {{ t("party-mode.title") }}
    </PageHeader>
    <div class="settings-page">
        <div class="settings-page__nav">
            <Navigation />
        </div>
        <form class="settings-page__content" @submit.prevent="submit">
            <OverlayLoader v-if="isLoading" />
            <div class="block-container block-container--padded party-mode-settings">
                <p>{{ t("party-mode.description") }}</p>
                <p v-if="canStart">{{ t("party-mode.start-hint") }}</p>
                <SaltRimCheckbox
                    id="guests-see-only-available"
                    v-model="guestsSeeOnlyAvailable"
                    :label="t('party-mode.guests-see-only-available')"
                    :description="t('party-mode.guests-see-only-available-description')"
                ></SaltRimCheckbox>
                <SaltRimCheckbox
                    id="members-can-add-bottles"
                    v-model="membersCanAddBottles"
                    :label="t('party-mode.members-can-add-bottles')"
                    :description="t('party-mode.members-can-add-bottles-description')"
                ></SaltRimCheckbox>
                <div class="form-group">
                    <label class="form-label" for="party-mode-pin">{{ isPinSet ? t("party-mode.new-pin") : t("party-mode.pin") }}</label>
                    <input
                        id="party-mode-pin"
                        v-model="pin"
                        class="form-input"
                        type="text"
                        inputmode="numeric"
                        pattern="[0-9]{4,8}"
                        :title="t('party-mode.pin-format')"
                        autocomplete="off"
                    />
                    <p class="form-input-hint" role="status">{{ isPinSet ? t("party-mode.pin-set-hint") : t("party-mode.pin-not-set-hint") }}</p>
                </div>
            </div>
            <div class="form-actions">
                <button class="button button--dark" type="submit" :disabled="isLoading">{{ t("save") }}</button>
            </div>
        </form>
    </div>
</template>

<style scoped>
.party-mode-settings {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-3);
}
</style>

<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { useIdle, useWakeLock } from "@vueuse/core";
import AppState from "@/AppState";
import LeavePartyMode from "@/components/PartyMode/LeavePartyMode.vue";

const BACK_TO_MENU_MS = 3 * 60_000;
// Nobody touches the screen while shaking a drink
const BACK_TO_MENU_WHILE_MAKING_MS = 10 * 60_000;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const appState = new AppState();
const isMainMenu = computed(() => route.name === "party-mode");
const { idle } = useIdle(BACK_TO_MENU_MS);
const { idle: isIdleWhileMaking } = useIdle(BACK_TO_MENU_WHILE_MAKING_MS);
const isIdle = computed(() => (route.name === "party-mode.making" ? isIdleWhileMaking.value : idle.value));
const wakeLock = useWakeLock();

watch(isIdle, () => {
    if (isIdle.value && !isMainMenu.value) {
        router.replace({ name: "party-mode" });
    }
});

onMounted(async () => {
    try {
        // Also asks again when the tablet comes back from another app
        await wakeLock.request("screen");
    } catch (e) {
        // For example with a low battery. Party mode works without it.
        console.error(e);
    }
});
</script>

<template>
    <div class="party-mode">
        <header class="party-mode__header">
            <template v-if="isMainMenu">
                <h1 class="party-mode__bar">{{ appState.bar.name }}</h1>
                <LeavePartyMode :is-idle="idle" />
            </template>
            <RouterLink v-else class="button button--dark party-mode__back" :to="{ name: 'party-mode' }" replace>{{ t("party-mode.main-menu") }}</RouterLink>
        </header>
        <main class="party-mode__content">
            <!-- Coming back from a cocktail keeps the place in the list, the main menu starts over for the next guest -->
            <RouterView v-slot="{ Component }">
                <KeepAlive :include="isMainMenu ? [] : ['PartyModeCocktailsView']">
                    <component :is="Component" />
                </KeepAlive>
            </RouterView>
        </main>
    </div>
</template>

<style scoped>
.party-mode {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    padding: var(--gap-size-3);
    gap: var(--gap-size-3);
}

.party-mode__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 56px;
}

.party-mode__bar {
    font-size: 2rem;
}

.party-mode__back {
    min-height: 56px;
    padding: 0 1.5rem;
    font-size: 1.25rem;
}

.party-mode__content {
    display: flex;
    flex-direction: column;
    max-width: none;
    padding: 0;
}
</style>

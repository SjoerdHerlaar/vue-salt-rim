import type { RouteLocationNormalized, RouteLocationRaw } from "vue-router";
import type AppState from "@/AppState";

// Not in the app state: every page has its own copy of that, and an older copy could turn party mode off again.
// It holds the id of the bar, so party mode doesn't follow someone to another bar.
const STORAGE_KEY = "sr_party_mode";

export function startPartyMode(barId: number) {
    localStorage.setItem(STORAGE_KEY, barId.toString());
}

export function stopPartyMode() {
    localStorage.removeItem(STORAGE_KEY);
}

export function isPartyModeActive(appState: AppState) {
    return appState.hasUserInfo() && Boolean(appState.bar?.id) && localStorage.getItem(STORAGE_KEY) === appState.bar.id.toString();
}

/**
 * Where to go instead, to stay in party mode until it is closed, and out of it until it is started
 */
export function getPartyModeRedirect(to: Pick<RouteLocationNormalized, "matched">, appState: AppState): RouteLocationRaw | undefined {
    const isPartyModePage = to.matched.some((record) => record.meta.partyMode);

    if (isPartyModeActive(appState) && !isPartyModePage) {
        return { name: "party-mode" };
    }

    if (!isPartyModeActive(appState) && isPartyModePage) {
        return { name: "home" };
    }
}

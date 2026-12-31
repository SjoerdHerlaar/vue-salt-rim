// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { startPartyMode, stopPartyMode } from "@/composables/partyMode/session";
import router from "../index.js";

// Only where the router goes matters here, not what the pages show
vi.mock("@/PartyModeLayout.vue", () => ({ default: { template: "<div />" } }));
vi.mock("@/AuthLayout.vue", () => ({ default: { template: "<div />" } }));
vi.mock("@/views/HomeView.vue", () => ({ default: { template: "<div />" } }));
vi.mock("@/views/CocktailsView.vue", () => ({ default: { template: "<div />" } }));

function logIn(barId: number) {
    localStorage.setItem("_salt_rim", JSON.stringify({ user: { id: 1 }, bar: { id: barId } }));
}

beforeEach(async () => {
    window.srConfig = {} as typeof window.srConfig;
    localStorage.clear();
    logIn(7);
    await router.push("/cocktails");
});

test.each(["/", "/cocktails", "/settings/party-mode", "/public/7/cocktails", "/login", "/unknown"])("%s goes back to the main menu in party mode", async (path) => {
    startPartyMode(7);
    await router.push("/party-mode/cocktails");

    await router.push(path);

    expect(router.currentRoute.value.name).toBe("party-mode");
});

test("the back button stays in party mode", async () => {
    startPartyMode(7);
    await router.push("/party-mode");

    router.back();

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("party-mode"));
    expect(window.location.pathname).toBe("/party-mode");
});

test("the pages of party mode can be opened", async () => {
    startPartyMode(7);

    await router.push("/party-mode/add-bottle");

    expect(router.currentRoute.value.name).toBe("party-mode.add-bottle");
});

test("party mode can't be opened without starting it, or after leaving it", async () => {
    await router.push("/party-mode");
    expect(router.currentRoute.value.name).toBe("home");

    startPartyMode(7);
    stopPartyMode();
    await router.push("/party-mode/cocktails");
    expect(router.currentRoute.value.name).toBe("home");
});

test("party mode belongs to one bar", async () => {
    startPartyMode(7);
    logIn(8);

    await router.push("/");

    expect(router.currentRoute.value.name).toBe("home");
});

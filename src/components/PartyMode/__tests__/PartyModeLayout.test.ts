// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import BarAssistantClient from "@/api/BarAssistantClient";
import { startPartyMode } from "@/composables/partyMode/session";
import enUS from "@/locales/messages/en-US.json";
import PartyModeLayout from "@/PartyModeLayout.vue";
import PartyModeMenuView from "@/views/PartyModeMenuView.vue";

vi.mock("@/api/BarAssistantClient", () => ({ default: { checkPartyModePin: vi.fn<typeof BarAssistantClient.checkPartyModePin>() } }));

const requestWakeLock = vi.fn<(type: string) => Promise<object>>();
let wrapper: VueWrapper;
let router: Router;

async function mountPage(path = "/party-mode") {
    const empty = { template: "<div />" };
    router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: "/", name: "home", component: empty },
            { path: "/party-mode", name: "party-mode", component: PartyModeMenuView },
            { path: "/party-mode/cocktails", name: "party-mode.cocktails", component: empty },
            { path: "/party-mode/cocktails/:id/making", name: "party-mode.making", component: empty },
            { path: "/party-mode/add-bottle", name: "party-mode.add-bottle", component: empty },
        ],
    });
    await router.push(path);
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    wrapper = mount(PartyModeLayout, { global: { plugins: [i18n, router], stubs: { Teleport: true, Transition: false } } });
    await flushPromises();
}

async function enterPin(pin: string) {
    await wrapper.find(".leave").trigger("click");
    await wrapper.find("#leave-pin").setValue(pin);
    await wrapper.find("form").trigger("submit");
    await flushPromises();
}

function isActive() {
    return localStorage.getItem("sr_party_mode") !== null;
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    requestWakeLock.mockResolvedValue(Object.assign(new EventTarget(), { release: vi.fn<() => Promise<void>>() }));
    Object.defineProperty(navigator, "wakeLock", { value: { request: requestWakeLock }, configurable: true });
    window.srConfig = {} as typeof window.srConfig;
    localStorage.clear();
    localStorage.setItem("_salt_rim", JSON.stringify({ user: { id: 1 }, bar: { id: 7, name: "Home bar" } }));
    startPartyMode(7);
});

afterEach(() => {
    wrapper.unmount();
    vi.useRealTimers();
});

test("the main menu has two tiles and the X, and keeps the screen on", async () => {
    await mountPage();

    expect(wrapper.findAll(".tile").map((tile) => tile.text())).toEqual(["Make a cocktail", "Add a bottle"]);
    expect(wrapper.find(".leave").exists()).toBe(true);
    expect(wrapper.find(".party-mode__back").exists()).toBe(false);
    expect(requestWakeLock).toHaveBeenCalledWith("screen");
});

test("other screens have a button to the main menu and no X", async () => {
    await mountPage("/party-mode/cocktails");
    expect(wrapper.find(".leave").exists()).toBe(false);

    await wrapper.find(".party-mode__back").trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.name).toBe("party-mode");
});

test("goes back to the main menu after 3 minutes without a touch", async () => {
    await mountPage("/party-mode/cocktails");

    vi.advanceTimersByTime(2 * 60_000);
    window.dispatchEvent(new Event("touchstart"));
    vi.advanceTimersByTime(2 * 60_000);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("party-mode.cocktails");

    vi.advanceTimersByTime(60_000);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("party-mode");
});

test("waits longer while someone makes a drink", async () => {
    await mountPage("/party-mode/cocktails/1/making");

    vi.advanceTimersByTime(9 * 60_000);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("party-mode.making");

    vi.advanceTimersByTime(60_000);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("party-mode");
});

test("the right PIN leaves party mode", async () => {
    await mountPage();

    await enterPin("1234");

    expect(BarAssistantClient.checkPartyModePin).toHaveBeenCalledWith(7, { pin: "1234" });
    expect(isActive()).toBe(false);
    expect(router.currentRoute.value.name).toBe("home");
});

test.each([
    [422, "Wrong PIN"],
    [429, "Too many tries. Wait a minute and try again."],
    [500, "Server error"],
])("stays in party mode when the check gives %i", async (status, message) => {
    vi.mocked(BarAssistantClient.checkPartyModePin).mockRejectedValue(Object.assign(new Error("Server error"), { status }));
    await mountPage();

    await enterPin("9999");

    expect(wrapper.find("[role=alert]").text()).toBe(message);
    expect(wrapper.find<HTMLInputElement>("#leave-pin").element.value).toBe("");
    expect(isActive()).toBe(true);
    expect(router.currentRoute.value.name).toBe("party-mode");
});

test("closes a forgotten PIN window", async () => {
    await mountPage();
    await wrapper.find(".leave").trigger("click");
    expect(wrapper.find("#leave-pin").exists()).toBe(true);

    vi.advanceTimersByTime(3 * 60_000);
    await flushPromises();

    expect(wrapper.find("#leave-pin").exists()).toBe(false);
});

test("works on a tablet that can't keep the screen on", async () => {
    requestWakeLock.mockRejectedValue(new Error("Low battery"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    await mountPage();

    expect(wrapper.findAll(".tile")).toHaveLength(2);
    expect(log).toHaveBeenCalledOnce();
});

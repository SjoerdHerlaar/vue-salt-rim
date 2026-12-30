// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter } from "vue-router";
import BarAssistantClient from "@/api/BarAssistantClient";
import enUS from "@/locales/messages/en-US.json";
import PublicCocktailsIndex from "../PublicCocktailsIndex.vue";

const FIVE_MINUTES = 5 * 60_000;

vi.mock("@/api/BarAssistantClient", () => ({ default: { getPublicBarCocktails: vi.fn<typeof BarAssistantClient.getPublicBarCocktails>() } }));

let wrapper: VueWrapper;

function respondWith(names: string[], onlyAvailable: boolean, page = 1, lastPage = 1) {
    vi.mocked(BarAssistantClient.getPublicBarCocktails).mockResolvedValue({
        data: names.map((name) => ({ name, slug: name })),
        meta: { only_available_cocktails: onlyAvailable, current_page: page, last_page: lastPage, to: 1, total: 1, filters: {} },
    } as never);
}

async function mountPage(url = "/public/bar/cocktails") {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: "/public/:barId/cocktails", name: "public.cocktails.index", component: { template: "<div />" } }],
    });
    await router.push(url);
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    wrapper = mount(PublicCocktailsIndex, {
        global: {
            plugins: [i18n, router],
            stubs: {
                CocktailItem: { props: ["cocktail"], template: "<b>{{ cocktail.name }}</b>" },
                SaltRimDialog: { template: '<div><slot name="dialog" /></div>' },
                OverlayLoader: { template: "<i />" },
                Pagination: true,
            },
        },
    });
    await flushPromises();

    return router;
}

function shownNames() {
    return wrapper.findAll("b").map((item) => item.text());
}

function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
});

afterEach(() => {
    wrapper.unmount();
    setVisibility("visible");
    vi.useRealTimers();
});

test("refreshes the list every 5 minutes, without a loader and without filters that are not applied yet", async () => {
    respondWith(["Gimlet", "Negroni"], true);
    await mountPage();
    expect(wrapper.find("#filter-bar-shelf").exists()).toBe(false);
    await wrapper.find("#filter-total-ingredients").setValue(3);

    respondWith(["Negroni"], true);
    vi.advanceTimersByTime(FIVE_MINUTES);
    await wrapper.vm.$nextTick();
    expect(wrapper.find("i").exists()).toBe(false);
    await flushPromises();

    expect(shownNames()).toEqual(["Negroni"]);
    const [first, second] = vi.mocked(BarAssistantClient.getPublicBarCocktails).mock.calls;
    expect(second).toEqual(first);
    expect(wrapper.find<HTMLInputElement>("#filter-total-ingredients").element.value).toBe("3");
});

test("refreshes when someone comes back to the page, and not while it is hidden", async () => {
    respondWith(["Gimlet"], true);
    await mountPage();

    setVisibility("hidden");
    await flushPromises();
    vi.advanceTimersByTime(3 * FIVE_MINUTES);
    expect(BarAssistantClient.getPublicBarCocktails).toHaveBeenCalledOnce();

    setVisibility("visible");
    await flushPromises();
    expect(BarAssistantClient.getPublicBarCocktails).toHaveBeenCalledTimes(2);
});

test("keeps the list when a refresh fails", async () => {
    respondWith(["Gimlet"], true);
    await mountPage();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.mocked(BarAssistantClient.getPublicBarCocktails).mockRejectedValueOnce(new Error("Offline"));
    vi.advanceTimersByTime(FIVE_MINUTES);
    await flushPromises();

    expect(shownNames()).toEqual(["Gimlet"]);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
});

test("goes to the last page when the current one is gone", async () => {
    respondWith(["Zombie"], true, 2, 2);
    const router = await mountPage("/public/bar/cocktails?page=2");

    respondWith([], true, 2, 1);
    vi.advanceTimersByTime(FIVE_MINUTES);
    await flushPromises();

    expect(router.currentRoute.value.query.page).toBe("1");
});

test("nothing changes for a bar that shows all cocktails", async () => {
    respondWith(["Gimlet"], false);
    await mountPage();

    vi.advanceTimersByTime(3 * FIVE_MINUTES);

    expect(BarAssistantClient.getPublicBarCocktails).toHaveBeenCalledOnce();
    expect(wrapper.find("#filter-bar-shelf").exists()).toBe(true);
});

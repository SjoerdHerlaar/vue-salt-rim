// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter } from "vue-router";
import BarAssistantClient from "@/api/BarAssistantClient";
import enUS from "@/locales/messages/en-US.json";
import PartyModeLayout from "@/PartyModeLayout.vue";
import PartyModeCocktailsView from "@/views/PartyModeCocktailsView.vue";
import PartyModeCocktailView from "@/views/PartyModeCocktailView.vue";

vi.mock("@/api/BarAssistantClient", () => ({
    default: {
        getCocktails: vi.fn<typeof BarAssistantClient.getCocktails>(),
        getCocktail: vi.fn<typeof BarAssistantClient.getCocktail>(),
        getBarStock: vi.fn<typeof BarAssistantClient.getBarStock>(),
    },
}));

function line(id: number, name: string, variants: { id: number; name: string }[] = []) {
    return {
        amount: 30,
        amount_max: null,
        units: "ml",
        volume_ml: 30,
        note: null,
        optional: false,
        is_specified: false,
        ingredient: { id, name },
        in_bar_shelf: variants.length === 0,
        variants_in_shelf: variants,
        substitutes: [],
    };
}

const gin = line(1, "Gin", [
    { id: 2, name: "Bombay" },
    { id: 3, name: "Hendrick's" },
]);

async function mountPage(path: string) {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: "/party-mode", name: "party-mode", component: { template: "<div />" } },
            { path: "/party-mode/cocktails", name: "party-mode.cocktails", component: PartyModeCocktailsView },
            { path: "/party-mode/cocktails/:id", name: "party-mode.cocktail", component: PartyModeCocktailView },
        ],
    });
    await router.push(path);
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    const wrapper = mount(PartyModeLayout, { global: { plugins: [i18n, router] } });
    await flushPromises();

    return { wrapper, router };
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    window.srConfig = {} as typeof window.srConfig;
    localStorage.setItem("_salt_rim", JSON.stringify({ defaultUnit: "ml", user: { id: 1 }, bar: { id: 7, name: "Home bar" } }));
    vi.mocked(BarAssistantClient.getCocktails).mockImplementation(
        async ({ page }: any) =>
            ({
                data: page === 1 ? [{ id: 1, name: "Gimlet", abv: 20, ingredients: [gin] }] : [{ id: 2, name: "Lemonade", abv: 0, ingredients: [line(9, "Lemon")] }],
                meta: { last_page: 2 },
            }) as never,
    );
    vi.mocked(BarAssistantClient.getCocktail).mockResolvedValue({
        data: { id: 1, name: "Gimlet", instructions: "1. Shake\n2. See [this](https://example.com)", garnish: null, ingredients: [gin, line(4, "Lime juice")] },
    } as never);
    vi.mocked(BarAssistantClient.getBarStock).mockResolvedValue({
        data: [
            { ingredient_id: 2, bottle_size_ml: 700, total_ml: 700 },
            { ingredient_id: 3, bottle_size_ml: 700, total_ml: 40 },
        ],
    } as never);
});

test("the list has all available cocktails, and search and filters narrow it down", async () => {
    const { wrapper, router } = await mountPage("/party-mode/cocktails");
    const names = () => wrapper.findAll(".card__name").map((name) => name.text());

    expect(BarAssistantClient.getCocktails).toHaveBeenCalledTimes(2);
    expect(vi.mocked(BarAssistantClient.getCocktails).mock.calls[0][0]).toMatchObject({ "filter[enough_stock]": true });
    expect(names()).toEqual(["Gimlet", "Lemonade"]);
    expect(wrapper.findAll(".filter").map((filter) => filter.text())).toEqual(["Gin", "Alcohol-free"]);

    await wrapper.findAll(".filter")[1].trigger("click");
    await flushPromises();
    expect(names()).toEqual(["Lemonade"]);

    await wrapper.find(".search__input").setValue("gim");
    await flushPromises();
    expect(names()).toEqual([]);
    expect(wrapper.text()).toContain("No cocktails found");

    await wrapper.findAll(".filter")[1].trigger("click");
    await flushPromises();
    expect(names()).toEqual(["Gimlet"]);

    // They are still there after a look at a cocktail
    await wrapper.find(".card").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/party-mode/cocktails/1?search=gim");
    await wrapper.find(".cocktail__back").trigger("click");
    await flushPromises();
    expect(names()).toEqual(["Gimlet"]);
});

test("says so when nothing can be made", async () => {
    vi.mocked(BarAssistantClient.getCocktails).mockResolvedValue({ data: [], meta: { last_page: 1 } } as never);

    const { wrapper } = await mountPage("/party-mode/cocktails");

    expect(wrapper.text()).toContain("No cocktail can be made right now");
});

test("shows an error with a second try", async () => {
    vi.mocked(BarAssistantClient.getCocktails).mockRejectedValueOnce(new Error("Offline"));
    const { wrapper } = await mountPage("/party-mode/cocktails");
    expect(wrapper.find("[role=alert]").text()).toContain("Something went wrong");

    await wrapper.find("[role=alert] button").trigger("click");
    await flushPromises();

    expect(wrapper.findAll(".card")).toHaveLength(2);
});

test("the amounts and the bottles follow the number of drinks", async () => {
    const { wrapper } = await mountPage("/party-mode/cocktails/1");
    const amounts = () => wrapper.findAll(".ingredient strong").map((amount) => amount.text());
    const bottles = () => wrapper.findAll(".bottle");
    const [less, more] = wrapper.findAll(".drinks__button");

    // Lime juice has one bottle, so there is nothing to pick
    expect(bottles().map((bottle) => bottle.text())).toEqual(["Bombay 700 ml left", "Hendrick's 40 ml left"]);
    expect(amounts()).toEqual(["30 ml", "30 ml"]);
    expect(less.attributes("disabled")).toBeDefined();

    await bottles()[1].trigger("click");
    expect(bottles().map((bottle) => bottle.attributes("aria-pressed"))).toEqual(["false", "true"]);

    await more.trigger("click");
    expect(amounts()).toEqual(["60 ml", "60 ml"]);
    expect(bottles()[1].attributes("disabled")).toBeDefined();
    expect(bottles()[1].text()).toContain("Too little left");
    expect(bottles().map((bottle) => bottle.attributes("aria-pressed"))).toEqual(["true", "false"]);

    await less.trigger("click");
    expect(bottles().map((bottle) => bottle.attributes("aria-pressed"))).toEqual(["false", "true"]);
});

test("no more drinks than there is stock for", async () => {
    vi.mocked(BarAssistantClient.getBarStock).mockResolvedValue({ data: [{ ingredient_id: 4, bottle_size_ml: 700, total_ml: 60 }] } as never);
    const { wrapper } = await mountPage("/party-mode/cocktails/1");
    const more = wrapper.findAll(".drinks__button")[1];

    await more.trigger("click");

    expect(wrapper.find(".drinks__count").text()).toBe("2");
    expect(more.attributes("disabled")).toBeDefined();
});

test("warns when there is not enough any more", async () => {
    vi.mocked(BarAssistantClient.getBarStock).mockResolvedValue({ data: [{ ingredient_id: 4, bottle_size_ml: 700, total_ml: 10 }] } as never);

    const { wrapper } = await mountPage("/party-mode/cocktails/1");

    expect(wrapper.find("[role=alert]").text()).toBe("There isn't enough left for this cocktail.");
});

test("the steps have no links, because those lead out of party mode", async () => {
    const { wrapper } = await mountPage("/party-mode/cocktails/1");

    expect(wrapper.findAll(".has-markdown li").map((step) => step.text())).toEqual(["Shake", "See this"]);
    expect(wrapper.find(".has-markdown a").exists()).toBe(false);
});

test("the list updates quietly when someone comes back to it, and starts over from the main menu", async () => {
    const { wrapper, router } = await mountPage("/party-mode/cocktails?search=gim");
    await wrapper.find(".card").trigger("click");
    await flushPromises();

    // The last gin is gone in the meantime
    vi.mocked(BarAssistantClient.getCocktails).mockResolvedValue({ data: [{ id: 3, name: "Gimlet 2", abv: 20, ingredients: [] }], meta: { last_page: 1 } } as never);
    await wrapper.find(".cocktail__back").trigger("click");
    await vi.waitFor(() => expect(wrapper.find(".card__name").exists()).toBe(true));
    expect(wrapper.find(".overlay-loader").exists()).toBe(false);
    await flushPromises();
    expect(wrapper.find(".card__name").text()).toBe("Gimlet 2");

    await router.push("/party-mode");
    await router.push("/party-mode/cocktails");
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".overlay-loader").exists()).toBe(true);
});

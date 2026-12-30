// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import BarAssistantClient from "@/api/BarAssistantClient";
import enUS from "@/locales/messages/en-US.json";
import MakeCocktailForm from "../MakeCocktailForm.vue";

const { toast } = vi.hoisted(() => ({
    toast: { default: vi.fn<(message: string, options?: object) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock("@/AppState", () => ({
    default: class {
        bar = { id: 7, settings: { stock_tracking_enabled: true } };
        defaultUnit = "ml";
    },
}));
vi.mock("@/api/BarAssistantClient", () => ({
    default: {
        getBarStock: vi.fn<typeof BarAssistantClient.getBarStock>(),
        makeCocktail: vi.fn<typeof BarAssistantClient.makeCocktail>(),
    },
}));
vi.mock("@/composables/toast", () => ({ useSaltRimToast: () => toast }));

const GIN = { id: 1, name: "Gin" };
const LONDON_DRY = { id: 2, name: "London Dry" };
const LEMON = { id: 3, name: "Lemon juice" };
const LIME = { id: 4, name: "Lime juice" };

function line(ingredient: typeof GIN, amount: number, units: string, extra = {}) {
    const isVolume = ["ml", "cl", "oz"].includes(units);
    return { ingredient, amount, units, formatted: { ml: { units: isVolume ? "ml" : units } }, substitutes: [], variants_in_shelf: [], is_specified: false, ...extra };
}

function row(ingredient: typeof GIN, size: number, open: number, sealed = 0) {
    return { ingredient_id: ingredient.id, bottle_size_ml: size, open_volume_ml: open, sealed_count: sealed, total_ml: open + sealed * size };
}

async function mountForm(ingredients: ReturnType<typeof line>[], stock: ReturnType<typeof row>[], scaleFactor = 1) {
    vi.mocked(BarAssistantClient.getBarStock).mockResolvedValue({ data: stock } as never);
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    const form = mount(MakeCocktailForm, {
        props: { cocktail: { id: 9, name: "Gimlet", ingredients } as never, scaleFactor, units: "ml" },
        global: { plugins: [i18n], stubs: { OverlayLoader: true } },
    });
    await flushPromises();
    return form;
}

type Form = Awaited<ReturnType<typeof mountForm>>;

function options(form: Form, ingredient: typeof GIN) {
    return form.findAll(`#used-bottle-${ingredient.id} option`).map((option) => option.text());
}

async function submit(form: Form) {
    await form.find("form").trigger("submit");
    await flushPromises();
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(BarAssistantClient.makeCocktail).mockResolvedValue({ data: { id: "change-1", added_to_shopping_list: [] } });
});

test("subtracts the scaled recipe from the bottles in stock", async () => {
    const form = await mountForm([line(GIN, 60, "ml", { amount_max: 80 }), line(LEMON, 30, "ml")], [row(GIN, 700, 250, 1)], 2);
    expect(form.find("label").text()).toBe("Gin: 120 ml");
    expect(form.text()).toContain("Not subtracted: Lemon juice");

    await submit(form);

    expect(BarAssistantClient.makeCocktail).toHaveBeenCalledWith(7, {
        cocktail_id: 9,
        scale: 2,
        ingredients: [{ recipe_ingredient_id: 1, ingredient_id: 1, bottle_size_ml: 700 }],
    });
    expect(form.emitted("made")).toEqual([["change-1"]]);
    expect(toast.default).toHaveBeenCalledOnce();
});

test("tells which ingredients were put on the shopping list", async () => {
    vi.mocked(BarAssistantClient.makeCocktail).mockResolvedValue({ data: { id: "change-1", added_to_shopping_list: ["Gin", "Campari"] } });
    const form = await mountForm([line(GIN, 60, "ml")], [row(GIN, 700, 120)]);
    await submit(form);

    expect(toast.default).toHaveBeenLastCalledWith("Running low, added to the bar owner's shopping list: Gin, Campari", { duration: 5000 });
});

test("offers every size, variant and substitute that is not empty", async () => {
    const form = await mountForm(
        [line(GIN, 60, "ml", { variants_in_shelf: [LONDON_DRY] }), line(LEMON, 30, "ml", { substitutes: [{ ingredient: LIME, amount: 20, units: "ml" }] })],
        [row(GIN, 700, 0), row(LONDON_DRY, 700, 250), row(LONDON_DRY, 1000, 400), row(LIME, 500, 100)],
    );
    expect(options(form, GIN)).toEqual(["London Dry, 700 ml bottle (250 ml open)", "London Dry, 1000 ml bottle (400 ml open)", "Don't subtract"]);
    expect(form.text()).toContain("Lemon juice: 20 ml");

    await form.findAll(`#used-bottle-${GIN.id} option`)[1].setValue();
    await submit(form);

    expect(vi.mocked(BarAssistantClient.makeCocktail).mock.calls[0][1].ingredients).toEqual([
        { recipe_ingredient_id: 1, ingredient_id: 2, bottle_size_ml: 1000 },
        { recipe_ingredient_id: 3, ingredient_id: 4, bottle_size_ml: 500 },
    ]);
});

test("does not offer variants when the recipe asks for this exact ingredient", async () => {
    const form = await mountForm([line(GIN, 60, "ml", { variants_in_shelf: [LONDON_DRY], is_specified: true })], [row(LONDON_DRY, 700, 250)]);

    expect(form.find("select").exists()).toBe(false);
});

test("an ingredient can be left out", async () => {
    const form = await mountForm([line(GIN, 60, "ml"), line(LIME, 30, "ml")], [row(GIN, 700, 250), row(LIME, 500, 100)]);
    await form.findAll(`#used-bottle-${GIN.id} option`)[1].setValue();
    expect(form.find("label").text()).toBe("Gin");
    await submit(form);

    expect(vi.mocked(BarAssistantClient.makeCocktail).mock.calls[0][1].ingredients).toEqual([{ recipe_ingredient_id: 4, ingredient_id: 4, bottle_size_ml: 500 }]);
});

test("a top-up counts, but units without a volume do not", async () => {
    const form = await mountForm([line(GIN, 1, "to top"), line(LIME, 3, "leaves")], [row(GIN, 700, 250), row(LIME, 500, 100)]);

    expect(form.findAll("select")).toHaveLength(1);
    expect(form.text()).toContain("Not subtracted: Lime juice");
});

test("cannot be saved when nothing is in stock", async () => {
    const form = await mountForm([line(GIN, 60, "ml")], []);

    expect(form.text()).toContain(enUS.stock["nothing-in-stock"]);
    expect(form.find("button[type=submit]").attributes("disabled")).toBeDefined();
});

test("stays open with an error when saving fails", async () => {
    vi.mocked(BarAssistantClient.makeCocktail).mockRejectedValue(new Error("Bottle is not in stock"));
    const form = await mountForm([line(GIN, 60, "ml")], [row(GIN, 700, 250)]);
    await submit(form);

    expect(toast.error).toHaveBeenCalledWith("Bottle is not in stock");
    expect(form.emitted("made")).toBeUndefined();
});

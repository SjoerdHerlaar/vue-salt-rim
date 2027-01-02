// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import BarAssistantClient from "@/api/BarAssistantClient";
import { addedBottle } from "@/composables/partyMode/newBottle";
import enUS from "@/locales/messages/en-US.json";
import PartyModeAddBottleView from "@/views/PartyModeAddBottleView.vue";
import PartyModeMenuView from "@/views/PartyModeMenuView.vue";

const toast = { default: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() };
vi.mock("@/composables/toast", () => ({ useSaltRimToast: () => toast }));
vi.mock("@/api/BarAssistantClient", () => ({
    default: {
        getBar: vi.fn<typeof BarAssistantClient.getBar>(),
        getIngredients: vi.fn<typeof BarAssistantClient.getIngredients>(),
        getBarcodeProduct: vi.fn<typeof BarAssistantClient.getBarcodeProduct>(),
        saveIngredient: vi.fn<typeof BarAssistantClient.saveIngredient>(),
        deleteIngredient: vi.fn<typeof BarAssistantClient.deleteIngredient>(),
        addBottles: vi.fn<typeof BarAssistantClient.addBottles>(),
        undoStockChange: vi.fn<typeof BarAssistantClient.undoStockChange>(),
    },
}));

const BARCODE = "4006381333931";

function apiError(status: number) {
    return Object.assign(new Error("Error"), { status });
}

async function mountPage() {
    const empty = { template: "<div />" };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: "/", name: "party-mode", component: PartyModeMenuView },
            { path: "/cocktails", name: "party-mode.cocktails", component: empty },
            { path: "/add-bottle", name: "party-mode.add-bottle", component: PartyModeAddBottleView },
        ],
    });
    await router.push("/add-bottle");
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    const wrapper = mount(RouterView, { global: { plugins: [i18n, router] } });
    await flushPromises();

    return { wrapper, router };
}

function findButton(wrapper: VueWrapper, text: string) {
    return wrapper.findAll("button").find((button) => button.text() === text)!;
}

/** Clicking a submit button doesn't send the form in jsdom unless the page is attached */
async function tap(wrapper: VueWrapper, text: string) {
    const button = findButton(wrapper, text);
    await (button.attributes("type") === "submit" ? wrapper.find("form").trigger("submit") : button.trigger("click"));
    await flushPromises();
}

async function scan(wrapper: VueWrapper) {
    await wrapper.find("#party-barcode").setValue(BARCODE);
    await tap(wrapper, "Next");
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    window.srConfig = {} as typeof window.srConfig;
    addedBottle.value = null;
    localStorage.setItem("_salt_rim", JSON.stringify({ defaultUnit: "ml", user: { id: 1 }, bar: { id: 7, name: "Home bar" } }));
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue({ data: { access: { can_add_bottles: true } } } as never);
    vi.mocked(BarAssistantClient.getIngredients).mockResolvedValue({
        data: [
            { id: 1, name: "Gin", hierarchy: {} },
            { id: 2, name: "Bombay", in_bar_shelf: true, hierarchy: { parent_ingredient: { id: 1, name: "Gin" } } },
        ],
        meta: { last_page: 1 },
    } as never);
    vi.mocked(BarAssistantClient.getBarcodeProduct).mockRejectedValue(apiError(404));
    vi.mocked(BarAssistantClient.saveIngredient).mockResolvedValue("9");
    vi.mocked(BarAssistantClient.deleteIngredient).mockResolvedValue(undefined);
    vi.mocked(BarAssistantClient.addBottles).mockResolvedValue({ data: { id: "change-1" } } as never);
});

test("a known barcode goes straight to the fill level", async () => {
    vi.mocked(BarAssistantClient.getBarcodeProduct).mockResolvedValue({ data: { ingredient: { id: 2, name: "Bombay" }, bottle_size_ml: 1000 } } as never);
    const { wrapper, router } = await mountPage();

    await scan(wrapper);
    expect(wrapper.find("h1").text()).toBe("Bombay");
    expect(wrapper.findAll(".choice--chosen").map((choice) => choice.text())).toEqual(["1000 ml", "Full"]);
    await tap(wrapper, "¾");
    await tap(wrapper, "Next");
    // Two quick taps
    findButton(wrapper, "Add this bottle").trigger("click");
    await tap(wrapper, "Add this bottle");

    expect(BarAssistantClient.saveIngredient).not.toHaveBeenCalled();
    expect(BarAssistantClient.addBottles).toHaveBeenCalledExactlyOnceWith(7, {
        ingredient_id: 2,
        bottle_size_ml: 1000,
        count: 1,
        open_volume_ml: 750,
        keep_open_bottle: true,
        barcode: BARCODE,
    });
    expect(router.currentRoute.value.name).toBe("party-mode");
    expect(wrapper.find("[role=status]").text()).toContain("Bombay is added");
});

test("a new bottle makes an ingredient, and Undo removes both", async () => {
    const { wrapper } = await mountPage();

    await scan(wrapper);
    await wrapper.find(".ingredient-search__input").setValue("Hendrick's");
    expect(wrapper.text()).toContain("Nothing found.");
    await tap(wrapper, "It's not in the list");
    expect((wrapper.find("#new-bottle-name").element as HTMLInputElement).value).toBe("Hendrick's");
    await wrapper.find("#new-bottle-strength").setValue(41.4);
    expect(findButton(wrapper, "Next").attributes("disabled")).toBeDefined();
    await tap(wrapper, "Gin");
    await tap(wrapper, "Next");
    // What was filled in is still there after Back
    await tap(wrapper, "Back");
    await tap(wrapper, "Next");
    await tap(wrapper, "Next");
    expect(wrapper.find(".summary").text()).toContain("41.4%");
    await tap(wrapper, "Add this bottle");

    expect(BarAssistantClient.saveIngredient).toHaveBeenCalledExactlyOnceWith({ name: "Hendrick's", strength: 41.4, parent_ingredient_id: 1 });
    expect(vi.mocked(BarAssistantClient.addBottles).mock.calls[0][1]).toMatchObject({ ingredient_id: 9, bottle_size_ml: 700, open_volume_ml: null, barcode: BARCODE });

    await tap(wrapper, "Undo");
    expect(BarAssistantClient.undoStockChange).toHaveBeenCalledWith(7, "change-1");
    expect(BarAssistantClient.deleteIngredient).toHaveBeenCalledWith(9);
    expect(wrapper.find("[role=status]").exists()).toBe(false);
});

test("a second try doesn't make the ingredient again", async () => {
    vi.mocked(BarAssistantClient.addBottles).mockRejectedValueOnce(apiError(500));
    const { wrapper, router } = await mountPage();
    await tap(wrapper, "No barcode");
    await tap(wrapper, "It's not in the list");
    await wrapper.find("#new-bottle-name").setValue("Homemade");
    await wrapper.find("#new-bottle-strength").setValue(0);
    await tap(wrapper, "Other / I don't know");
    await tap(wrapper, "Next");
    await tap(wrapper, "Next");

    await tap(wrapper, "Add this bottle");
    expect(toast.error).toHaveBeenCalledOnce();
    expect(router.currentRoute.value.name).toBe("party-mode.add-bottle");
    await tap(wrapper, "Add this bottle");

    expect(BarAssistantClient.saveIngredient).toHaveBeenCalledExactlyOnceWith({ name: "Homemade", strength: 0, parent_ingredient_id: null });
    expect(vi.mocked(BarAssistantClient.addBottles).mock.calls[1][1]).toMatchObject({ ingredient_id: 9, barcode: null });
    expect(router.currentRoute.value.name).toBe("party-mode");
});

test("a new bottle with the name of an existing one uses that one, and Undo keeps it", async () => {
    const { wrapper } = await mountPage();
    await tap(wrapper, "No barcode");
    await tap(wrapper, "It's not in the list");
    await wrapper.find("#new-bottle-name").setValue("bombay ");
    await wrapper.find("#new-bottle-strength").setValue(40);
    await tap(wrapper, "Gin");
    await tap(wrapper, "Next");
    await tap(wrapper, "Next");
    await tap(wrapper, "Add this bottle");
    await tap(wrapper, "Undo");

    expect(BarAssistantClient.saveIngredient).not.toHaveBeenCalled();
    expect(vi.mocked(BarAssistantClient.addBottles).mock.calls[0][1]).toMatchObject({ ingredient_id: 2 });
    expect(BarAssistantClient.deleteIngredient).not.toHaveBeenCalled();
});

test("a barcode that belongs to another bottle can be corrected", async () => {
    vi.mocked(BarAssistantClient.getBarcodeProduct).mockResolvedValue({ data: { ingredient: { id: 1, name: "Gin" }, bottle_size_ml: 700 } } as never);
    const { wrapper } = await mountPage();
    await scan(wrapper);

    await tap(wrapper, "This is not my bottle");
    await wrapper.findAll(".choice")[0].trigger("click");
    await tap(wrapper, "Next");
    await tap(wrapper, "Add this bottle");

    expect(vi.mocked(BarAssistantClient.addBottles).mock.calls[0][1]).toMatchObject({ ingredient_id: 2, barcode: BARCODE });
});

test("an invalid barcode stays on the same step, and Back keeps what was filled in", async () => {
    vi.mocked(BarAssistantClient.getBarcodeProduct).mockRejectedValueOnce(apiError(422));
    const { wrapper } = await mountPage();
    await scan(wrapper);
    expect(wrapper.find("[role=alert]").text()).toContain("not a valid barcode");

    await tap(wrapper, "Next");
    expect(wrapper.find("h1").text()).toBe("Which bottle is it?");
    await tap(wrapper, "Back");
    expect((wrapper.find("#party-barcode").element as HTMLInputElement).value).toBe(BARCODE);
});

test("says so when this account can't add bottles", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue({ data: { access: { can_add_bottles: false } } } as never);

    const { wrapper } = await mountPage();

    expect(wrapper.text()).toContain("Bottles can't be added here");
    expect(wrapper.find("button").exists()).toBe(false);
});

test("Undo that comes too late says so, and the message is gone after another page", async () => {
    vi.mocked(BarAssistantClient.undoStockChange).mockRejectedValue(apiError(409));
    const { wrapper, router } = await mountPage();
    addedBottle.value = { name: "Bombay", changeId: "change-1", newIngredientId: 9 };
    await router.push("/");
    await flushPromises();

    await tap(wrapper, "Undo");
    expect(toast.error.mock.calls[0][0]).toContain("can't be undone any more");
    expect(BarAssistantClient.deleteIngredient).not.toHaveBeenCalled();

    addedBottle.value = { name: "Bombay", changeId: "change-2", newIngredientId: null };
    await flushPromises();
    await router.push("/cocktails");
    await router.push("/");
    await flushPromises();
    expect(wrapper.find("[role=status]").exists()).toBe(false);
});

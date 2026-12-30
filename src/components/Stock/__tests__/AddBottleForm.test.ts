// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import BarAssistantClient from "@/api/BarAssistantClient";
import enUS from "@/locales/messages/en-US.json";
import AddBottleForm from "../AddBottleForm.vue";

const EAN = "4006381333931";
const GIN = { id: 3, name: "Gin" };
const { toast } = vi.hoisted(() => ({
    toast: { default: vi.fn<(message: string, options?: object) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock("@/AppState", () => ({
    default: class {
        bar = { id: 7 };
    },
}));
vi.mock("@/api/BarAssistantClient", () => ({
    default: {
        getBarcodeProduct: vi.fn<typeof BarAssistantClient.getBarcodeProduct>(),
        addBottles: vi.fn<typeof BarAssistantClient.addBottles>(),
    },
}));
vi.mock("@/composables/toast", () => ({ useSaltRimToast: () => toast }));
vi.mock("@/composables/useBasicSearch", () => ({ useBasicSearch: () => true }));
vi.mock("@/components/IngredientFinder.vue", () => ({ default: { template: "<div />" } }));
vi.mock("@/components/IngredientFinderBasic.vue", () => ({
    default: { emits: ["ingredientSelected"], template: `<button type="button" id="pick" @click="$emit('ingredientSelected', { id: 5, name: 'Rum' })" />` },
}));

function mountForm(initialIngredient?: typeof GIN) {
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    return mount(AddBottleForm, { props: { initialIngredient }, global: { plugins: [i18n], stubs: { OverlayLoader: true } } });
}

type Form = ReturnType<typeof mountForm>;

async function enterBarcode(form: Form, barcode: string) {
    await form.find("#bottle-barcode").setValue(barcode);
    await form.find("#bottle-barcode").trigger("keydown", { key: "Enter" });
    await flushPromises();
}

async function submit(form: Form) {
    await form.find("form").trigger("submit");
    await flushPromises();
}

beforeEach(() => vi.resetAllMocks());

test("saves a full bottle of the given ingredient", async () => {
    const form = mountForm(GIN);
    await submit(form);

    expect(BarAssistantClient.addBottles).toHaveBeenCalledWith(7, { ingredient_id: 3, bottle_size_ml: 700, count: 1, open_volume_ml: null, barcode: null });
    expect(form.emitted("bottlesAdded")).toEqual([[3]]);
});

test("cannot be saved without an ingredient", async () => {
    const form = mountForm();
    expect(form.find("button[type=submit]").attributes("disabled")).toBeDefined();

    await form.find("#pick").trigger("click");
    expect(form.find("button[type=submit]").attributes("disabled")).toBeUndefined();
    expect(form.text()).toContain("Rum");
});

test("a known barcode fills in the ingredient and bottle size", async () => {
    vi.mocked(BarAssistantClient.getBarcodeProduct).mockResolvedValue({ data: { barcode: EAN, ingredient: { ...GIN, slug: "gin" }, bottle_size_ml: 1000 } } as never);
    const form = mountForm();
    await enterBarcode(form, EAN);

    expect(form.text()).toContain("Gin");
    expect(form.find<HTMLInputElement>("#bottle-size").element.value).toBe("1000");
    expect(form.text()).toContain(enUS.stock["barcode-known"]);
    // Leaving the field afterwards does not look it up again
    await form.find("#bottle-barcode").trigger("change");
    expect(BarAssistantClient.getBarcodeProduct).toHaveBeenCalledOnce();
});

test("a new barcode is saved with an opened bottle", async () => {
    vi.mocked(BarAssistantClient.getBarcodeProduct).mockRejectedValue({ status: 404 });
    const form = mountForm(GIN);
    await enterBarcode(form, EAN);
    expect(form.text()).toContain(enUS.stock["barcode-new"]);

    await form.find("#bottle-open-volume").setValue(300);
    await submit(form);

    expect(BarAssistantClient.addBottles).toHaveBeenCalledWith(7, { ingredient_id: 3, bottle_size_ml: 700, count: 1, open_volume_ml: 300, barcode: EAN });
});

test("a bottle with nothing left is not saved as a full one", async () => {
    const form = mountForm(GIN);
    await form.find("#bottle-open-volume").setValue(0);
    await submit(form);

    expect(vi.mocked(BarAssistantClient.addBottles).mock.calls[0][1].open_volume_ml).toBe(0);
});

test("tells when the added bottle is already running low", async () => {
    vi.mocked(BarAssistantClient.addBottles).mockResolvedValue({ data: { id: "change-1", added_to_shopping_list: ["Gin"] } });
    const form = mountForm(GIN);
    await form.find("#bottle-open-volume").setValue(50);
    await submit(form);

    expect(toast.default).toHaveBeenLastCalledWith("Running low, added to the bar owner's shopping list: Gin", { duration: 5000 });
});

test("a mistyped barcode shows a message", async () => {
    vi.mocked(BarAssistantClient.getBarcodeProduct).mockRejectedValue({ status: 422 });
    const form = mountForm(GIN);
    await enterBarcode(form, "4006381333932");

    expect(form.text()).toContain(enUS.stock["barcode-invalid"]);
});

test("stays open with an error when saving fails", async () => {
    vi.mocked(BarAssistantClient.addBottles).mockRejectedValue(new Error("Forbidden"));
    const form = mountForm(GIN);
    await submit(form);

    expect(toast.error).toHaveBeenCalledWith("Forbidden");
    expect(form.emitted("bottlesAdded")).toBeUndefined();
});

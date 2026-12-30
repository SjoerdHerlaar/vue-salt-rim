// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import BarAssistantClient from "@/api/BarAssistantClient";
import enUS from "@/locales/messages/en-US.json";
import MakeCocktailButton from "../MakeCocktailButton.vue";
import MakeCocktailForm from "../MakeCocktailForm.vue";

const { toast } = vi.hoisted(() => ({
    toast: { default: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock("@/AppState", () => ({
    default: class {
        bar = { id: 7 };
    },
}));
vi.mock("@/api/BarAssistantClient", () => ({ default: { undoStockChange: vi.fn<typeof BarAssistantClient.undoStockChange>() } }));
vi.mock("@/composables/toast", () => ({ useSaltRimToast: () => toast }));

async function mountAndMake(changeId: string | null) {
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    const wrapper = mount(MakeCocktailButton, {
        props: { cocktail: { id: 9, name: "Gimlet" } as never, scaleFactor: 1, units: "ml" },
        global: { plugins: [i18n], stubs: { MakeCocktailForm: true, teleport: true } },
    });
    expect(wrapper.findAll("button")).toHaveLength(1);

    await wrapper.find("button").trigger("click");
    wrapper.findComponent(MakeCocktailForm).vm.$emit("made", changeId);
    await flushPromises();
    expect(wrapper.findComponent(MakeCocktailForm).exists()).toBe(false);

    return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountAndMake>>;

function undoButton(wrapper: Wrapper) {
    return wrapper.findAll("button").find((button) => button.text() === enUS.stock.undo);
}

async function undo(wrapper: Wrapper) {
    await undoButton(wrapper)?.trigger("click");
    await flushPromises();
}

beforeEach(() => vi.resetAllMocks());

test("a made cocktail can be undone once", async () => {
    const wrapper = await mountAndMake("change-1");
    await undo(wrapper);

    expect(BarAssistantClient.undoStockChange).toHaveBeenCalledExactlyOnceWith(7, "change-1");
    expect(toast.default).toHaveBeenCalledOnce();
    expect(undoButton(wrapper)).toBeUndefined();
});

test("there is nothing to undo when the stock stayed the same", async () => {
    const wrapper = await mountAndMake(null);

    expect(undoButton(wrapper)).toBeUndefined();
});

test("explains that it is too late when the stock was changed after it", async () => {
    vi.mocked(BarAssistantClient.undoStockChange).mockRejectedValue(Object.assign(new Error("Conflict"), { status: 409 }));
    const wrapper = await mountAndMake("change-1");
    await undo(wrapper);

    expect(toast.error).toHaveBeenCalledWith(enUS.stock["undo-too-late"]);
    expect(undoButton(wrapper)).toBeUndefined();
});

test("can be tried again after another error", async () => {
    vi.mocked(BarAssistantClient.undoStockChange).mockRejectedValue(new Error("Network error"));
    const wrapper = await mountAndMake("change-1");
    await undo(wrapper);

    expect(toast.error).toHaveBeenCalledWith("Network error");
    expect(undoButton(wrapper)).toBeDefined();
});

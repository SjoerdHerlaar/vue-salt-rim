// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import BarAssistantClient from "@/api/BarAssistantClient";
import enUS from "@/locales/messages/en-US.json";
import StockSettings from "../StockSettings.vue";

const { setBar, toast } = vi.hoisted(() => ({
    setBar: vi.fn<(bar: unknown) => void>(),
    toast: { default: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock("@/AppState", () => ({
    default: class {
        bar = { id: 7 };
        setBar = setBar;
    },
}));
vi.mock("@/api/BarAssistantClient", () => ({
    default: {
        getBar: vi.fn<typeof BarAssistantClient.getBar>(),
        updateBarStockSettings: vi.fn<typeof BarAssistantClient.updateBarStockSettings>(),
    },
}));
vi.mock("@/composables/toast", () => ({ useSaltRimToast: () => toast }));
vi.mock("@/components/Settings/SettingsNavigation.vue", () => ({ default: { template: "<nav />" } }));

function barWith(enabled: boolean, fullHistory = false, lowStock: number | null = null) {
    return { data: { id: 7, settings: { stock_tracking_enabled: enabled, keep_full_stock_history: fullHistory, low_stock_threshold_ml: lowStock } } } as never;
}

async function mountPage() {
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    const wrapper = mount(StockSettings, { global: { plugins: [i18n], stubs: { PageHeader: true, OverlayLoader: true, ScaleUnitSettings: true } } });
    await flushPromises();
    return wrapper;
}

beforeEach(() => vi.clearAllMocks());

test("shows the saved setting", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue(barWith(true));

    const wrapper = await mountPage();

    expect(wrapper.find<HTMLInputElement>("#stock-tracking-enabled").element.checked).toBe(true);
});

test("saves the setting and refreshes the bar in the app state", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValueOnce(barWith(false)).mockResolvedValueOnce(barWith(true));

    const wrapper = await mountPage();
    await wrapper.find("#stock-tracking-enabled").setValue(true);
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(BarAssistantClient.updateBarStockSettings).toHaveBeenCalledWith(7, { stock_tracking_enabled: true, keep_full_stock_history: false, low_stock_threshold_ml: null });
    expect(setBar).toHaveBeenCalledWith({ id: 7, settings: { stock_tracking_enabled: true, keep_full_stock_history: false, low_stock_threshold_ml: null } });
    expect(toast.default).toHaveBeenCalledOnce();
});

test("the full history can only be changed when stock is tracked", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue(barWith(true, true));

    const wrapper = await mountPage();
    expect(wrapper.find<HTMLInputElement>("#keep-full-stock-history").element.checked).toBe(true);

    await wrapper.find("#keep-full-stock-history").setValue(false);
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(BarAssistantClient.updateBarStockSettings).toHaveBeenCalledWith(7, { stock_tracking_enabled: true, keep_full_stock_history: false, low_stock_threshold_ml: null });

    await wrapper.find("#stock-tracking-enabled").setValue(false);
    expect(wrapper.find("#keep-full-stock-history").exists()).toBe(false);
});

test("the low-stock threshold can be changed and turned off", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue(barWith(true, false, 100));
    const wrapper = await mountPage();
    const input = wrapper.find<HTMLInputElement>("#low-stock-threshold");
    expect(input.element.value).toBe("100");

    for (const [value, saved] of [
        [75, 75],
        ["", null],
    ]) {
        await input.setValue(value);
        await wrapper.find("form").trigger("submit");
        await flushPromises();
        expect(BarAssistantClient.updateBarStockSettings).toHaveBeenLastCalledWith(7, {
            stock_tracking_enabled: true,
            keep_full_stock_history: false,
            low_stock_threshold_ml: saved,
        });
    }
});

test("the scale unit is only shown after tracking is saved", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue(barWith(false));
    const wrapper = await mountPage();
    await wrapper.find("#stock-tracking-enabled").setValue(true);
    expect(wrapper.find("scale-unit-settings-stub").exists()).toBe(false);

    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.find("scale-unit-settings-stub").exists()).toBe(true);
});

test("shows an error when saving fails", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue(barWith(false));
    vi.mocked(BarAssistantClient.updateBarStockSettings).mockRejectedValueOnce(new Error("Forbidden"));

    const wrapper = await mountPage();
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(toast.error).toHaveBeenCalledWith("Forbidden");
    expect(setBar).not.toHaveBeenCalled();
});

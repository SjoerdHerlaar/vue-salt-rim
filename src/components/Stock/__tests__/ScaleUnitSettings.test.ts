// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import BarAssistantClient from "@/api/BarAssistantClient";
import enUS from "@/locales/messages/en-US.json";
import ScaleUnitSettings from "../ScaleUnitSettings.vue";

const { toast } = vi.hoisted(() => ({
    toast: { default: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock("@/AppState", () => ({
    default: class {
        bar = { id: 7, name: "My bar" };
    },
}));
vi.mock("@/api/BarAssistantClient", () => ({
    default: {
        getBaseUrl: () => "http://localhost:8000/api",
        getScaleUnit: vi.fn<typeof BarAssistantClient.getScaleUnit>(),
        saveToken: vi.fn<typeof BarAssistantClient.saveToken>(),
    },
}));
vi.mock("@/composables/toast", () => ({ useSaltRimToast: () => toast }));

function unitWith(readingAt: string | null, isOnline = true) {
    return {
        data: {
            is_online: isOnline,
            last_seen_at: "2026-12-30T12:00:00+00:00",
            last_reading: readingAt === null ? null : { barcode: "4006381333931", weight_g: 1165.5, received_at: readingAt },
        },
    };
}

async function mountSettings() {
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    const wrapper = mount(ScaleUnitSettings, { global: { plugins: [i18n], stubs: { DateFormatter: true, teleport: true } } });
    await flushPromises();
    return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountSettings>>;

async function click(wrapper: Wrapper, text: string) {
    await wrapper
        .findAll("button")
        .find((button) => button.text() === text)
        ?.trigger("click");
    await flushPromises();
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

test("shows whether the unit is online and keeps that up to date", async () => {
    vi.mocked(BarAssistantClient.getScaleUnit)
        .mockResolvedValueOnce({ data: { is_online: false, last_seen_at: null, last_reading: null } })
        .mockResolvedValueOnce(unitWith(null))
        .mockResolvedValue(unitWith(null, false));
    const wrapper = await mountSettings();
    expect(wrapper.text()).toContain(enUS.stock["unit-never-seen"]);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(wrapper.text()).toContain("Online");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(wrapper.text()).toContain("Offline");

    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(BarAssistantClient.getScaleUnit).toHaveBeenCalledTimes(3);
});

test("the test ends with the next reading, not an older one", async () => {
    vi.mocked(BarAssistantClient.getScaleUnit).mockResolvedValue(unitWith("2026-12-30T11:00:00+00:00"));
    const wrapper = await mountSettings();
    await click(wrapper, "Test");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(wrapper.text()).toContain(enUS.stock["unit-test-waiting"]);

    vi.mocked(BarAssistantClient.getScaleUnit).mockResolvedValue(unitWith("2026-12-30T12:00:05+00:00"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(wrapper.text()).toContain("It works: barcode 4006381333931, 1165.5 g");
});

test("the test gives up after a minute", async () => {
    vi.mocked(BarAssistantClient.getScaleUnit).mockResolvedValue(unitWith(null));
    const wrapper = await mountSettings();
    await click(wrapper, "Test");
    await vi.advanceTimersByTimeAsync(62_000);

    expect(wrapper.text()).toContain(enUS.stock["unit-test-timeout"]);
});

test("creates a token that can only send readings, and shows the settings for the unit once", async () => {
    vi.mocked(BarAssistantClient.getScaleUnit).mockResolvedValue(unitWith(null));
    vi.mocked(BarAssistantClient.saveToken).mockResolvedValue({ data: { token: "1|secret" } });
    const wrapper = await mountSettings();
    await click(wrapper, "Create token");

    expect(BarAssistantClient.saveToken).toHaveBeenCalledWith({ name: "Scale unit - My bar", abilities: ["stock.write"] });
    expect(wrapper.find("textarea").element.value).toBe('SERVER = "http://localhost:8000/api"\nBAR_ID = 7\nTOKEN = "1|secret"');
    expect(wrapper.text()).toContain(enUS.stock["unit-localhost-hint"]);

    await click(wrapper, "Close");
    expect(wrapper.find("textarea").exists()).toBe(false);
});

test("shows an error when the token can't be created", async () => {
    vi.mocked(BarAssistantClient.getScaleUnit).mockResolvedValue(unitWith(null));
    vi.mocked(BarAssistantClient.saveToken).mockRejectedValue(new Error("Forbidden"));
    const wrapper = await mountSettings();
    await click(wrapper, "Create token");

    expect(toast.error).toHaveBeenCalledWith("Forbidden");
    expect(wrapper.find("textarea").exists()).toBe(false);
});

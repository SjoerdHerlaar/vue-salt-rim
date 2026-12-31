// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import BarAssistantClient from "@/api/BarAssistantClient";
import enUS from "@/locales/messages/en-US.json";
import PartyModeSettings from "../PartyModeSettings.vue";

const { setBar, toast } = vi.hoisted(() => ({
    setBar: vi.fn<(bar: unknown) => void>(),
    toast: { default: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock("@/AppState", () => ({
    default: class {
        bar = { id: 7 };
        setBar = setBar;
        canStartPartyMode = () => false;
    },
}));
vi.mock("@/api/BarAssistantClient", () => ({
    default: {
        getBar: vi.fn<typeof BarAssistantClient.getBar>(),
        updatePartyModePin: vi.fn<typeof BarAssistantClient.updatePartyModePin>(),
        updatePartyModeSettings: vi.fn<typeof BarAssistantClient.updatePartyModeSettings>(),
    },
}));
vi.mock("@/composables/toast", () => ({ useSaltRimToast: () => toast }));
vi.mock("@/components/Settings/SettingsNavigation.vue", () => ({ default: { template: "<nav />" } }));

function barWith(isPinSet: boolean, onlyAvailable = false) {
    return { data: { id: 7, settings: { party_mode_pin_set: isPinSet, guests_see_only_available_cocktails: onlyAvailable, members_can_add_bottles: true } } } as never;
}

async function mountPage() {
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    const wrapper = mount(PartyModeSettings, { global: { plugins: [i18n], stubs: { PageHeader: true, OverlayLoader: true } } });
    await flushPromises();
    return wrapper;
}

beforeEach(() => vi.clearAllMocks());

test("saves the PIN with its leading zero, and refreshes the bar in the app state", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValueOnce(barWith(false)).mockResolvedValueOnce(barWith(true));
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain(enUS["party-mode"]["pin-not-set-hint"]);

    await wrapper.find("#party-mode-pin").setValue("0123");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(BarAssistantClient.updatePartyModePin).toHaveBeenCalledWith(7, { pin: "0123" });
    expect(setBar).toHaveBeenCalledWith({ id: 7, settings: { party_mode_pin_set: true, guests_see_only_available_cocktails: false, members_can_add_bottles: true } });
    expect(toast.default).toHaveBeenCalledOnce();
    expect(wrapper.find<HTMLInputElement>("#party-mode-pin").element.value).toBe("");
    expect(wrapper.text()).toContain(enUS["party-mode"]["pin-set-hint"]);
});

test("saves the switches without changing the PIN", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue(barWith(true, true));
    const wrapper = await mountPage();
    expect(wrapper.find<HTMLInputElement>("#guests-see-only-available").element.checked).toBe(true);

    await wrapper.find("#guests-see-only-available").setValue(false);
    await wrapper.find("#members-can-add-bottles").setValue(false);
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(BarAssistantClient.updatePartyModeSettings).toHaveBeenCalledWith(7, { guests_see_only_available_cocktails: false, members_can_add_bottles: false });
    expect(BarAssistantClient.updatePartyModePin).not.toHaveBeenCalled();
});

test("keeps what was typed when saving fails", async () => {
    vi.mocked(BarAssistantClient.getBar).mockResolvedValue(barWith(false));
    vi.mocked(BarAssistantClient.updatePartyModePin).mockRejectedValueOnce(new Error("Forbidden"));
    const wrapper = await mountPage();

    await wrapper.find("#party-mode-pin").setValue("1234");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(toast.error).toHaveBeenCalledWith("Forbidden");
    expect(setBar).not.toHaveBeenCalled();
    expect(wrapper.find<HTMLInputElement>("#party-mode-pin").element.value).toBe("1234");
});

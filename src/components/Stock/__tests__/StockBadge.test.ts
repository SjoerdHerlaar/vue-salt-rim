// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import enUS from "@/locales/messages/en-US.json";
import StockBadge from "../StockBadge.vue";

const { state } = vi.hoisted(() => ({ state: { defaultUnit: "ml" } }));

vi.mock("@/AppState", () => ({
    default: class {
        defaultUnit = state.defaultUnit;
    },
}));

function row(size: number, open: number, sealed: number) {
    return { ingredient_id: 3, bottle_size_ml: size, open_volume_ml: open, sealed_count: sealed, total_ml: open + sealed * size };
}

function mountBadge(stock: ReturnType<typeof row>[]) {
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS } });
    return mount(StockBadge, { props: { stock }, global: { plugins: [i18n] } });
}

beforeEach(() => {
    state.defaultUnit = "ml";
});

test("shows what is open and sealed", () => {
    expect(mountBadge([row(700, 250, 2)]).text()).toBe("700 ml bottle: 250 ml open + 2 sealed");
});

test("leaves out the part that is zero", () => {
    expect(mountBadge([row(700, 250, 0)]).text()).toBe("700 ml bottle: 250 ml open");
    expect(mountBadge([row(700, 0, 1)]).text()).toBe("700 ml bottle: 1 sealed");
});

test("shows nothing when the stock is unknown", () => {
    expect(mountBadge([]).find(".stock-badge").exists()).toBe(false);
});

test("is empty only when all sizes are at 0", () => {
    const empty = mountBadge([row(700, 0, 0), row(1000, 0, 0)]);
    expect(empty.findAll(".stock-badge > div").map((line) => line.text())).toEqual(["700 ml bottle: empty", "1000 ml bottle: empty"]);
    expect(empty.classes()).toContain("stock-badge--empty");

    const partly = mountBadge([row(700, 0, 0), row(1000, 400, 0)]);
    expect(partly.text()).toBe("1000 ml bottle: 400 ml open");
    expect(partly.classes()).not.toContain("stock-badge--empty");
});

test("uses the unit of the user", () => {
    state.defaultUnit = "cl";
    expect(mountBadge([row(700, 250, 0)]).text()).toBe("70 cl bottle: 25 cl open");
});

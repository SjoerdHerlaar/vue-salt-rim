import { beforeEach, expect, test, vi } from "vitest";
import BarAssistantClient from "@/api/BarAssistantClient";
import { useBarStock } from "../bar/useBarStock";

const GIN = { ingredient_id: 3, bottle_size_ml: 700, open_volume_ml: 250, sealed_count: 1, total_ml: 950 };
const RUM = { ...GIN, ingredient_id: 5 };
const { bar } = vi.hoisted(() => ({ bar: { id: 7, settings: { stock_tracking_enabled: true } } }));

vi.mock("@/AppState", () => ({
    default: class {
        bar = bar;
    },
}));
vi.mock("@/api/BarAssistantClient", () => ({ default: { getBarStock: vi.fn<typeof BarAssistantClient.getBarStock>() } }));

beforeEach(() => {
    vi.resetAllMocks();
    bar.settings.stock_tracking_enabled = true;
});

test("gives the stock of one ingredient", async () => {
    vi.mocked(BarAssistantClient.getBarStock).mockResolvedValue({ data: [GIN, RUM] } as never);
    const { refreshStock, stockOf } = useBarStock();
    await refreshStock();

    expect(BarAssistantClient.getBarStock).toHaveBeenCalledWith(7);
    expect(stockOf(3)).toEqual([GIN]);
    expect(stockOf(4)).toEqual([]);
});

test("asks for nothing when stock tracking is off", async () => {
    bar.settings.stock_tracking_enabled = false;
    const { refreshStock, stockOf } = useBarStock();
    await refreshStock();

    expect(BarAssistantClient.getBarStock).not.toHaveBeenCalled();
    expect(stockOf(3)).toEqual([]);
});

test("shows no stock when loading fails", async () => {
    vi.mocked(BarAssistantClient.getBarStock).mockRejectedValue(new Error("Server error"));
    const { refreshStock, stockOf } = useBarStock();
    await refreshStock();

    expect(stockOf(3)).toEqual([]);
});

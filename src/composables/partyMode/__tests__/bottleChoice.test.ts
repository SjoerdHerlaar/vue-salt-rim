import { expect, test } from "vitest";
import { canChooseBottle, chooseBottles, getRecipeLines, getUsedBottles, type Bottle, type RecipeLine } from "../bottleChoice";

function bottle(ingredientId: number, volumeMl: number | null, totalMl: number | null): Bottle {
    return { ingredientId, name: `Bottle ${ingredientId}`, amount: { amount: 1, units: "ml" }, volumeMl, totalMl, bottleSizeMl: totalMl === null ? null : 700 };
}

function line(bottles: Bottle[], optional = false): RecipeLine {
    return { ingredientId: 100 + (bottles[0]?.ingredientId ?? 0), name: "Line", note: null, optional, amount: { amount: 1, units: "ml" }, bottles };
}

function chosenIds(...args: Parameters<typeof chooseBottles>) {
    return chooseBottles(...args)?.map((chosen) => chosen?.ingredientId ?? null) ?? null;
}

test("chooses the first bottle with enough left", () => {
    const lines = [line([bottle(1, 30, 20), bottle(2, 30, 30), bottle(3, 30, 700)])];

    expect(chosenIds(lines, 1)).toEqual([2]);
    expect(chosenIds(lines, 2)).toEqual([3]);
    expect(chosenIds(lines, 24)).toBeNull();
});

test("keeps the picked bottle until it has too little left", () => {
    const lines = [line([bottle(1, 30, 700), bottle(2, 30, 70)])];
    const picked = [lines[0].bottles[1]];

    expect(chosenIds(lines, 2, picked)).toEqual([2]);
    expect(chosenIds(lines, 3, picked)).toEqual([1]);
});

test("lines that share a bottle can't both use the last bit", () => {
    const lines = [line([bottle(1, 30, 40), bottle(2, 30, 700)]), line([bottle(1, 30, 40)])];

    // The second line has no other bottle, so the first line gives it up
    expect(chosenIds(lines, 1)).toEqual([2, 1]);
    expect(canChooseBottle(lines, 1, 0, lines[0].bottles[0])).toBe(false);
    expect(canChooseBottle(lines, 1, 0, lines[0].bottles[1])).toBe(true);
    expect(chosenIds([lines[1], lines[1]], 1)).toBeNull();
});

test("without tracked stock or a volume there is always enough, but an empty bottle is empty", () => {
    expect(chosenIds([line([bottle(1, 30, null)])], 10)).toEqual([1]);
    expect(chosenIds([line([bottle(1, null, 10)])], 10)).toEqual([1]);
    expect(chosenIds([line([bottle(1, null, 0)])], 1)).toBeNull();
});

test("an optional ingredient never stands in the way of the drink", () => {
    const optional = line([bottle(1, 30, 40)], true);
    const required = line([bottle(1, 30, 40)]);

    expect(chosenIds([optional, required], 1)).toEqual([null, 1]);
    expect(chosenIds([optional], 1)).toEqual([1]);
    expect(chosenIds([optional], 2)).toEqual([null]);
});

test("small volumes add up without rounding errors", () => {
    expect(chosenIds([line([bottle(1, 0.1, 0.3)])], 3)).toEqual([1]);
});

test("finds the bottles on the shelf: the ingredient, variants and substitutes", () => {
    const base = { sort: 1, amount: 30, amount_max: null, units: "ml", volume_ml: 30, note: null, optional: false };
    const ingredient = (id: number) => ({ id, name: `Bottle ${id}`, slug: `${id}` });
    const cocktail = {
        ingredients: [
            {
                ...base,
                ingredient: ingredient(1),
                in_bar_shelf: true,
                is_specified: false,
                variants_in_shelf: [ingredient(2)],
                substitutes: [
                    { ingredient: ingredient(3), amount: 2, amount_max: null, units: "cl", volume_ml: 20, in_bar_shelf: true },
                    { ingredient: ingredient(4), amount: null, amount_max: null, units: null, volume_ml: null, in_bar_shelf: true },
                    { ingredient: ingredient(5), amount: null, amount_max: null, units: null, volume_ml: null, in_bar_shelf: false },
                ],
            },
            { ...base, ingredient: ingredient(6), in_bar_shelf: false, is_specified: true, variants_in_shelf: [ingredient(7)] },
        ],
    } as never;
    const stock = [
        { ingredient_id: 2, bottle_size_ml: 700, open_volume_ml: 100, sealed_count: 0, total_ml: 100 },
        { ingredient_id: 2, bottle_size_ml: 1000, open_volume_ml: 0, sealed_count: 1, total_ml: 1000 },
    ];

    const [first, second] = getRecipeLines(cocktail, stock);

    expect(first.bottles.map((b) => [b.ingredientId, b.volumeMl, b.totalMl])).toEqual([
        [1, 30, null],
        [2, 30, 1100],
        [3, 20, null],
        [4, 30, null],
    ]);
    expect(second.bottles).toEqual([]);
    // Starts with the open bottle
    expect(first.bottles[1].bottleSizeMl).toBe(700);
    expect(chosenIds([second], 1)).toEqual([null]);
});

test("only sends bottles that something is taken from, and an ingredient of the recipe once", () => {
    const lines = [line([bottle(1, 30, 700)]), line([bottle(2, 30, null)]), line([bottle(3, null, 700)]), line([bottle(4, 30, 10)], true), line([bottle(1, 20, 700)])];

    expect(getUsedBottles(lines, chooseBottles(lines, 1)!)).toEqual([{ recipe_ingredient_id: 101, ingredient_id: 1, bottle_size_ml: 700 }]);
});

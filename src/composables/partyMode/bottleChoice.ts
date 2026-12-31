import type { components } from "@/api/api";
import type { IngredientStock } from "@/composables/bar/useBarStock";

type Cocktail = components["schemas"]["Cocktail"];
type CocktailIngredient = components["schemas"]["CocktailIngredient"];

/** An ingredient on the shelf that can be used for a line of the recipe */
export interface Bottle {
    ingredientId: number;
    name: string;
    amount: { amount: number; amount_max?: number | null; units: string };
    /** For one drink, null when the units have no volume, like "leaves" */
    volumeMl: number | null;
    /** Null when the stock isn't tracked, being on the shelf is then enough */
    totalMl: number | null;
    /** The size to start with, the backend goes on with the other sizes. Null without tracked stock. */
    bottleSizeMl: number | null;
}

export interface RecipeLine {
    ingredientId: number;
    name: string;
    note: string | null;
    optional: boolean;
    amount: Bottle["amount"];
    bottles: Bottle[];
}

/** The chosen bottle per line. Null when nothing fits, which is only possible for an optional line or one without bottles. */
export type Choice = (Bottle | null)[];

/**
 * The recipe with the bottles that can be used: the ingredient itself, its variants and its substitutes.
 * The backend decides in the same way which cocktails are available, see StockAvailability.
 */
export function getRecipeLines(cocktail: Cocktail, stock: IngredientStock[]): RecipeLine[] {
    return (cocktail.ingredients ?? []).map((line) => ({
        ingredientId: line.ingredient.id,
        name: line.ingredient.name,
        note: line.note,
        optional: line.optional ?? false,
        amount: line,
        bottles: findBottles(line, stock),
    }));
}

function findBottles(line: CocktailIngredient, stock: IngredientStock[]): Bottle[] {
    const own = line.in_bar_shelf || line.in_bar_shelf_as_complex_ingredient ? [line.ingredient] : [];
    const variants = line.is_specified ? [] : (line.variants_in_shelf ?? []);
    const candidates = [
        ...[...own, ...variants].map((ingredient) => ({ ingredient, amount: line, volumeMl: line.volume_ml ?? null })),
        ...(line.substitutes ?? [])
            .filter((substitute) => substitute.in_bar_shelf)
            .map((substitute) =>
                substitute.amount !== null && substitute.units !== null
                    ? {
                          ingredient: substitute.ingredient,
                          amount: { amount: substitute.amount, amount_max: substitute.amount_max, units: substitute.units },
                          volumeMl: substitute.volume_ml ?? null,
                      }
                    : { ingredient: substitute.ingredient, amount: line, volumeMl: line.volume_ml ?? null },
            ),
    ];

    return candidates
        .filter(({ ingredient }, index) => candidates.findIndex((other) => other.ingredient.id === ingredient.id) === index)
        .map(({ ingredient, amount, volumeMl }) => {
            const sizes = stock.filter((s) => s.ingredient_id === ingredient.id);

            return {
                ingredientId: ingredient.id,
                name: ingredient.name,
                amount,
                volumeMl,
                totalMl: sizes.length > 0 ? sizes.reduce((total, size) => total + size.total_ml, 0) : null,
                bottleSizeMl: (sizes.find((size) => size.open_volume_ml > 0) ?? sizes.find((size) => size.total_ml > 0) ?? sizes[0])?.bottle_size_ml ?? null,
            };
        });
}

/**
 * Choose a bottle for every line, so that there is enough for all of them together. Keeps the preferred
 * bottles where possible. Returns null when there isn't enough for this number of drinks.
 */
export function chooseBottles(lines: RecipeLine[], drinks: number, preferred: Choice = []): Choice | null {
    const choice: Choice = lines.map(() => null);
    const isRequired = (line: RecipeLine) => !line.optional && line.bottles.length > 0;
    const left = divide(
        lines.flatMap((line, index) => (isRequired(line) ? [index] : [])),
        new Map(),
    );
    if (left === null) {
        return null;
    }

    // Optional ingredients get what is left, and never stand in the way of the drink
    let used = left;
    lines.forEach((line, index) => {
        if (line.optional) {
            used = divide([index], used) ?? used;
        }
    });

    return choice;

    /** Tries the bottles line by line, and goes a line back when it doesn't work out. Returns the used volumes. */
    function divide(indexes: number[], usedMl: Map<number, number>): Map<number, number> | null {
        const [index, ...others] = indexes;
        if (index === undefined) {
            return usedMl;
        }

        const preferredId = preferred[index]?.ingredientId;
        const bottles = [...lines[index].bottles].sort((a, b) => Number(b.ingredientId === preferredId) - Number(a.ingredientId === preferredId));
        for (const bottle of bottles) {
            const volumeMl = (usedMl.get(bottle.ingredientId) ?? 0) + (bottle.volumeMl ?? 0) * drinks;
            if (bottle.totalMl !== null && (bottle.totalMl <= 0 || Math.round(volumeMl * 100) > Math.round(bottle.totalMl * 100))) {
                continue;
            }

            const result = divide(others, new Map(usedMl).set(bottle.ingredientId, volumeMl));
            if (result !== null) {
                choice[index] = bottle;

                return result;
            }
        }

        return null;
    }
}

/** Whether this bottle can be picked for a line. Other lines may then get another bottle. */
export function canChooseBottle(lines: RecipeLine[], drinks: number, index: number, bottle: Bottle): boolean {
    // Required here, also for an optional line, because someone picks it
    const withBottle = lines.map((line, i) => (i === index ? { ...line, optional: false, bottles: [bottle] } : line));

    return chooseBottles(withBottle, drinks) !== null;
}

/** What making the drink takes from the stock, for the API */
export function getUsedBottles(lines: RecipeLine[], choice: Choice) {
    const used = lines.flatMap((line, index) => {
        const bottle = choice[index];

        return bottle && bottle.bottleSizeMl !== null && bottle.volumeMl !== null
            ? [{ recipe_ingredient_id: line.ingredientId, ingredient_id: bottle.ingredientId, bottle_size_ml: bottle.bottleSizeMl }]
            : [];
    });

    // The API doesn't take the same ingredient of a recipe twice
    return used.filter((bottle, index) => used.findIndex((other) => other.recipe_ingredient_id === bottle.recipe_ingredient_id) === index);
}

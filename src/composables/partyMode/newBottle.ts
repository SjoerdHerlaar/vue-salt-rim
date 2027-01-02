import { ref } from "vue";
import { matchesSearch, simplify } from "@/composables/partyMode/text";
import type { components } from "@/api/api";

export type Ingredient = Pick<components["schemas"]["Ingredient"], "id" | "name" | "in_bar_shelf" | "hierarchy">;

/** An ingredient that is in the app already, or a new one that is made when the bottle is added */
export interface ChosenIngredient {
    id: number | null;
    name: string;
    strength: number | null;
    type: { id: number; name: string } | null;
}

/** In ml */
export const BOTTLE_SIZES = [350, 500, 700, 750, 1000];
/** The part of the bottle that is left */
export const FILL_LEVELS = { full: 1, "three-quarters": 0.75, half: 0.5, quarter: 0.25 };
export type FillLevel = keyof typeof FILL_LEVELS;

const MAX_RESULTS = 24;
// The kinds that recipes ask for. Only the ones that the bar has as an ingredient get a button.
const COMMON_TYPES = [
    "Gin",
    "Vodka",
    "Light Rum",
    "Dark Rum",
    "Rum",
    "Bourbon Whiskey",
    "Scotch Whiskey",
    "Whiskey",
    "Tequila",
    "Mezcal",
    "Brandy",
    "Cognac",
    "Sweet Vermouth",
    "Dry Vermouth",
    "Amaro",
    "Triple Sec",
    "Amaretto",
    "Coffee Liqueur",
    "Liqueurs",
    "Sparkling Wine",
    "Beer",
];

/** What is on the shelf comes first, because someone often brings a bottle that the bar has already. Without a search it is only that. */
export function searchIngredients(ingredients: Ingredient[], search: string): Ingredient[] {
    // "Gin" before "Candied Ginger"
    const getRank = (ingredient: Ingredient) => (ingredient.in_bar_shelf ? 0 : 2) + (simplify(ingredient.name).startsWith(simplify(search)) ? 0 : 1);

    return ingredients
        .filter((ingredient) => (search.trim() ? matchesSearch(ingredient.name, search) : ingredient.in_bar_shelf))
        .sort((a, b) => getRank(a) - getRank(b) || a.name.localeCompare(b.name))
        .slice(0, MAX_RESULTS);
}

export function findCommonTypes(ingredients: Ingredient[]): Ingredient[] {
    return COMMON_TYPES.flatMap((type) => findByName(ingredients, type) ?? []);
}

export function findByName(ingredients: Ingredient[], name: string): Ingredient | undefined {
    return ingredients.find((ingredient) => simplify(ingredient.name) === simplify(name));
}

/** What was added last, for the message with Undo on the main menu */
export interface AddedBottle {
    name: string;
    /** Null when there is nothing to undo */
    changeId: string | null;
    /** Only when it was made for this bottle, Undo removes it too */
    newIngredientId: number | null;
}

export const addedBottle = ref<AddedBottle | null>(null);

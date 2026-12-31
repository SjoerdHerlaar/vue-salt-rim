import type { components } from "@/api/api";

type Cocktail = components["schemas"]["Cocktail"];

/**
 * Recipes name the kind of drink ("Bourbon", "Jamaican rum"), so the words in the names are enough
 * to recognize it. This also works for ingredients that the bar added itself.
 */
const SPIRITS: Record<string, RegExp> = {
    gin: /\bgin\b/,
    vodka: /\bvodka\b/,
    rum: /\b(rum|rhum|cachaca)\b/,
    whiskey: /\b(whiske?y|bourbon|rye|scotch)\b/,
    tequila: /\btequila\b/,
    mezcal: /\bmezcal\b/,
    brandy: /\b(brandy|cognac|armagnac|pisco|calvados)\b/,
};

export type CocktailFilter = keyof typeof SPIRITS | "alcohol-free";

function simplify(text: string) {
    return text
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();
}

function getFilters(cocktail: Cocktail): CocktailFilter[] {
    const names = (cocktail.ingredients ?? []).map((line) => simplify(line.ingredient.name));
    const spirits = Object.keys(SPIRITS).filter((spirit) => names.some((name) => SPIRITS[spirit].test(name)));

    // A spirit without a filled in strength also gives 0%, so don't call that alcohol-free
    return cocktail.abv === 0 && spirits.length === 0 ? ["alcohol-free"] : spirits;
}

/** The filters that show at least one cocktail */
export function findUsefulFilters(cocktails: Cocktail[]): CocktailFilter[] {
    const found = new Set(cocktails.flatMap(getFilters));

    return [...Object.keys(SPIRITS), "alcohol-free"].filter((filter) => found.has(filter));
}

/** Search in the names of the cocktails and their ingredients */
export function filterCocktails(cocktails: Cocktail[], search: string, filter: string | null): Cocktail[] {
    const words = simplify(search).split(/\s+/).filter(Boolean);

    return cocktails.filter((cocktail) => {
        const text = simplify([cocktail.name, ...(cocktail.ingredients ?? []).map((line) => line.ingredient.name)].join(" "));

        return words.every((word) => text.includes(word)) && (filter === null || getFilters(cocktail).includes(filter));
    });
}

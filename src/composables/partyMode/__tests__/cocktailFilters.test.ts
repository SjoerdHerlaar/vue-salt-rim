import { expect, test } from "vitest";
import { filterCocktails, findUsefulFilters } from "../cocktailFilters";

function cocktail(name: string, ingredients: string[], abv: number | null = 20) {
    return { name, abv, ingredients: ingredients.map((ingredient) => ({ ingredient: { name: ingredient } })) } as never;
}

const cocktails = [
    cocktail("Gimlet", ["London Dry Gin", "Lime juice"]),
    cocktail("Old Fashioned", ["Bourbon whiskey", "Angostura bitters"]),
    cocktail("Caipirinha", ["Cachaça", "Lime"]),
    cocktail("Ginger fizz", ["Ginger beer", "Lime juice"], 0),
    cocktail("House rum", ["My rum"], 0),
    cocktail("Mystery", ["Something"], null),
];

function names(search: string, filter: string | null = null) {
    return filterCocktails(cocktails, search, filter).map((c) => c.name);
}

test("only shows filters that have a cocktail", () => {
    expect(findUsefulFilters(cocktails)).toEqual(["gin", "rum", "whiskey", "alcohol-free"]);
    expect(findUsefulFilters([])).toEqual([]);
});

test("filters by spirit, and ginger is not gin", () => {
    expect(names("", "gin")).toEqual(["Gimlet"]);
    expect(names("", "whiskey")).toEqual(["Old Fashioned"]);
    expect(names("", "rum")).toEqual(["Caipirinha", "House rum"]);
});

test("a spirit without a strength, or an unknown strength, is not alcohol-free", () => {
    expect(names("", "alcohol-free")).toEqual(["Ginger fizz"]);
});

test("searches in names and ingredients, without accents and in any order", () => {
    expect(names("LIME")).toEqual(["Gimlet", "Caipirinha", "Ginger fizz"]);
    expect(names("cachaca")).toEqual(["Caipirinha"]);
    expect(names("lime gin", "gin")).toEqual(["Gimlet"]);
    expect(names("nothing")).toEqual([]);
});

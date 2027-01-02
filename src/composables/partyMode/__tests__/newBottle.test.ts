import { expect, test } from "vitest";
import { findByName, findCommonTypes, searchIngredients, type Ingredient } from "@/composables/partyMode/newBottle";

function ingredient(id: number, name: string, inBarShelf = false): Ingredient {
    return { id, name, in_bar_shelf: inBarShelf, hierarchy: {} } as Ingredient;
}

const ingredients = [
    ingredient(1, "Cachaça"),
    ingredient(2, "Vodka"),
    ingredient(3, "Old Tom Gin"),
    ingredient(4, "Gin"),
    ingredient(5, "Bombay Gin", true),
    ingredient(6, "Candied Ginger"),
];

test("finds ingredients by words without accents, what is on the shelf first", () => {
    const names = (search: string) => searchIngredients(ingredients, search).map((found) => found.name);

    expect(names("gin")).toEqual(["Bombay Gin", "Gin", "Candied Ginger", "Old Tom Gin"]);
    expect(names("gin old")).toEqual(["Old Tom Gin"]);
    expect(names("cachaca")).toEqual(["Cachaça"]);
    expect(names("whiskey")).toEqual([]);
    expect(names(" ")).toEqual(["Bombay Gin"]);
});

test("only has buttons for kinds that the bar knows", () => {
    expect(findCommonTypes(ingredients).map((type) => type.name)).toEqual(["Gin", "Vodka"]);
});

test("the same name with other capitals or spaces is the same ingredient", () => {
    expect(findByName(ingredients, " bombay GIN ")?.id).toBe(5);
    expect(findByName(ingredients, "Bombay")).toBeUndefined();
});

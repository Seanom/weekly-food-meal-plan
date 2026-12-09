import { describe, expect, it } from "vitest";
import { BUILT_IN_RECIPES } from "./boxRecipes";
import { formatIngredientLine, parseIngredientLine } from "./ingredientParse";

describe("parseIngredientLine", () => {
  it("splits an amount and a unit from the name", () => {
    expect(parseIngredientLine("150g basmati rice")).toEqual({ name: "basmati rice", measure: "150g" });
    expect(parseIngredientLine("2 tbsp tomato ketchup")).toEqual({ name: "tomato ketchup", measure: "2 tbsp" });
    expect(parseIngredientLine("1/4 tsp salt")).toEqual({ name: "salt", measure: "1/4 tsp" });
    expect(parseIngredientLine("1 1/2 cups plain flour")).toEqual({ name: "plain flour", measure: "1 1/2 cups" });
  });

  it("reads units written out, and drops 'of'", () => {
    expect(parseIngredientLine("20 g of mint, finely chopped")).toEqual({ name: "mint, finely chopped", measure: "20g" });
    expect(parseIngredientLine("450 grams Potatoes")).toEqual({ name: "Potatoes", measure: "450g" });
    expect(parseIngredientLine("12 milliliter(s) Balsamic Glaze")).toEqual({ name: "Balsamic Glaze", measure: "12ml" });
    expect(parseIngredientLine("2 tablespoons olive oil")).toEqual({ name: "olive oil", measure: "2 tbsp" });
    expect(parseIngredientLine("4 leaves of Baby Gem lettuce")).toEqual({ name: "Baby Gem lettuce", measure: "4 leaves" });
  });

  it("treats 'unit(s)' as a plain count", () => {
    expect(parseIngredientLine("½ unit(s) Apple")).toEqual({ name: "Apple", measure: "½" });
    expect(parseIngredientLine("2 unit(s) Burger Buns")).toEqual({ name: "Burger Buns", measure: "2" });
    expect(parseIngredientLine("1 sachet(s) Mixed Herbs")).toEqual({ name: "Mixed Herbs", measure: "1 sachet" });
  });

  it("keeps a count with no unit, and ranges", () => {
    expect(parseIngredientLine("2 large eggs")).toEqual({ name: "large eggs", measure: "2" });
    expect(parseIngredientLine("2-3 cloves garlic")).toEqual({ name: "garlic", measure: "2-3 cloves" });
    expect(parseIngredientLine("2 x 400g tins chopped tomatoes")).toEqual({ name: "400g tins chopped tomatoes", measure: "2" });
  });

  it("reads phrases with no number as the measure", () => {
    expect(parseIngredientLine("a pinch of salt")).toEqual({ name: "salt", measure: "pinch" });
    expect(parseIngredientLine("to taste pepper")).toEqual({ name: "pepper", measure: "to taste" });
  });

  it("keeps a line with no amount as a name", () => {
    expect(parseIngredientLine("  pepper  ")).toEqual({ name: "pepper", measure: "" });
    expect(parseIngredientLine("Salt and pepper")).toEqual({ name: "Salt and pepper", measure: "" });
    expect(parseIngredientLine("   ")).toBeNull();
  });
});

describe("formatIngredientLine", () => {
  it("reads back to the same ingredient for every built-in card", () => {
    for (const recipe of BUILT_IN_RECIPES) {
      for (const ingredient of recipe.ingredients) {
        expect(parseIngredientLine(formatIngredientLine(ingredient))).toEqual(ingredient);
      }
    }
  });
});

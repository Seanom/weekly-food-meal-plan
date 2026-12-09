import { beforeEach, describe, expect, it } from "vitest";
import {
  BEEF_CHEESEBURGER_WELLINGTON,
  CHRISTMAS_CAULIFLOWER_CHEESE_AND_ROAST_POTATOES,
  listBoxRecipes,
  loadBoxRecipes,
  parseIngredientLine,
  PORK_CHEESEBURGER_RICE_BOWL,
  saveBoxRecipes,
} from "./boxRecipes";
import { findCatalogEntry } from "./planner/catalog";
import { isPantryStaple } from "./planner/pantry";
import { buildPackShoppingListFromRecipes } from "./planner/shop";

describe("parseIngredientLine", () => {
  it("splits an amount and a short unit from the ingredient name", () => {
    expect(parseIngredientLine("150g basmati rice")).toEqual({ name: "basmati rice", measure: "150g" });
    expect(parseIngredientLine("2 tbsp tomato ketchup")).toEqual({
      name: "tomato ketchup",
      measure: "2 tbsp",
    });
    expect(parseIngredientLine("1 sachet spice mix")).toEqual({ name: "spice mix", measure: "1 sachet" });
    expect(parseIngredientLine("1/4 tsp salt")).toEqual({ name: "salt", measure: "1/4 tsp" });
  });

  it("keeps a line with no amount as a name", () => {
    expect(parseIngredientLine("  pepper  ")).toEqual({ name: "pepper", measure: "" });
    expect(parseIngredientLine("")).toBeNull();
  });
});

describe("box recipes", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the HelloFresh card and any card saved in the browser", () => {
    saveBoxRecipes([
      {
        id: "gousto:1",
        name: "Gousto stew",
        category: "Recipe box",
        servings: 2,
        ingredients: [{ name: "beef", measure: "300g" }],
      },
    ]);
    expect(loadBoxRecipes().map((recipe) => recipe.name)).toEqual(["Gousto stew"]);
    expect(listBoxRecipes().map((recipe) => recipe.id)).toEqual([
      PORK_CHEESEBURGER_RICE_BOWL.id,
      BEEF_CHEESEBURGER_WELLINGTON.id,
      CHRISTMAS_CAULIFLOWER_CHEESE_AND_ROAST_POTATOES.id,
      "gousto:1",
    ]);
  });

  it("prices the pork bowl from the 2-person card when People is 2", () => {
    const shop = buildPackShoppingListFromRecipes([PORK_CHEESEBURGER_RICE_BOWL], 2 / 5);
    const pork = shop.lines.find((line) => line.name === "Pork");
    const rice = shop.lines.find((line) => line.name === "Rice");
    expect(findCatalogEntry("pork mince")?.name).toBe("pork");
    expect(pork?.measures).toEqual(["240g"]);
    expect(rice?.measures).toEqual(["150g"]);
    expect(shop.pantry).toEqual(expect.arrayContaining(["Salt", "Tomato ketchup", "Water"]));
    expect(isPantryStaple("tomato ketchup")).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import type { Recipe } from "../types";
import { findCatalogEntry } from "./catalog";
import { isPantryStaple } from "./pantry";
import { buildPackShoppingListFromRecipes, ESTIMATED_PACK_PRICE } from "./shop";

const recipe = (id: string, ingredients: Recipe["ingredients"]): Recipe => ({
  id,
  name: `Recipe ${id}`,
  category: "Test",
  ingredients,
});

describe("catalog and pantry matching", () => {
  it("matches plurals, aliases and adjectives to one catalogue item", () => {
    expect(findCatalogEntry("Tomatoes")?.name).toBe("tomato");
    expect(findCatalogEntry("Chicken Breasts")?.name).toBe("chicken breast");
    expect(findCatalogEntry("fresh Basil")?.name).toBe("basil");
    expect(findCatalogEntry("Spaghetti")?.name).toBe("pasta");
    expect(findCatalogEntry("Peppers")?.name).toBe("red pepper");
  });

  it("keeps black pepper in the pantry and red pepper in the catalogue", () => {
    expect(isPantryStaple("Pepper")).toBe(true);
    expect(findCatalogEntry("Pepper")).toBeUndefined();
    expect(findCatalogEntry("Red Pepper")?.name).toBe("red pepper");
  });

  it("treats salt and oil as pantry staples", () => {
    expect(isPantryStaple("Salt")).toBe(true);
    expect(isPantryStaple("Olive Oil")).toBe(true);
    expect(isPantryStaple("Chicken Breast")).toBe(false);
  });
});

describe("buildPackShoppingListFromRecipes", () => {
  it("adds amounts across recipes and rounds up to whole packs", () => {
    const list = buildPackShoppingListFromRecipes([
      recipe("1", [{ name: "Carrot", measure: "1" }]),
      recipe("2", [{ name: "Carrots", measure: "2" }]),
    ]);
    const carrot = list.lines.find((line) => line.name === "Carrot");
    // 3 carrots at about 80g each is 240g, which still needs one 1kg bag.
    expect(carrot?.packs).toBe(1);
    expect(carrot?.packLabel).toBe("1kg bag");
    expect(carrot?.cost).toBeCloseTo(0.85);
    expect(carrot?.usedIn).toBe(2);
  });

  it("buys more packs when the amounts need them", () => {
    const list = buildPackShoppingListFromRecipes([
      recipe("1", [{ name: "Chicken breast", measure: "600g" }]),
      recipe("2", [{ name: "Chicken breast", measure: "600g" }]),
    ]);
    const chicken = list.lines.find((line) => line.name === "Chicken breast");
    expect(chicken?.packs).toBe(3); // 1200g needs three 500g packs
    expect(chicken?.packLabel).toBe("3 × 500g pack");
    expect(chicken?.cost).toBeCloseTo(3 * 3.9);
  });

  it("lists pantry staples separately and does not cost them", () => {
    const list = buildPackShoppingListFromRecipes([
      recipe("1", [
        { name: "Salt", measure: "1 tsp" },
        { name: "Olive oil", measure: "2 tbsp" },
        { name: "Onion", measure: "1" },
      ]),
    ]);
    expect(list.pantry).toEqual(["Olive oil", "Salt"]);
    expect(list.lines.map((line) => line.name)).toEqual(["Onion"]);
    expect(list.total).toBeCloseTo(1.4);
  });

  it("does not cost amounts it cannot read, such as 'to taste'", () => {
    const list = buildPackShoppingListFromRecipes([
      recipe("1", [{ name: "Carrot", measure: "To taste" }]),
    ]);
    const carrot = list.lines[0];
    expect(carrot.packs).toBe(1);
    expect(carrot.unparsed).toEqual(["To taste"]);
  });

  it("flags unknown ingredients as estimated and uses a default price", () => {
    const list = buildPackShoppingListFromRecipes([
      recipe("1", [{ name: "Mystery Herb", measure: "2 large" }]),
    ]);
    const unknown = list.lines[0];
    expect(unknown.estimated).toBe(true);
    expect(unknown.cost).toBe(ESTIMATED_PACK_PRICE);
    expect(list.estimatedLines).toBe(1);
  });

  it("applies price overrides per line", () => {
    const list = buildPackShoppingListFromRecipes(
      [recipe("1", [{ name: "Carrot", measure: "1" }])],
      1,
      { carrot: 2 },
    );
    expect(list.lines[0].packPrice).toBe(2);
    expect(list.total).toBe(2);
  });

  it("scales amounts for the number of people", () => {
    const small = buildPackShoppingListFromRecipes([
      recipe("1", [{ name: "Chicken breast", measure: "400g" }]),
    ]);
    const large = buildPackShoppingListFromRecipes(
      [recipe("1", [{ name: "Chicken breast", measure: "400g" }])],
      2,
    );
    expect(small.lines[0].packs).toBe(1);
    expect(large.lines[0].packs).toBe(2); // 800g needs two 500g packs
    expect(large.lines[0].measures).toEqual(["800g"]);
  });

  it("reports waste as the unused part of the packs", () => {
    const list = buildPackShoppingListFromRecipes([
      recipe("1", [{ name: "Carrot", measure: "240g" }]),
    ]);
    // 240g of a 1000g bag at £0.85 leaves 760g unused.
    expect(list.waste).toBeCloseTo(0.85 * (760 / 1000));
  });
});

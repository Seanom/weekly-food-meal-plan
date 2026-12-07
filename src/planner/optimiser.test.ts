import { describe, expect, it } from "vitest";
import { DAYS, type Recipe } from "../types";
import { buildPackShoppingList } from "./shop";
import { planMenu, usesIngredient } from "./optimiser";

const recipe = (id: string, ingredients: Recipe["ingredients"], category = "Test"): Recipe => ({
  id,
  name: `Recipe ${id}`,
  category,
  ingredients,
});

// Deterministic RNG so the optimiser's choices are repeatable.
function seededRng(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const chickenMains = Array.from({ length: 10 }, (_, i) =>
  recipe(`c${i}`, [
    { name: "Chicken breast", measure: "300g" },
    { name: "Onion", measure: "1" },
  ]),
);
const beefMains = Array.from({ length: 6 }, (_, i) =>
  recipe(`b${i}`, [
    { name: "Beef mince", measure: "500g" },
    { name: "Onion", measure: "1" },
  ]),
);
const mains = [...chickenMains, ...beefMains];

const sides = Array.from({ length: 3 }, (_, i) =>
  recipe(`s${i}`, [{ name: "Potato", measure: "2" }], "Side"),
);

describe("usesIngredient", () => {
  it("matches the anchor as a word in an ingredient name", () => {
    expect(usesIngredient(chickenMains[0], "chicken")).toBe(true);
    expect(usesIngredient(chickenMains[0], "beef")).toBe(false);
    expect(usesIngredient(recipe("x", [{ name: "Eggplant", measure: "1" }]), "egg")).toBe(false);
  });
});

describe("planMenu", () => {
  it("plans a full week with no repeated mains", () => {
    const { plan } = planMenu(mains, sides, { budget: 100, rng: seededRng(1) });
    const ids = DAYS.map((day) => plan[day].dinner?.id);
    expect(ids.every((id) => id !== undefined)).toBe(true);
    expect(new Set(ids).size).toBe(DAYS.length);
  });

  it("uses each anchor in at least the requested number of dinners", () => {
    const menu = planMenu(mains, sides, {
      budget: 100,
      anchors: ["chicken"],
      anchorDinners: 3,
      rng: seededRng(2),
    });
    expect(menu.anchorCoverage).toEqual([{ anchor: "chicken", dinners: expect.any(Number) }]);
    expect(menu.anchorCoverage[0].dinners).toBeGreaterThanOrEqual(3);
  });

  it("reports an anchor that no recipe uses", () => {
    const menu = planMenu(mains, sides, {
      budget: 100,
      anchors: ["salmon"],
      rng: seededRng(3),
    });
    expect(menu.anchorCoverage).toEqual([{ anchor: "salmon", dinners: 0 }]);
  });

  it("keeps the shop within a generous budget", () => {
    const menu = planMenu(mains, sides, { budget: 100, anchors: ["chicken"], rng: seededRng(4) });
    const shop = buildPackShoppingList(menu.plan, 1, menu.sidePlan);
    expect(shop.total).toBeLessThanOrEqual(100);
  });

  it("reports a shop over budget when the limit is too small", () => {
    const menu = planMenu(mains, sides, { budget: 1, rng: seededRng(5) });
    const shop = buildPackShoppingList(menu.plan, 1, menu.sidePlan);
    expect(shop.total).toBeGreaterThan(1);
  });

  it("gives every day a side when sides are available", () => {
    const { sidePlan } = planMenu(mains, sides, { budget: 100, rng: seededRng(6) });
    expect(DAYS.every((day) => sidePlan[day] !== undefined)).toBe(true);
  });

  it("is repeatable for the same random seed", () => {
    const options = { budget: 100, anchors: ["chicken"], rng: seededRng(9) };
    const first = planMenu(mains, sides, options);
    const second = planMenu(mains, sides, { ...options, rng: seededRng(9) });
    expect(DAYS.map((day) => first.plan[day].dinner?.id)).toEqual(
      DAYS.map((day) => second.plan[day].dinner?.id),
    );
  });

  it("needs at least seven mains", () => {
    expect(() => planMenu(chickenMains.slice(0, 6), sides, { budget: 100 })).toThrow(
      /Need at least 7 recipes/,
    );
  });
});

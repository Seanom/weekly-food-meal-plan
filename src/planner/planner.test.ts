import { describe, expect, it } from "vitest";
import { DAYS, MEAL_SLOTS, type Recipe } from "../types";
import {
  allRecipes,
  buildShoppingList,
  generateWeekPlan,
  regenerateSlot,
  replaceExcluded,
  shuffle,
  generateSidePlan,
  regenerateSide,
  replaceExcludedSides,
} from "./planner";

function makeRecipes(count: number): Recipe[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(i + 1),
    name: `Recipe ${i + 1}`,
    category: "Test",
    ingredients: [{ name: "Salt", measure: "1 pinch" }],
  }));
}

// Deterministic RNG so shuffles are repeatable.
function seededRng(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("shuffle", () => {
  it("keeps every item and does not mutate the input", () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffle(input, seededRng(1));
    expect(result.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("generateWeekPlan", () => {
  it("fills every day and slot", () => {
    const plan = generateWeekPlan(makeRecipes(21), MEAL_SLOTS, seededRng(7));
    for (const day of DAYS) {
      for (const slot of MEAL_SLOTS) {
        expect(plan[day][slot]).toBeDefined();
      }
    }
  });

  it("never repeats a recipe within the week", () => {
    const plan = generateWeekPlan(makeRecipes(30), MEAL_SLOTS, seededRng(42));
    const ids = allRecipes(plan).map((r) => r.id);
    expect(new Set(ids).size).toBe(21);
  });

  it("only fills the requested slots", () => {
    const plan = generateWeekPlan(makeRecipes(7), ["dinner"], seededRng(7));
    for (const day of DAYS) {
      expect(plan[day].dinner).toBeDefined();
      expect(plan[day].breakfast).toBeUndefined();
      expect(plan[day].lunch).toBeUndefined();
    }
    expect(allRecipes(plan)).toHaveLength(7);
  });

  it("produces an empty plan when no slots are enabled", () => {
    const plan = generateWeekPlan(makeRecipes(1), []);
    expect(allRecipes(plan)).toHaveLength(0);
  });

  it("throws when there are too few recipes", () => {
    expect(() => generateWeekPlan(makeRecipes(20))).toThrow(/at least 21/);
  });

  it("ignores duplicate recipes in the pool", () => {
    const recipes = [...makeRecipes(20), makeRecipes(1)[0]];
    expect(() => generateWeekPlan(recipes)).toThrow(/got 20/);
  });
});

describe("regenerateSlot", () => {
  it("swaps one meal for a recipe not already in the week", () => {
    const recipes = makeRecipes(30);
    const plan = generateWeekPlan(recipes, MEAL_SLOTS, seededRng(3));
    const oldRecipe = plan.Monday.lunch!;

    const next = regenerateSlot(plan, "Monday", "lunch", recipes, seededRng(9));

    expect(next.Monday.lunch!.id).not.toBe(oldRecipe.id);
    const ids = allRecipes(next).map((r) => r.id);
    expect(new Set(ids).size).toBe(21);
  });

  it("does not mutate the original plan", () => {
    const recipes = makeRecipes(30);
    const plan = generateWeekPlan(recipes, MEAL_SLOTS, seededRng(3));
    const before = plan.Monday.lunch!.id;
    regenerateSlot(plan, "Monday", "lunch", recipes, seededRng(9));
    expect(plan.Monday.lunch!.id).toBe(before);
  });

  it("throws when every recipe is already used", () => {
    const recipes = makeRecipes(21);
    const plan = generateWeekPlan(recipes, MEAL_SLOTS, seededRng(3));
    expect(() => regenerateSlot(plan, "Monday", "lunch", recipes)).toThrow(
      /No unused recipes/,
    );
  });
});

describe("buildShoppingList", () => {
  it("merges duplicate ingredients across recipes and keeps every measure", () => {
    const recipes: Recipe[] = makeRecipes(21).map((r, i) => ({
      ...r,
      ingredients:
        i === 0
          ? [{ name: "Onion", measure: "1" }]
          : i === 1
            ? [{ name: "  onion ", measure: "2 large" }]
            : [{ name: "Rice", measure: "100g" }],
    }));
    const plan = generateWeekPlan(recipes, MEAL_SLOTS, seededRng(5));
    const list = buildShoppingList(plan);

    const onion = list.find((item) => item.name.toLowerCase().includes("onion"));
    expect(onion).toBeDefined();
    expect(onion!.measures.sort()).toEqual(["1", "2 large"].sort());
  });

  it("sorts items alphabetically", () => {
    const plan = generateWeekPlan(
      makeRecipes(21).map((r, i) => ({
        ...r,
        ingredients: [{ name: `Item ${String.fromCharCode(90 - i)}`, measure: "1" }],
      })),
      MEAL_SLOTS,
      seededRng(11),
    );
    const names = buildShoppingList(plan).map((i) => i.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
});

describe("buildShoppingList scaling", () => {
  it("scales measures for the number of people", () => {
    const recipes: Recipe[] = makeRecipes(7).map((r, i) => ({
      ...r,
      ingredients: [{ name: `Item ${i}`, measure: "2 cups" }],
    }));
    const plan = generateWeekPlan(recipes, ["dinner"], seededRng(2));
    const doubled = buildShoppingList(plan, 2);
    expect(doubled).toHaveLength(7);
    expect(doubled.every((item) => item.measures[0] === "4 cups (960ml)")).toBe(true);
    expect(buildShoppingList(plan)[0].measures[0]).toBe("2 cups (480ml)");
  });
});

describe("replaceExcluded", () => {
  it("only swaps meals that are excluded, using unused recipes", () => {
    const recipes = makeRecipes(20);
    const plan = generateWeekPlan(recipes, ["dinner"], seededRng(4));
    const bad = plan.Wednesday.dinner!;
    const isExcluded = (r: Recipe) => r.id === bad.id;

    const next = replaceExcluded(plan, recipes, isExcluded, seededRng(8));

    expect(next.Wednesday.dinner!.id).not.toBe(bad.id);
    for (const day of DAYS.filter((d) => d !== "Wednesday")) {
      expect(next[day].dinner!.id).toBe(plan[day].dinner!.id);
    }
    expect(new Set(allRecipes(next).map((r) => r.id)).size).toBe(7);
    expect(plan.Wednesday.dinner!.id).toBe(bad.id); // input not mutated
  });

  it("throws when there are not enough acceptable recipes", () => {
    const recipes = makeRecipes(7);
    const plan = generateWeekPlan(recipes, ["dinner"], seededRng(1));
    expect(() => replaceExcluded(plan, recipes, (r) => r.id === "1")).toThrow(/Not enough/);
  });
});

describe("side planning", () => {
  const sides = makeRecipes(10).map((r) => ({ ...r, id: `side-${r.id}`, category: "Side" }));

  it("gives every day a side and avoids repeats while the pool allows", () => {
    const sidePlan = generateSidePlan(sides, seededRng(3));
    const ids = DAYS.map((day) => sidePlan[day]!.id);
    expect(new Set(ids).size).toBe(7);
  });

  it("reuses sides when there are fewer than seven", () => {
    const sidePlan = generateSidePlan(sides.slice(0, 3), seededRng(3));
    expect(DAYS.every((day) => sidePlan[day] !== undefined)).toBe(true);
  });

  it("returns an empty plan when there are no sides", () => {
    expect(generateSidePlan([])).toEqual({});
  });

  it("swaps one day's side for a different one, preferring unused sides", () => {
    const sidePlan = generateSidePlan(sides, seededRng(3));
    const before = sidePlan.Monday!.id;
    const next = regenerateSide(sidePlan, "Monday", sides, seededRng(5));

    expect(next.Monday!.id).not.toBe(before);
    expect(new Set(DAYS.map((d) => next[d]!.id)).size).toBe(7);
    expect(sidePlan.Monday!.id).toBe(before); // input not mutated
    for (const day of DAYS.filter((d) => d !== "Monday")) {
      expect(next[day]).toBe(sidePlan[day]);
    }
  });

  it("throws when there is no other side to swap in", () => {
    const only = sides.slice(0, 1);
    const sidePlan = generateSidePlan(only);
    expect(() => regenerateSide(sidePlan, "Monday", only)).toThrow(/No other sides/);
  });

  it("replaces excluded sides and fills days that have none", () => {
    const sidePlan = generateSidePlan(sides, seededRng(3));
    const banned = sidePlan.Tuesday!.id;
    const next = replaceExcludedSides(sidePlan, sides, (r) => r.id === banned, seededRng(2));

    expect(DAYS.some((d) => next[d]?.id === banned)).toBe(false);
    expect(DAYS.every((d) => next[d] !== undefined)).toBe(true);
    expect(next.Monday).toBe(sidePlan.Monday);

    const refilled = replaceExcludedSides({}, sides, () => false, seededRng(2));
    expect(DAYS.every((d) => refilled[d] !== undefined)).toBe(true);
  });

  it("leaves days without a side when every side is excluded", () => {
    const sidePlan = generateSidePlan(sides, seededRng(3));
    expect(replaceExcludedSides(sidePlan, sides, () => true)).toEqual({});
  });

  it("includes side ingredients in the shopping list", () => {
    const plan = generateWeekPlan(makeRecipes(7), ["dinner"], seededRng(1));
    const sideWithGarlic = {
      ...sides[0],
      ingredients: [{ name: "Garlic", measure: "2 cloves" }],
    };
    const list = buildShoppingList(plan, 2, generateSidePlan([sideWithGarlic]));
    expect(list.find((i) => i.name === "Garlic")?.measures).toEqual(["4 cloves"]);
  });
});


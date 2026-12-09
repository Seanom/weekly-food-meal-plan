import { describe, expect, it } from "vitest";
import type { Recipe } from "../types";
import { buildExclusionMatcher } from "./exclusions";

function recipe(name: string, ingredients: string[], category = "Other"): Recipe {
  return {
    id: name,
    name,
    category,
    ingredients: ingredients.map((i) => ({ name: i, measure: "1" })),
  };
}

describe("buildExclusionMatcher", () => {
  it("matches nothing when there are no exclusions", () => {
    expect(buildExclusionMatcher([])(recipe("Pad Thai", ["Prawns"]))).toBe(false);
  });

  it("treats 'fish' as a group that includes salmon and cod", () => {
    const noFish = buildExclusionMatcher(["fish"]);
    expect(noFish(recipe("Baked salmon with fennel", ["Salmon", "Fennel"]))).toBe(true);
    expect(noFish(recipe("Fish pie", ["Cod", "Potatoes"]))).toBe(true);
    expect(noFish(recipe("Pad Thai", ["Rice noodles", "Fish Sauce"]))).toBe(true);
    expect(noFish(recipe("Beef Wellington", ["Beef", "Mushrooms"]))).toBe(false);
  });

  it("does not treat prawns as fish, but does for seafood", () => {
    const prawns = recipe("Garlic prawns", ["Prawns", "Garlic"]);
    expect(buildExclusionMatcher(["fish"])(prawns)).toBe(false);
    expect(buildExclusionMatcher(["seafood"])(prawns)).toBe(true);
  });

  it("treats 'pasta' as a group, including the category", () => {
    const noPasta = buildExclusionMatcher(["pasta"]);
    expect(noPasta(recipe("Lasagne", ["Lasagne sheets", "Mince"]))).toBe(true);
    expect(noPasta(recipe("Weeknight dinner", ["Spaghetti"]))).toBe(true);
    expect(noPasta(recipe("Fettuccine Alfredo", ["Cream"], "Pasta"))).toBe(true);
    expect(noPasta(recipe("Chicken Fried Rice", ["Rice", "Egg"]))).toBe(false);
  });

  it("matches broccoli in the name or ingredients", () => {
    const noBroccoli = buildExclusionMatcher(["broccoli"]);
    expect(noBroccoli(recipe("Beef and Broccoli Stir-Fry", ["Beef"]))).toBe(true);
    expect(noBroccoli(recipe("Honey Chicken", ["Chicken", "Broccoli"]))).toBe(true);
    expect(noBroccoli(recipe("Roast Chicken", ["Chicken", "Carrots"]))).toBe(false);
  });

  it("matches other tags as whole words, with simple plurals", () => {
    const noEgg = buildExclusionMatcher(["egg"]);
    expect(noEgg(recipe("Omelette", ["Eggs"]))).toBe(true);
    expect(noEgg(recipe("Eggplant curry", ["Eggplant"]))).toBe(false);
    expect(buildExclusionMatcher(["Mushrooms"])(recipe("Stroganoff", ["Mushroom"]))).toBe(true);
  });

  it("combines several exclusions", () => {
    const matcher = buildExclusionMatcher(["fish", "pasta", "broccoli"]);
    expect(matcher(recipe("Salmon", ["Salmon"]))).toBe(true);
    expect(matcher(recipe("Penne", ["Penne"]))).toBe(true);
    expect(matcher(recipe("Broccoli soup", ["Broccoli"]))).toBe(true);
    expect(matcher(recipe("Chicken curry", ["Chicken", "Rice"]))).toBe(false);
  });

  it("treats UK and US names for the same ingredient as one", () => {
    expect(buildExclusionMatcher(["coriander"])(recipe("Salsa", ["Cilantro", "Lime"]))).toBe(true);
    expect(buildExclusionMatcher(["eggplant"])(recipe("Curry", ["Aubergines"]))).toBe(true);
    expect(buildExclusionMatcher(["cilantro"])(recipe("Salad", ["Coriander"]))).toBe(true);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { loadFavourites, saveFavourites, toggleFavourite } from "./favourites";
import type { Recipe } from "./types";

const recipe = (id: string): Recipe => ({
  id,
  name: `Recipe ${id}`,
  category: "Test",
  ingredients: [{ name: "Salt", measure: "1 pinch" }],
});

describe("toggleFavourite", () => {
  it("adds a recipe at the front, then removes it on the second toggle", () => {
    const one = toggleFavourite([], recipe("1"), 100);
    const two = toggleFavourite(one, recipe("2"), 200);
    expect(two.map((f) => f.recipe.id)).toEqual(["2", "1"]);
    expect(two[0].savedAt).toBe(200);

    const removed = toggleFavourite(two, recipe("2"));
    expect(removed.map((f) => f.recipe.id)).toEqual(["1"]);
  });

  it("does not mutate the input", () => {
    const list = toggleFavourite([], recipe("1"), 1);
    toggleFavourite(list, recipe("2"), 2);
    expect(list).toHaveLength(1);
  });
});

describe("favourites storage", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips through localStorage", () => {
    const list = toggleFavourite([], recipe("1"), 5);
    saveFavourites(list);
    expect(loadFavourites()).toEqual(list);
  });

  it("ignores corrupt or malformed data", () => {
    localStorage.setItem("meal-plan:favourites", "not json");
    expect(loadFavourites()).toEqual([]);
    localStorage.setItem("meal-plan:favourites", JSON.stringify([{ nope: true }, 3]));
    expect(loadFavourites()).toEqual([]);
  });
});

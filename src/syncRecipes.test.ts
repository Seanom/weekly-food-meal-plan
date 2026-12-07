import { describe, expect, it } from "vitest";
import type { Favourite } from "./favourites";
import { addToDay, emptyWeek } from "./thisWeek";
import { syncFavourites, syncWeek } from "./syncRecipes";
import type { Recipe } from "./types";

const recipe = (name: string): Recipe => ({ id: "import:a", name, category: "Imported", ingredients: [] });

describe("syncFavourites", () => {
  const favourites: Favourite[] = [
    { recipe: recipe("Tabbouleh"), savedAt: 1 },
    { recipe: { ...recipe("Other"), id: "mealdb:1" }, savedAt: 2 },
  ];

  it("brings a saved copy up to date", () => {
    const next = syncFavourites(favourites, [recipe("My tabbouleh")]);
    expect(next[0]).toEqual({ recipe: recipe("My tabbouleh"), savedAt: 1 });
    expect(next[1]).toBe(favourites[1]);
  });

  it("returns the same list when nothing changed", () => {
    expect(syncFavourites(favourites, [recipe("Tabbouleh")])).toBe(favourites);
    expect(syncFavourites(favourites, [])).toBe(favourites);
  });
});

describe("syncWeek", () => {
  const week = addToDay(addToDay(emptyWeek(), "Monday", recipe("Tabbouleh"), "main"), "Tuesday", recipe("Tabbouleh"), "side");

  it("updates mains and sides that are copies of an edited recipe", () => {
    const next = syncWeek(week, [recipe("My tabbouleh")]);
    expect(next.plan.Monday.dinner?.name).toBe("My tabbouleh");
    expect(next.sides.Tuesday?.name).toBe("My tabbouleh");
  });

  it("returns the same week when nothing changed", () => {
    expect(syncWeek(week, [recipe("Tabbouleh")])).toBe(week);
    expect(syncWeek(emptyWeek(), [recipe("x")]).sides).toEqual({});
  });
});

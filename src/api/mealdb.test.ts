import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  browseKind,
  clearMealDbCache,
  isBrowsableKind,
  isDinnerCandidate,
  isSideName,
  isStockThumbnail,
  matchesKind,
  normalizeMeal,
  searchRecipes,
} from "./mealdb";

describe("isStockThumbnail", () => {
  it("marks TheMealDB photos replaced from October 2025", () => {
    expect(
      isStockThumbnail("https://www.themealdb.com/images/media/meals/44bzep1761848278.jpg"),
    ).toBe(true);
    // An extra digit in the filename prefix still leaves a 2026 timestamp.
    expect(
      isStockThumbnail("https://www.themealdb.com/images/media/meals/5tf8j11782236249.jpg"),
    ).toBe(true);
  });

  it("leaves older meal photos and other urls unmarked", () => {
    expect(
      isStockThumbnail("https://www.themealdb.com/images/media/meals/sytuqu1511553755.jpg"),
    ).toBe(false);
    expect(isStockThumbnail("https://example.com/stew.jpg")).toBe(false);
    expect(isStockThumbnail(undefined)).toBe(false);
  });
});

describe("normalizeMeal", () => {
  it("maps TheMealDB fields into a Recipe", () => {
    const recipe = normalizeMeal({
      idMeal: "52772",
      strMeal: "Teriyaki Chicken Casserole",
      strCategory: "Chicken",
      strMealThumb: "https://example.com/thumb.jpg",
      strInstructions: "  Mix and bake.  ",
      strArea: "Japanese",
      strTags: "Meat, Casserole",
      strYoutube: "https://www.youtube.com/watch?v=abc",
      strSource: "javascript:alert(1)",
      strIngredient1: "soy sauce",
      strMeasure1: "3/4 cup",
      strIngredient2: "chicken",
      strMeasure2: "2 lbs",
      strIngredient3: "",
      strMeasure3: "",
    });

    expect(recipe).toEqual({
      id: "52772",
      name: "Teriyaki Chicken Casserole",
      category: "Chicken",
      thumbnail: "https://example.com/thumb.jpg",
      instructions: "Mix and bake.",
      area: "Japanese",
      tags: ["Meat", "Casserole"],
      youtube: "https://www.youtube.com/watch?v=abc",
      source: undefined,
      ingredients: [
        { name: "soy sauce", measure: "3/4 cup" },
        { name: "chicken", measure: "2 lbs" },
      ],
    });
  });

  it("skips empty ingredient slots and handles missing measures", () => {
    const recipe = normalizeMeal({
      idMeal: "1",
      strMeal: "Salad",
      strIngredient1: "Lettuce",
      strMeasure1: null,
      strIngredient2: null,
      strMeasure2: null,
    });
    expect(recipe.ingredients).toEqual([{ name: "Lettuce", measure: "" }]);
    expect(recipe.category).toBe("Other");
  });

  it("is not fooled by savoury dishes that contain dessert words", () => {
    expect(isDinnerCandidate("Vegan Chocolate Cake")).toBe(false);
    expect(isDinnerCandidate("Lemon Tart")).toBe(false);
    expect(isDinnerCandidate("Apple Pie")).toBe(false);
    expect(isDinnerCandidate("Cherry Pie")).toBe(false);
    expect(isDinnerCandidate("Blueberry Pancakes")).toBe(false);
    expect(isDinnerCandidate("Crab Cakes")).toBe(true);
    expect(isDinnerCandidate("Beef Wellington")).toBe(true);
    expect(isDinnerCandidate("Steak and Kidney Pie")).toBe(true);
  });

  it("recognises side dishes but not meals that contain a protein", () => {
    expect(isSideName("Classic Potato Salad")).toBe(true);
    expect(isSideName("Apple Potato Mash (Hete bliksem)")).toBe(true);
    expect(isSideName("Baba Ghanoush")).toBe(true);
    expect(isSideName("Chicken Salad With Mushrooms and Bacon")).toBe(false);
    expect(isSideName("Beef Wellington")).toBe(false);
  });
});

describe("searchRecipes", () => {
  const meal = { idMeal: "1", strMeal: "Aussie Burgers", strCategory: "Beef" };

  beforeEach(() => {
    clearMealDbCache();
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(responses: Record<string, unknown>) {
    const fetchMock = vi.fn(async (url: string) => {
      const term = (new URL(url).searchParams.get("s") ?? "").toLowerCase();
      return new Response(JSON.stringify({ meals: responses[term] ?? null }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("does not call the API for an empty query", async () => {
    const fetchMock = stubFetch({});
    expect(await searchRecipes("   ")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns normalized recipes", async () => {
    stubFetch({ burger: [meal] });
    const results = await searchRecipes("burger");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ id: "1", name: "Aussie Burgers", category: "Beef" });
  });

  it("tries the singular of a plural query first", async () => {
    const fetchMock = stubFetch({ burger: [meal] });
    const results = await searchRecipes("Burgers");
    expect(results).toHaveLength(1);
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("s")).toBe("Burger");
  });

  it("falls back to the original term when the singular finds nothing", async () => {
    stubFetch({ potatoes: [{ ...meal, idMeal: "2", strMeal: "Roast Potatoes" }] });
    const results = await searchRecipes("Potatoes");
    expect(results.map((r) => r.name)).toEqual(["Roast Potatoes"]);
  });

  it("returns an empty list when nothing matches, and caches the answer", async () => {
    const fetchMock = stubFetch({});
    expect(await searchRecipes("zzzz")).toEqual([]);
    await searchRecipes("zzzz");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("matchesKind", () => {
  const r = (name: string, category: string) => ({
    id: name,
    name,
    category,
    ingredients: [],
  });

  it("uses the TheMealDB category for starters, sides and desserts", () => {
    expect(matchesKind(r("Soup", "Starter"), "starter")).toBe(true);
    expect(matchesKind(r("Soup", "Starter"), "main")).toBe(false);
    expect(matchesKind(r("Chips", "Side"), "side")).toBe(true);
    expect(matchesKind(r("Trifle", "Dessert"), "dessert")).toBe(true);
  });

  it("recognises desserts and sides that are filed under a main category", () => {
    const cake = r("Vegan Chocolate Cake", "Vegan");
    expect(matchesKind(cake, "dessert")).toBe(true);
    expect(matchesKind(cake, "main")).toBe(false);
    const salad = r("Cucumber & fennel salad", "Vegetarian");
    expect(matchesKind(salad, "side")).toBe(true);
    expect(matchesKind(salad, "main")).toBe(false);
  });

  it("treats everything else as a main, and 'all' matches anything", () => {
    expect(matchesKind(r("Beef Wellington", "Beef"), "main")).toBe(true);
    expect(matchesKind(r("Pancakes", "Breakfast"), "main")).toBe(false);
    expect(matchesKind(r("Pancakes", "Breakfast"), "all")).toBe(true);
  });

  it("only starters, sides and desserts can be browsed", () => {
    expect(["starter", "side", "dessert"].every((k) => isBrowsableKind(k as never))).toBe(true);
    expect(isBrowsableKind("all")).toBe(false);
    expect(isBrowsableKind("main")).toBe(false);
  });
});

describe("browseKind", () => {
  beforeEach(() => {
    clearMealDbCache();
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lists a category and fetches full recipes up to the limit", async () => {
    const summaries = [1, 2, 3].map((n) => ({ idMeal: String(n), strMeal: `Dessert ${n}` }));
    const fetchMock = vi.fn(async (url: string) => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith("filter.php")) {
        expect(parsed.searchParams.get("c")).toBe("Dessert");
        return new Response(JSON.stringify({ meals: summaries }));
      }
      const id = parsed.searchParams.get("i");
      return new Response(
        JSON.stringify({ meals: [{ idMeal: id, strMeal: `Dessert ${id}`, strCategory: "Dessert" }] }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const { recipes, total } = await browseKind("dessert", 2);

    expect(total).toBe(3);
    expect(recipes.map((x) => x.name)).toEqual(["Dessert 1", "Dessert 2"]);
  });

  it("drops 'Unknown' areas and unsafe links", () => {
    const recipe = normalizeMeal({
      idMeal: "2",
      strMeal: "Mystery",
      strArea: "Unknown",
      strTags: null,
      strSource: "https://example.com/recipe",
      strYoutube: "",
    });
    expect(recipe.area).toBeUndefined();
    expect(recipe.tags).toBeUndefined();
    expect(recipe.youtube).toBeUndefined();
    expect(recipe.source).toBe("https://example.com/recipe");
  });
});

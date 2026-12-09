import { describe, expect, it } from "vitest";
import { isFormProblem, recipeFromForm } from "./recipeForm";
import type { Recipe } from "./types";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const VALID = { name: "Gousto stew", ingredients: "300g beef mince\n1 onion", servings: "2" };

const IMPORTED: Recipe = {
  id: "import:abc",
  name: "Tabbouleh",
  category: "Imported",
  thumbnail: "/recipe-images/import-abc.jpg",
  youtube: "https://youtu.be/x",
  utensils: ["Bowl"],
  ingredients: [{ name: "mint", measure: "20g" }],
  import: { url: "https://example.com/t", importedAt: 1, original: { id: "import:abc", name: "Tabbouleh", category: "Imported", ingredients: [] } },
};

describe("recipeFromForm", () => {
  it("builds a new recipe", () => {
    const result = recipeFromForm(form(VALID));
    if (isFormProblem(result)) throw new Error(result.problem);
    expect(result).toMatchObject({
      name: "Gousto stew",
      category: "Recipe box",
      servings: 2,
      ingredients: [
        { name: "beef mince", measure: "300g" },
        { name: "onion", measure: "1" },
      ],
    });
    expect(result.id).toMatch(/^box:/);
  });

  it("reads times, brand, lists and nutrition", () => {
    const result = recipeFromForm(
      form({
        ...VALID,
        prepMinutes: "10",
        cookMinutes: "35",
        totalMinutes: "45",
        brand: "other",
        sourceName: "bbcgoodfood.com",
        tags: "Quick, Family friendly,",
        allergens: "Milk",
        "nutrition.kcal": "561",
        "nutrition.salt": "2.5",
        "nutrition.fat": "",
        description: "  Cosy.  ",
      }),
    );
    expect(result).toMatchObject({
      prepMinutes: 10,
      cookMinutes: 35,
      totalMinutes: 45,
      brand: "other",
      sourceName: "bbcgoodfood.com",
      tags: ["Quick", "Family friendly"],
      allergens: ["Milk"],
      nutrition: { kcal: 561, salt: 2.5 },
      description: "Cosy.",
    });
    expect((result as Recipe).nutrition).not.toHaveProperty("fat");
  });

  it("drops the site name unless the brand is other, and the brand when none is chosen", () => {
    const named = recipeFromForm(form({ ...VALID, brand: "tesco", sourceName: "ignored" })) as Recipe;
    expect(named.brand).toBe("tesco");
    expect(named.sourceName).toBeUndefined();
    expect((recipeFromForm(form({ ...VALID, brand: "" })) as Recipe).brand).toBeUndefined();
    expect((recipeFromForm(form({ ...VALID, brand: "nonsense" })) as Recipe).brand).toBeUndefined();
  });

  it("keeps what the form does not cover when editing", () => {
    const result = recipeFromForm(form({ ...VALID, name: "My tabbouleh", brand: "morrisons" }), IMPORTED) as Recipe;
    expect(result).toMatchObject({
      id: "import:abc",
      name: "My tabbouleh",
      thumbnail: "/recipe-images/import-abc.jpg",
      youtube: "https://youtu.be/x",
      utensils: ["Bowl"],
      brand: "morrisons",
    });
    expect(result.import).toBe(IMPORTED.import);
  });

  it("lets a field be cleared when editing", () => {
    const result = recipeFromForm(form({ ...VALID, servings: "" }), { ...IMPORTED, servings: 4, totalMinutes: 10 }) as Recipe;
    expect(result.servings).toBeUndefined();
    expect(result.totalMinutes).toBeUndefined();
  });

  it("explains what is wrong", () => {
    expect(recipeFromForm(form({ ...VALID, name: "  " }))).toEqual({ problem: "Give the recipe a name." });
    expect(recipeFromForm(form({ ...VALID, ingredients: "\n  \n" }))).toEqual({ problem: "Add at least one ingredient." });
    expect(recipeFromForm(form({ ...VALID, servings: "0" }))).toEqual({ problem: "Servings must be a number above zero." });
    expect(recipeFromForm(form({ ...VALID, servings: "lots" }))).toEqual({ problem: "Servings must be a number above zero." });
  });
});

import { BRANDS } from "./brand";
import { parseIngredientLine } from "./ingredientParse";
import type { Brand, Nutrition, Recipe } from "./types";

export const NUTRITION_FIELDS: [key: keyof Nutrition, label: string][] = [
  ["kcal", "Calories (kcal)"],
  ["fat", "Fat (g)"],
  ["saturates", "Saturates (g)"],
  ["carbs", "Carbs (g)"],
  ["sugars", "Sugars (g)"],
  ["fibre", "Fibre (g)"],
  ["protein", "Protein (g)"],
  ["salt", "Salt (g)"],
];

const field = (data: FormData, name: string): string => String(data.get(name) ?? "").trim();

function positive(data: FormData, name: string): number | undefined {
  const text = field(data, name);
  if (!text) return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function list(data: FormData, name: string): string[] | undefined {
  const items = field(data, name)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length > 0 ? items : undefined;
}

function nutritionFrom(data: FormData): Nutrition | undefined {
  const nutrition: Nutrition = {};
  for (const [key] of NUTRITION_FIELDS) {
    const text = field(data, `nutrition.${key}`);
    const value = Number(text);
    if (text && Number.isFinite(value) && value >= 0) nutrition[key] = value;
  }
  return Object.keys(nutrition).length > 0 ? nutrition : undefined;
}

export interface FormProblem {
  problem: string;
}

/**
 * Reads the recipe form. Anything the form does not cover (the photo, links and
 * import record) is kept from `base`. Returns a message when the form cannot be saved.
 */
export function recipeFromForm(data: FormData, base?: Recipe): Recipe | FormProblem {
  const name = field(data, "name");
  if (!name) return { problem: "Give the recipe a name." };

  const ingredients = field(data, "ingredients")
    .split("\n")
    .map(parseIngredientLine)
    .filter((line): line is NonNullable<typeof line> => line !== null);
  if (ingredients.length === 0) return { problem: "Add at least one ingredient." };

  const servingsText = field(data, "servings");
  const servings = positive(data, "servings");
  if (servingsText && servings === undefined) return { problem: "Servings must be a number above zero." };

  const brandValue = field(data, "brand");
  const brand = BRANDS.includes(brandValue as Brand) ? (brandValue as Brand) : undefined;
  const source = field(data, "source");

  const recipe: Recipe = {
    ...base,
    id: base?.id ?? `box:${crypto.randomUUID()}`,
    name,
    category: field(data, "category") || base?.category || "Recipe box",
    ingredients,
    servings,
    area: field(data, "area") || undefined,
    description: field(data, "description") || undefined,
    difficulty: field(data, "difficulty") || undefined,
    instructions: field(data, "method") || undefined,
    brand,
    sourceName: brand === "other" ? field(data, "sourceName") || undefined : undefined,
    prepMinutes: positive(data, "prepMinutes"),
    cookMinutes: positive(data, "cookMinutes"),
    totalMinutes: positive(data, "totalMinutes"),
    tags: list(data, "tags"),
    allergens: list(data, "allergens"),
    nutrition: nutritionFrom(data),
    source: source || undefined,
  };
  return recipe;
}

export function isFormProblem(value: Recipe | FormProblem): value is FormProblem {
  return "problem" in value;
}

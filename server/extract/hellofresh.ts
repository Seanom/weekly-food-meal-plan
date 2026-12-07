import * as cheerio from "cheerio";
import type { Nutrition } from "../../src/types";
import { parseIsoDuration } from "./duration";
import { compactNutrition } from "./jsonld";
import { asString, cleanLine } from "./text";
import type { Extracted, JsonObject } from "./types";

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function names(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (isObject(item) ? asString(item.name) : undefined))
    .filter((name): name is string => name !== undefined);
}

const DIFFICULTY = ["Easy", "Easy", "Medium", "Hard"];

/** HelloFresh's nutrition table, per serving. Salt is in grams already. */
function nutritionFrom(value: unknown): Nutrition | undefined {
  if (!Array.isArray(value)) return undefined;
  const find = (name: string) => {
    const row = value.find((item) => isObject(item) && item.name === name);
    return isObject(row) && typeof row.amount === "number" ? row.amount : undefined;
  };
  return compactNutrition({
    kcal: find("Energy (kcal)"),
    fat: find("Fat"),
    saturates: find("of which saturates"),
    carbs: find("Carbohydrate"),
    sugars: find("of which sugars"),
    fibre: find("Dietary Fibre") ?? find("Fibre"),
    protein: find("Protein"),
    salt: find("Salt"),
  });
}

/** The recipe object inside the page's `__NEXT_DATA__`, when there is one. */
function embeddedRecipe($: cheerio.CheerioAPI): JsonObject | undefined {
  const raw = $("script#__NEXT_DATA__").contents().text();
  if (!raw) return undefined;
  try {
    const data = JSON.parse(raw) as JsonObject;
    const props = isObject(data.props) ? data.props : undefined;
    const pageProps = isObject(props?.pageProps) ? props.pageProps : undefined;
    const payload = isObject(pageProps?.ssrPayload) ? pageProps.ssrPayload : undefined;
    return isObject(payload?.recipe) ? payload.recipe : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Adds what HelloFresh's JSON-LD leaves out: allergens, utensils, difficulty and
 * the nutrition table. Anything the JSON-LD already found is kept.
 */
export function enrichHelloFresh($: cheerio.CheerioAPI, extracted: Extracted): Extracted {
  const recipe = embeddedRecipe($);
  if (!recipe) return extracted;

  const labelTags = Array.isArray(recipe.tags)
    ? recipe.tags
        .filter((tag) => isObject(tag) && tag.displayLabel === true)
        .map((tag) => cleanLine(asString((tag as JsonObject).name) ?? ""))
        .filter(Boolean)
    : [];
  const difficulty = typeof recipe.difficulty === "number" ? DIFFICULTY[recipe.difficulty] : undefined;

  return {
    ...extracted,
    totalMinutes: extracted.totalMinutes ?? parseIsoDuration(recipe.prepTime) ?? parseIsoDuration(recipe.totalTime),
    difficulty: extracted.difficulty ?? difficulty,
    allergens: extracted.allergens.length > 0 ? extracted.allergens : names(recipe.allergens),
    utensils: extracted.utensils.length > 0 ? extracted.utensils : names(recipe.utensils),
    nutrition: nutritionFrom(recipe.nutrition) ?? extracted.nutrition,
    tags: [...new Set([...extracted.tags, ...labelTags])],
  };
}

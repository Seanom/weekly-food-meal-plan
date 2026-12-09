import * as cheerio from "cheerio";
import { parseIngredientLine } from "../../src/ingredientParse";
import type { Ingredient, Nutrition } from "../../src/types";
import { parseIsoDuration } from "./duration";
import { asString, cleanLine, firstString, htmlToText } from "./text";
import type { Extracted, JsonObject } from "./types";

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function typesOf(node: JsonObject): string[] {
  const type = node["@type"];
  return (Array.isArray(type) ? type : [type]).filter((t): t is string => typeof t === "string");
}

/** Every schema.org node on the page, including those inside `@graph` and `mainEntity`. */
function collectNodes(value: unknown, into: JsonObject[], depth = 0): void {
  if (depth > 6) return;
  if (Array.isArray(value)) {
    for (const item of value) collectNodes(item, into, depth + 1);
    return;
  }
  if (!isObject(value)) return;
  into.push(value);
  collectNodes(value["@graph"], into, depth + 1);
  collectNodes(value.mainEntity, into, depth + 1);
}

/** The schema.org Recipe nodes in a page's JSON-LD scripts. */
export function findRecipeNodes($: cheerio.CheerioAPI): JsonObject[] {
  const nodes: JsonObject[] = [];
  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).contents().text().trim();
    if (!raw) return;
    try {
      collectNodes(JSON.parse(raw), nodes);
    } catch {
      // Some sites emit slightly invalid JSON-LD. Skip that block.
    }
  });
  return nodes.filter((node) => typesOf(node).includes("Recipe"));
}

/** The first integer in "4", "Serves 6" or ["4", "4 servings"]. */
export function parseServings(value: unknown): number | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = parseServings(item);
      if (found) return found;
    }
    return undefined;
  }
  const text = asString(value);
  const match = text?.match(/\d+/);
  const servings = match ? Number(match[0]) : undefined;
  return servings && servings >= 1 && servings <= 100 ? servings : undefined;
}

/** A number from "34.3 g", "829 kcal" or 18. Milligrams are converted to grams. */
function parseAmount(value: unknown): number | undefined {
  const text = asString(value);
  const match = text?.match(/(\d+(?:\.\d+)?)\s*([a-z]*)/i);
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return undefined;
  return /^mg$/i.test(match[2]) ? amount / 1000 : amount;
}

const round = (value: number) => Math.round(value * 100) / 100;

function parseNutrition(value: unknown): Nutrition | undefined {
  if (!isObject(value)) return undefined;
  // Schema.org lists sodium, not salt. Salt is 2.5 times the sodium.
  const sodium = parseAmount(value.sodiumContent);
  const nutrition: Nutrition = {
    kcal: parseAmount(value.calories),
    fat: parseAmount(value.fatContent),
    saturates: parseAmount(value.saturatedFatContent),
    carbs: parseAmount(value.carbohydrateContent),
    sugars: parseAmount(value.sugarContent),
    fibre: parseAmount(value.fiberContent),
    protein: parseAmount(value.proteinContent),
    salt: sodium === undefined ? undefined : round(sodium * 2.5),
  };
  return compactNutrition(nutrition);
}

/** Drops missing values, and returns undefined when nothing is left. */
export function compactNutrition(nutrition: Nutrition): Nutrition | undefined {
  const entries = Object.entries(nutrition).filter(
    ([, amount]) => typeof amount === "number" && Number.isFinite(amount),
  );
  return entries.length > 0 ? (Object.fromEntries(entries) as Nutrition) : undefined;
}

/** The text of every step, whether the page uses plain strings, HowToStep or HowToSection. */
function collectSteps(value: unknown, into: string[], depth = 0): void {
  if (depth > 5 || value === null || value === undefined) return;
  if (typeof value === "string") {
    into.push(...htmlToText(value).split("\n").filter(Boolean));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectSteps(item, into, depth + 1);
    return;
  }
  if (!isObject(value)) return;
  if (value.itemListElement !== undefined) {
    collectSteps(value.itemListElement, into, depth + 1);
    return;
  }
  const text = asString(value.text) ?? asString(value.name);
  if (text) into.push(htmlToText(text));
}

/** The largest image, whether the page gives a string, a list or ImageObjects. */
function pickImage(value: unknown, pageUrl: string): string | undefined {
  const candidates: { url: string; width: number }[] = [];
  const visit = (item: unknown) => {
    if (Array.isArray(item)) return item.forEach(visit);
    if (typeof item === "string") return candidates.push({ url: item, width: 0 });
    if (isObject(item)) {
      const url = asString(item.url) ?? asString(item.contentUrl);
      if (url) candidates.push({ url, width: Number(item.width) || 0 });
    }
  };
  visit(value);
  candidates.sort((a, b) => b.width - a.width);
  for (const { url } of candidates) {
    const resolved = resolveHttpUrl(url, pageUrl);
    if (resolved) return resolved;
  }
  return undefined;
}

export function resolveHttpUrl(value: string, base: string): string | undefined {
  try {
    const url = new URL(value.trim(), base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function toList(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(toList);
  const text = asString(value);
  return text
    ? text
        .split(",")
        .map((part) => cleanLine(part))
        .filter(Boolean)
    : [];
}

/** "Main course" or "main course" becomes "Main course". Side, starter and dessert match the app's kinds. */
export function normaliseCategory(value: string | undefined): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  const lower = text.toLowerCase();
  if (/\bdessert|pudding\b/.test(lower)) return "Dessert";
  if (/\bside\b/.test(lower)) return "Side";
  if (/\bstarter|appeti[sz]er\b/.test(lower)) return "Starter";
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function dietName(value: string): string {
  return value
    .replace(/^https?:\/\/schema\.org\//i, "")
    .replace(/Diet$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
}

function parseIngredients(value: unknown): Ingredient[] {
  const lines = Array.isArray(value) ? value : [value];
  return lines
    .map((line) => (typeof line === "string" ? parseIngredientLine(cleanLine(line)) : null))
    .filter((ingredient): ingredient is Ingredient => ingredient !== null);
}

/** Maps a schema.org Recipe node to the fields the app keeps. */
export function recipeFromJsonLd(node: JsonObject, pageUrl: string): Extracted {
  const prepMinutes = parseIsoDuration(node.prepTime);
  const cookMinutes = parseIsoDuration(node.cookTime);
  const totalMinutes =
    parseIsoDuration(node.totalTime) ??
    (prepMinutes !== undefined || cookMinutes !== undefined ? (prepMinutes ?? 0) + (cookMinutes ?? 0) : undefined);

  const instructions: string[] = [];
  collectSteps(node.recipeInstructions, instructions);

  const diets = toList(node.suitableForDiet).map(dietName).filter(Boolean);
  const tags = [...new Set([...toList(node.keywords), ...diets])];

  return {
    name: cleanLine(asString(node.name) ?? ""),
    description: cleanLine(asString(node.description) ?? "") || undefined,
    imageUrl: pickImage(node.image, pageUrl),
    prepMinutes,
    cookMinutes,
    totalMinutes,
    servings: parseServings(node.recipeYield),
    ingredients: parseIngredients(node.recipeIngredient),
    instructions,
    category: normaliseCategory(firstString(node.recipeCategory)),
    cuisine: firstString(node.recipeCuisine),
    tags,
    nutrition: parseNutrition(node.nutrition),
    allergens: [],
    utensils: [],
    canonicalUrl: resolveHttpUrl(asString(node["@id"])?.replace(/#.*$/, "") ?? "", pageUrl),
  };
}

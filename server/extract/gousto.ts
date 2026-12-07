import type { Ingredient, Nutrition } from "../../src/types";
import { compactNutrition } from "./jsonld";
import { asString, cleanLine, htmlToText } from "./text";
import type { Extracted, JsonObject } from "./types";

const API_BASE = "https://production-api.gousto.co.uk/cmsreadbroker/v1/recipe";

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Gousto's cookbook page is built in the browser, so its recipe is read from the API instead. */
export function goustoApiUrl(pageUrl: string): string | undefined {
  try {
    const url = new URL(pageUrl);
    if (!/(^|\.)gousto\.co\.uk$/i.test(url.hostname) || !url.pathname.startsWith("/cookbook/")) return undefined;
    const slug = url.pathname.split("/").filter(Boolean).at(-1);
    return slug && slug !== "cookbook" ? `${API_BASE}/${encodeURIComponent(slug)}` : undefined;
  } catch {
    return undefined;
  }
}

function sentenceCase(text: string): string {
  const trimmed = text.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function bestImage(value: unknown): string | undefined {
  const images = isObject(value) && Array.isArray(value.images) ? value.images : [];
  const sorted = images
    .filter(isObject)
    .map((image) => ({ url: asString(image.image), width: Number(image.width) || 0 }))
    .filter((image): image is { url: string; width: number } => image.url !== undefined)
    .sort((a, b) => b.width - a.width);
  return sorted[0]?.url;
}

const NO_SPACE_UNITS = new Set(["g", "kg", "mg", "ml", "l", "cl", "dl"]);

/** "Halloumi (200g)" is 200g of halloumi, and "White potato x4" is 4 white potatoes. */
function ingredientFromLabel(label: string, name: string, quantity: number): Ingredient {
  const pack = label.match(/\(([^)]+)\)/)?.[1].trim();
  const count = label.match(/\sx(\d+)\s*$/i)?.[1];
  const display = sentenceCase(name);
  if (pack) {
    const match = pack.match(/^(\d+(?:\.\d+)?)\s*([a-z]+)$/i);
    if (!match) return { name: display, measure: pack };
    const unit = match[2].toLowerCase();
    return { name: display, measure: `${Number(match[1]) * quantity}${NO_SPACE_UNITS.has(unit) ? "" : " "}${unit}` };
  }
  return { name: display, measure: count ?? String(quantity) };
}

/** The portion size a card is written for: 2 people when offered, otherwise the closest. */
function pickPortion(portions: JsonObject[]): JsonObject | undefined {
  const offered = portions.filter((portion) => portion.is_offered !== false);
  const pool = offered.length > 0 ? offered : portions;
  return pool.find((portion) => portion.portions === 2) ?? pool[0];
}

/**
 * Gousto lists every pack size of every ingredient, and says which packs
 * each portion size uses by SKU code, which ends the ingredient's title.
 */
function ingredientsFor(entry: JsonObject, portion: JsonObject | undefined): Ingredient[] {
  const ingredients = Array.isArray(entry.ingredients) ? entry.ingredients.filter(isObject) : [];
  const skus = Array.isArray(portion?.ingredients_skus) ? (portion.ingredients_skus as unknown[]).filter(isObject) : [];
  const result: Ingredient[] = [];

  for (const sku of skus) {
    const code = asString(sku.code);
    if (!code) continue;
    const match = ingredients.find((item) => asString(item.title)?.endsWith(code));
    if (!match) continue;
    const quantities = isObject(sku.quantities) ? sku.quantities : {};
    const quantity = Math.max(1, Number(quantities.in_box) || 1);
    result.push(
      ingredientFromLabel(asString(match.label) ?? "", cleanLine(asString(match.name) ?? asString(match.label) ?? ""), quantity),
    );
  }

  const basics = Array.isArray(entry.basics) ? entry.basics.filter(isObject) : [];
  for (const basic of basics) {
    const title = asString(basic.title);
    if (title) result.push({ name: title, measure: "" });
  }
  return result;
}

function nutritionFrom(value: unknown): Nutrition | undefined {
  const perPortion = isObject(value) && isObject(value.per_portion) ? value.per_portion : undefined;
  if (!perPortion) return undefined;
  // Gousto gives milligrams; the app uses grams.
  const grams = (key: string) => (typeof perPortion[key] === "number" ? Math.round((perPortion[key] as number) / 10) / 100 : undefined);
  return compactNutrition({
    kcal: typeof perPortion.energy_kcal === "number" ? perPortion.energy_kcal : undefined,
    fat: grams("fat_mg"),
    saturates: grams("fat_saturates_mg"),
    carbs: grams("carbs_mg"),
    sugars: grams("carbs_sugars_mg"),
    fibre: grams("fibre_mg"),
    protein: grams("protein_mg"),
    salt: grams("salt_mg"),
  });
}

/** Maps a Gousto API response to the fields the app keeps. */
export function extractGousto(response: unknown, pageUrl: string): Extracted | undefined {
  const data = isObject(response) && isObject(response.data) ? response.data : undefined;
  const entry = isObject(data?.entry) ? data.entry : undefined;
  if (!entry) return undefined;

  const name = cleanLine(asString(entry.title) ?? "");
  if (!name) return undefined;

  const portions = Array.isArray(entry.portion_sizes) ? entry.portion_sizes.filter(isObject) : [];
  const portion = pickPortion(portions);
  const servings = typeof portion?.portions === "number" ? portion.portions : undefined;

  const prepTimes = isObject(entry.prep_times) ? entry.prep_times : {};
  const totalMinutes = Number(servings && servings >= 3 ? prepTimes.for_4 : prepTimes.for_2) || Number(prepTimes.for_2) || undefined;

  const steps = Array.isArray(entry.cooking_instructions) ? entry.cooking_instructions.filter(isObject) : [];
  const instructions = [...steps]
    .sort((a, b) => Number(a.order) - Number(b.order))
    .map((step) => htmlToText(asString(step.instruction) ?? ""))
    .filter(Boolean);

  const allergens = (Array.isArray(entry.allergens) ? entry.allergens.filter(isObject) : [])
    .map((allergen) => asString(allergen.title))
    .filter((title): title is string => title !== undefined)
    .map(sentenceCase);

  const seo = isObject(entry.seo) ? entry.seo : {};
  const cuisine = isObject(entry.cuisine) ? asString(entry.cuisine.title) : undefined;
  const tags = (Array.isArray(entry.tags) ? entry.tags : [])
    .map((tag) => (typeof tag === "string" ? tag : isObject(tag) ? asString(tag.title) : undefined))
    .filter((tag): tag is string => tag !== undefined);

  return {
    name,
    description: cleanLine(asString(entry.description) ?? "") || undefined,
    imageUrl: bestImage(entry.media) ?? asString(seo.open_graph_image),
    totalMinutes,
    servings,
    ingredients: ingredientsFor(entry, portion),
    instructions,
    category: "Main",
    cuisine,
    tags,
    nutrition: nutritionFrom(entry.nutritional_information),
    allergens,
    utensils: [],
    canonicalUrl: asString(seo.canonical) ?? pageUrl,
  };
}

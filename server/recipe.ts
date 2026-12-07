import { createHash } from "node:crypto";
import { brandFromUrl, siteNameFromUrl } from "../src/brand";
import type { Recipe } from "../src/types";
import type { Extracted } from "./extract/types";

const TRACKING_PARAMS = /^(utm_|fbclid|gclid|mc_|ref$|cmpid)/i;

/** The same page always gives the same address, whatever tracking is attached. */
export function normaliseUrl(rawUrl: string): string {
  const url = new URL(rawUrl.trim());
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
  }
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.href;
}

export function recipeIdForUrl(normalisedUrl: string): string {
  return `import:${createHash("sha1").update(normalisedUrl).digest("hex").slice(0, 16)}`;
}

export interface BuildContext {
  /** The page the recipe was imported from, normalised. */
  url: string;
  now: number;
  /** A local photo path, or a remote link when the download failed. */
  thumbnail?: string;
}

/** Turns what was found on a page into a Recipe, with a list of anything worth a second look. */
export function buildRecipe(extracted: Extracted, { url, now, thumbnail }: BuildContext): { recipe: Recipe; warnings: string[] } {
  const warnings: string[] = [];
  if (extracted.ingredients.length === 0) warnings.push("No ingredients were found.");
  if (extracted.instructions.length === 0) warnings.push("No method was found.");
  if (extracted.servings === undefined) warnings.push("The number of servings was not found, so about 5 is assumed.");
  if (extracted.totalMinutes === undefined) warnings.push("The cooking time was not found.");

  const brand = brandFromUrl(url);
  const clean = <T,>(list: T[]): T[] | undefined => (list.length > 0 ? list : undefined);

  const base: Omit<Recipe, "import" | "editedAt"> = {
    id: recipeIdForUrl(url),
    name: extracted.name,
    category: extracted.category ?? "Imported",
    thumbnail,
    ingredients: extracted.ingredients,
    instructions: extracted.instructions.length > 0 ? extracted.instructions.join("\n\n") : undefined,
    area: extracted.cuisine,
    tags: clean(extracted.tags),
    source: extracted.canonicalUrl ?? url,
    servings: extracted.servings,
    brand,
    sourceName: brand === "other" ? siteNameFromUrl(url) : undefined,
    prepMinutes: extracted.prepMinutes,
    cookMinutes: extracted.cookMinutes,
    totalMinutes: extracted.totalMinutes,
    description: extracted.description,
    difficulty: extracted.difficulty,
    nutrition: extracted.nutrition,
    allergens: clean(extracted.allergens),
    utensils: clean(extracted.utensils),
  };
  // Undefined fields are dropped by JSON, so the stored copy and the snapshot match.
  const original = JSON.parse(JSON.stringify(base)) as Omit<Recipe, "import" | "editedAt">;
  return { recipe: { ...original, import: { url, importedAt: now, original } }, warnings };
}

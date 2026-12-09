import type { Brand, Recipe } from "./types";

export const BRAND_LABELS: Record<Brand, string> = {
  hellofresh: "HelloFresh",
  gousto: "Gousto",
  tesco: "Tesco",
  morrisons: "Morrisons",
  other: "Other",
};

export const BRANDS = Object.keys(BRAND_LABELS) as Brand[];

/** Picks the brand from a recipe page's address. Unknown sites are "other". */
export function brandFromUrl(url: string): Brand {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "other";
  }
  const is = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (host.includes("hellofresh.")) return "hellofresh";
  if (is("gousto.co.uk")) return "gousto";
  if (is("tesco.com")) return "tesco";
  if (is("morrisons.com")) return "morrisons";
  return "other";
}

/** A readable site name, e.g. "bbcgoodfood.com" from "https://www.bbcgoodfood.com/recipes/x". */
export function siteNameFromUrl(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}

export interface RecipeBadge {
  brand: Brand;
  label: string;
}

/** The flag shown on a recipe's photo, or nothing when the recipe has no known source. */
export function recipeBadge(recipe: Pick<Recipe, "brand" | "sourceName">): RecipeBadge | undefined {
  const { brand, sourceName } = recipe;
  if (!brand) return undefined;
  if (brand === "other") return sourceName ? { brand, label: sourceName } : undefined;
  return { brand, label: BRAND_LABELS[brand] };
}

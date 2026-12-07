import * as cheerio from "cheerio";
import { discoverRecipeLinks } from "./discover";
import { enrichHelloFresh } from "./hellofresh";
import { findRecipeNodes, recipeFromJsonLd, resolveHttpUrl } from "./jsonld";
import { cleanLine } from "./text";
import type { Candidate, Extracted } from "./types";

export interface PageExtraction {
  extracted?: Extracted;
  /** Set when the page is a list of recipes instead of one recipe. */
  candidates: Candidate[];
  warnings: string[];
}

/** Two or more recipe links and no recipe of its own means a listing page. */
const MIN_LISTING_LINKS = 2;

function metaContent($: cheerio.CheerioAPI, property: string): string | undefined {
  const value = $(`meta[property="${property}"], meta[name="${property}"]`).first().attr("content");
  return value ? cleanLine(value) || undefined : undefined;
}

/** Reads one recipe from a page, or the recipe links if the page is a listing. */
export function extractFromHtml(pageUrl: string, html: string): PageExtraction {
  const $ = cheerio.load(html);
  const host = new URL(pageUrl).hostname;

  const nodes = findRecipeNodes($)
    .map((node) => recipeFromJsonLd(node, pageUrl))
    .filter((recipe) => recipe.name);
  // A page may describe several recipes. The fullest one is the main recipe.
  const best = nodes.sort((a, b) => b.ingredients.length - a.ingredients.length)[0];

  if (best) {
    let extracted = best;
    if (host.includes("hellofresh.")) extracted = enrichHelloFresh($, extracted);
    const ogImage = metaContent($, "og:image");
    extracted = {
      ...extracted,
      imageUrl: extracted.imageUrl ?? (ogImage ? resolveHttpUrl(ogImage, pageUrl) : undefined),
    };
    return { extracted, candidates: [], warnings: [] };
  }

  const candidates = discoverRecipeLinks(html, pageUrl);
  if (candidates.length >= MIN_LISTING_LINKS) return { candidates, warnings: [] };

  const name = metaContent($, "og:title") ?? cleanLine($("title").first().text());
  if (!name) return { candidates: [], warnings: [] };
  const ogImage = metaContent($, "og:image");
  return {
    extracted: {
      name,
      description: metaContent($, "og:description"),
      imageUrl: ogImage ? resolveHttpUrl(ogImage, pageUrl) : undefined,
      ingredients: [],
      instructions: [],
      tags: [],
      allergens: [],
      utensils: [],
    },
    candidates: [],
    warnings: ["No recipe data was found on this page. Add the ingredients and method by editing the recipe."],
  };
}

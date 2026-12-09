import type { ImportResult } from "../src/importResult";
import { extractFromHtml, type PageExtraction } from "./extract";
import { extractGousto, goustoApiUrl } from "./extract/gousto";
import { downloadImage } from "./images";
import { buildRecipe, normaliseUrl, recipeIdForUrl } from "./recipe";
import { FetchError, type Fetcher } from "./safeFetch";
import type { RecipeStore } from "./store";

export interface ImportDeps {
  fetcher: Fetcher;
  store: RecipeStore;
  now: () => number;
}

export interface ImportOptions {
  /** The page's source, pasted by the user when the site refuses to be fetched. */
  html?: string;
  /** Replace a recipe that was imported from this address before. */
  overwrite?: boolean;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function readPage(url: string, deps: ImportDeps, html: string | undefined): Promise<PageExtraction> {
  const api = goustoApiUrl(url);
  // Gousto's page is built in the browser, so its recipe comes from its API.
  if (html === undefined && api) {
    const response = await deps.fetcher(api, { accept: "application/json" });
    const extracted = extractGousto(parseJson(response.body.toString("utf8")), url);
    return { extracted, candidates: [], warnings: [] };
  }
  if (html !== undefined) {
    const asJson = html.trimStart().startsWith("{") ? extractGousto(parseJson(html), url) : undefined;
    if (asJson) return { extracted: asJson, candidates: [], warnings: [] };
    return extractFromHtml(url, html);
  }
  const response = await deps.fetcher(url);
  if (/pdf/i.test(response.contentType)) {
    throw new FetchError("That link is a PDF. Recipe cards in PDF form cannot be imported. Use the recipe's web page instead.");
  }
  return extractFromHtml(response.url, response.body.toString("utf8"));
}

/** Imports one page as a recipe, or lists the recipe links if it is a listing page. */
export async function importUrl(rawUrl: string, deps: ImportDeps, options: ImportOptions = {}): Promise<ImportResult> {
  let url: string;
  try {
    url = normaliseUrl(rawUrl);
  } catch {
    return { url: rawUrl, status: "error", error: "That is not a valid web address.", canPasteHtml: false };
  }

  try {
    const id = recipeIdForUrl(url);
    const existing = deps.store.get(id);
    if (existing && !options.overwrite) return { url, status: "exists", recipe: existing };

    const page = await readPage(url, deps, options.html);
    if (page.candidates.length > 0) return { url, status: "candidates", candidates: page.candidates };
    if (!page.extracted) {
      return {
        url,
        status: "error",
        error: "No recipe was found on that page.",
        canPasteHtml: options.html === undefined,
      };
    }

    const warnings = [...page.warnings];
    let thumbnail: string | undefined;
    if (page.extracted.imageUrl) {
      try {
        const image = await downloadImage(deps.fetcher, page.extracted.imageUrl);
        if (existing) for (const file of deps.store.imagesOf(existing)) await deps.store.deleteImage(file);
        thumbnail = await deps.store.saveImage(id.replace(":", "-"), image.body, image.ext);
      } catch {
        thumbnail = page.extracted.imageUrl;
        warnings.push("The photo could not be downloaded, so the recipe links to the original instead.");
      }
    } else {
      warnings.push("No photo was found.");
    }

    const built = buildRecipe(page.extracted, { url, now: deps.now(), thumbnail });
    await deps.store.put(built.recipe);
    return { url, status: "imported", recipe: built.recipe, warnings: [...warnings, ...built.warnings] };
  } catch (error) {
    if (error instanceof FetchError) {
      return { url, status: "error", error: error.message, canPasteHtml: error.canPasteHtml };
    }
    return { url, status: "error", error: "A recipe could not be read from that page.", canPasteHtml: options.html === undefined };
  }
}

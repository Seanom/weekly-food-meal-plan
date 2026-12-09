import * as cheerio from "cheerio";
import { resolveHttpUrl } from "./jsonld";
import { cleanLine } from "./text";
import type { Candidate } from "./types";

const MAX_CANDIDATES = 100;

/** Path words that mark a list of recipes rather than one recipe. */
const LISTING_SEGMENTS = /^(collections?|categories|category|tags?|search|page|filter|all|index(\.html?)?)$/i;
const LISTING_SUFFIX = /(^|-)recipes?(\.html?)?$/i;

/** Whether a path looks like one recipe: `/recipes/<name>/...` or `/cookbook/<group>/<name>`. */
function looksLikeRecipePath(pathname: string): boolean {
  const segments = pathname.split("/").filter(Boolean);
  const anchor = segments.findIndex((segment) => /^(recipes?|cookbook)$/i.test(segment));
  if (anchor === -1) return false;
  const after = segments.slice(anchor + 1);
  if (after.length === 0) return false;
  if (after.some((segment) => LISTING_SEGMENTS.test(segment))) return false;
  const last = after[after.length - 1];
  // "/recipes/african-recipes" is a cuisine page. "/cookbook/recipes/some-dish" is a dish.
  if (after.length === 1 && LISTING_SUFFIX.test(last)) return false;
  return true;
}

/** Same site, ignoring a leading "www.". */
function sameSite(a: string, b: string): boolean {
  return a.replace(/^www\./, "") === b.replace(/^www\./, "");
}

function titleOf(element: ReturnType<cheerio.CheerioAPI>): string | undefined {
  const heading = cleanLine(element.find("h1,h2,h3,h4,h5").first().text());
  if (heading) return heading;
  const label = cleanLine(element.attr("aria-label") ?? element.attr("title") ?? "");
  if (label) return label;
  const alt = cleanLine(element.find("img[alt]").first().attr("alt") ?? "");
  if (alt) return alt;
  const text = cleanLine(element.text());
  return text ? text.slice(0, 120) : undefined;
}

/** Links on a listing page that probably lead to a single recipe. */
export function discoverRecipeLinks(html: string, pageUrl: string): Candidate[] {
  const $ = cheerio.load(html);
  const page = new URL(pageUrl);
  const found = new Map<string, Candidate>();

  $("a[href]").each((_, node) => {
    const href = $(node).attr("href");
    if (!href) return;
    const resolved = resolveHttpUrl(href, pageUrl);
    if (!resolved) return;
    const url = new URL(resolved);
    if (!sameSite(url.hostname, page.hostname)) return;
    url.hash = "";
    url.search = "";
    if (url.pathname === page.pathname || !looksLikeRecipePath(url.pathname)) return;
    const key = url.href;
    const title = titleOf($(node));
    const existing = found.get(key);
    if (!existing) found.set(key, { url: key, title });
    else if (!existing.title && title) existing.title = title;
  });

  return [...found.values()].slice(0, MAX_CANDIDATES);
}

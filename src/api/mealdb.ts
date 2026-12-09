import type { Ingredient, Recipe } from "../types";

const BASE_URL = "https://www.themealdb.com/api/json/v1/1";

/** Categories used to build a varied pool of recipes. */
export const CATEGORIES = [
  "Beef",
  "Chicken",
  "Pasta",
  "Seafood",
  "Vegetarian",
  "Vegan",
] as const;

interface RawMeal {
  idMeal: string;
  strMeal: string;
  strCategory?: string | null;
  strMealThumb?: string | null;
  [key: string]: string | null | undefined;
}

interface MealSummary {
  idMeal: string;
  strMeal: string;
  strMealThumb?: string | null;
}

/** TheMealDB uses "Unknown" and empty strings for missing values. */
function cleanField(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.toLowerCase() !== "unknown" ? trimmed : undefined;
}

function splitTags(value: string | null | undefined): string[] | undefined {
  const tags = (value ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return tags.length > 0 ? tags : undefined;
}

/**
 * TheMealDB replaced a large batch of meal photos with stock shots from
 * October 2025. Those files end in a unix timestamp. Older photos are left unmarked.
 */
const STOCK_PHOTO_FROM_UNIX = 1_759_276_800;

export function isStockThumbnail(url: string | undefined): boolean {
  if (!url) return false;
  const match = url.match(/(\d{10})\.[a-z0-9]+(?:$|[?#])/i);
  if (!match) return false;
  const stamped = Number(match[1]);
  return Number.isFinite(stamped) && stamped >= STOCK_PHOTO_FROM_UNIX;
}

/** Only keep http(s) links, so nothing unexpected ends up in an href. */
function safeUrl(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Converts a raw TheMealDB meal into the app's Recipe shape. */
export function normalizeMeal(raw: RawMeal): Recipe {
  const ingredients: Ingredient[] = [];
  for (let i = 1; i <= 20; i++) {
    const name = raw[`strIngredient${i}`]?.trim();
    if (!name) continue;
    const measure = raw[`strMeasure${i}`]?.trim() ?? "";
    ingredients.push({ name, measure });
  }
  return {
    id: raw.idMeal,
    name: raw.strMeal,
    category: raw.strCategory ?? "Other",
    thumbnail: raw.strMealThumb ?? undefined,
    ingredients,
    instructions: raw.strInstructions?.trim() || undefined,
    area: cleanField(raw.strArea),
    tags: splitTags(raw.strTags),
    youtube: safeUrl(raw.strYoutube),
    source: safeUrl(raw.strSource),
  };
}

/**
 * TheMealDB's category tags mix in desserts and breakfasts (e.g. "Vegan"
 * includes cakes), so we drop those by name. "Crab Cakes" and similar
 * savoury dishes are kept.
 */
const NON_DINNER_PATTERN =
  /\b(?:(?:apple|cherry|blueberry|pumpkin|pecan|peach|rhubarb|strawberry|lemon|key lime)\s+pies?|(?<!(?:crab|fish|rice|potato|salmon|tuna|bean|lentil|chickpea|veggie|vegetable)\s)cakes?|cheesecakes?|brownies?|cookies?|biscuits?|tarts?|puddings?|ice cream|sorbet|desserts?|muffins?|cupcakes?|donuts?|doughnuts?|pancakes?|waffles?|crumble|trifle|mousse|custard|fudge|truffles?|macarons?|scones?|cobbler|sundae|granola|porridge|smoothies?|flapjacks?|french toast)\b/i;

export function isDinnerCandidate(name: string): boolean {
  return !NON_DINNER_PATTERN.test(name);
}

/**
 * In-memory caches so regenerating a plan does not re-fetch data, mirrored
 * to localStorage so a page reload does not re-fetch everything.
 */
const categoryCache = new Map<string, MealSummary[]>();
const mealCache = new Map<string, Recipe>();

const STORE_PREFIX = "mealdb:v2:";
const STORE_TTL_MS = 24 * 60 * 60 * 1000;

function readStored<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(STORE_PREFIX + key);
    if (!raw) return undefined;
    const { savedAt, value } = JSON.parse(raw) as { savedAt: number; value: T };
    return Date.now() - savedAt < STORE_TTL_MS ? value : undefined;
  } catch {
    return undefined;
  }
}

function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(STORE_PREFIX + key, JSON.stringify({ savedAt: Date.now(), value }));
  } catch {
    // Storage unavailable or full: the in-memory cache still works.
  }
}

const delay = (attempt: number) =>
  new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));

/**
 * Retries rate-limited (HTTP 429) and network-level failures with exponential
 * backoff. Browsers report a 429 without CORS headers as "Failed to fetch",
 * so network errors are retried too.
 */
async function getJson<T>(url: string, retries = 4): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url);
    } catch (err) {
      if (attempt >= retries) throw err;
      await delay(attempt);
      continue;
    }
    if (response.status === 429 && attempt < retries) {
      await delay(attempt);
      continue;
    }
    if (!response.ok) {
      throw new Error(`TheMealDB request failed: ${response.status}`);
    }
    return (await response.json()) as T;
  }
}

/** Lists meal summaries for one category (cached). */
export async function fetchMealsByCategory(
  category: string,
): Promise<MealSummary[]> {
  const cached = categoryCache.get(category) ?? readStored<MealSummary[]>(`cat:${category}`);
  if (cached) {
    categoryCache.set(category, cached);
    return cached;
  }
  const data = await getJson<{ meals: MealSummary[] | null }>(
    `${BASE_URL}/filter.php?c=${encodeURIComponent(category)}`,
  );
  const meals = data.meals ?? [];
  categoryCache.set(category, meals);
  writeStored(`cat:${category}`, meals);
  return meals;
}

/** Fetches full recipe details by id (cached). */
export async function fetchRecipe(id: string): Promise<Recipe | null> {
  const cached = mealCache.get(id) ?? readStored<Recipe>(`recipe:${id}`);
  if (cached) {
    mealCache.set(id, cached);
    return cached;
  }
  const data = await getJson<{ meals: RawMeal[] | null }>(
    `${BASE_URL}/lookup.php?i=${encodeURIComponent(id)}`,
  );
  const raw = data.meals?.[0];
  if (!raw) return null;
  const recipe = normalizeMeal(raw);
  mealCache.set(id, recipe);
  writeStored(`recipe:${id}`, recipe);
  return recipe;
}

/**
 * Sides are identified by TheMealDB's "Side" category, or by a side-style
 * name (salad, mash, dip...) unless the name names a protein, so "Chicken
 * Salad" stays a main.
 */
const SIDE_CATEGORY = "Side";
const MAX_SIDE_SUMMARIES = 12;
const MAX_SIDES = 24;
const LOOKUP_BATCH_SIZE = 4;

const SIDE_PATTERN =
  /\b(salad|slaw|pickle|mash|mashed|soup|latkes|fritters|bharta|padron|pierogi|fries|chips|dips?|dressing|gravy|relish|sauerkraut|hummus|baba ghanoush|tzatziki|cacik|ezme|bravas|bread|flatbread|rice and peas|wedges|gratin|dauphinoise|guacamole|salsa|raita|chutney|kimchi|pilaf|pilau|couscous|tabbouleh|tabouleh|naan|pita|coleslaw)\b/i;
const PROTEIN_PATTERN =
  /\b(chicken|pollo|beef|carne|meatloaf|meatloaves|pork|lamb|mutton|goat|turkey|duck|salmon|tuna|cod|fish|prawns?|shrimp|sardines?|hake|squid|calamari|lobster|crab|clams?|mussels?|sausages?|chorizo|bacon|ham|meatballs?|mince|steak|halloumi|tofu|eggs?|lentils?|chickpeas?)\b/i;

export function isSideName(name: string): boolean {
  return SIDE_PATTERN.test(name) && !PROTEIN_PATTERN.test(name);
}

/**
 * Builds two pools of full recipes: mains (one per dinner slot) and sides
 * (suggested alongside a main). Each category contributes up to
 * `perCategory` mains. Desserts and sides are never offered as mains.
 */
export async function fetchRecipePools(
  categories: readonly string[] = CATEGORIES,
  perCategory = 6,
): Promise<{ mains: Recipe[]; sides: Recipe[] }> {
  const [sideList, ...summaryLists] = await Promise.all([
    fetchMealsByCategory(SIDE_CATEGORY),
    ...categories.map((c) => fetchMealsByCategory(c)),
  ]);
  const sideIds = new Set(sideList.map((m) => m.idMeal));
  const isSide = (m: MealSummary) => sideIds.has(m.idMeal) || isSideName(m.strMeal);
  const dinnerOk = (m: MealSummary) => isDinnerCandidate(m.strMeal);

  const mainIds = unique(
    summaryLists.flatMap((list) =>
      list
        .filter((m) => dinnerOk(m) && !isSide(m))
        .slice(0, perCategory)
        .map((m) => m.idMeal),
    ),
  );
  const sideIdList = unique([
    ...sideList
      .filter(dinnerOk)
      .slice(0, MAX_SIDE_SUMMARIES)
      .map((m) => m.idMeal),
    ...summaryLists
      .flat()
      .filter((m) => dinnerOk(m) && !sideIds.has(m.idMeal) && isSideName(m.strMeal))
      .map((m) => m.idMeal),
  ]).slice(0, MAX_SIDES);

  const fetched = await fetchRecipesInBatches(unique([...mainIds, ...sideIdList]));
  const byId = new Map<string, Recipe>();
  for (const recipe of fetched) {
    if (recipe) byId.set(recipe.id, recipe);
  }
  const pick = (ids: string[]) =>
    ids.map((id) => byId.get(id)).filter((r): r is Recipe => r !== undefined);
  return { mains: pick(mainIds), sides: pick(sideIdList) };
}

/** How many mains per category the Planner uses. Wider than the plan so ingredients repeat across dishes. */
const PLANNER_PER_CATEGORY = 12;
let plannerPool: Promise<{ mains: Recipe[]; sides: Recipe[] }> | undefined;

/**
 * A wider recipe pool for the Planner (about twice the plan's pool). It is
 * only fetched when the Planner is first opened, and reuses the same cached
 * and rate-limited requests as the rest of the app.
 */
export function fetchPlannerPool(): Promise<{ mains: Recipe[]; sides: Recipe[] }> {
  if (!plannerPool) {
    plannerPool = fetchRecipePools(CATEGORIES, PLANNER_PER_CATEGORY).catch((err: unknown) => {
      plannerPool = undefined; // allow a retry after a failure
      throw err;
    });
  }
  return plannerPool;
}

/** Fetches recipes in small batches: TheMealDB rate-limits bursts of requests (HTTP 429). */
async function fetchRecipesInBatches(ids: string[]): Promise<(Recipe | null)[]> {
  const fetched: (Recipe | null)[] = [];
  for (let i = 0; i < ids.length; i += LOOKUP_BATCH_SIZE) {
    const batch = ids.slice(i, i + LOOKUP_BATCH_SIZE);
    fetched.push(...(await Promise.all(batch.map((id) => fetchRecipe(id)))));
  }
  return fetched;
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

const searchCache = new Map<string, Recipe[]>();
const browseCache = new Map<string, { recipes: Recipe[]; total: number }>();

/** The kinds of recipe you can filter a search by. */
export type RecipeKind = "all" | "main" | "starter" | "side" | "dessert";
export type BrowsableKind = "starter" | "side" | "dessert";

const KIND_CATEGORY: Record<BrowsableKind, string> = {
  starter: "Starter",
  side: "Side",
  dessert: "Dessert",
};
const NON_MAIN_CATEGORIES = new Set(["starter", "side", "dessert", "breakfast"]);
const BROWSE_LIMIT = 12;

/** Starters, sides and desserts have their own TheMealDB category, so they can be browsed. */
export function isBrowsableKind(kind: RecipeKind): kind is BrowsableKind {
  return kind in KIND_CATEGORY;
}

/**
 * Whether a recipe belongs to a kind. Category tags alone are unreliable
 * (a "Vegan" cake is really a dessert), so names are checked as well.
 */
export function matchesKind(recipe: Recipe, kind: RecipeKind): boolean {
  const category = recipe.category.toLowerCase();
  switch (kind) {
    case "all":
      return true;
    case "starter":
      return category === "starter";
    case "side":
      return category === "side" || isSideName(recipe.name);
    case "dessert":
      return category === "dessert" || !isDinnerCandidate(recipe.name);
    case "main":
      return (
        !NON_MAIN_CATEGORIES.has(category) &&
        isDinnerCandidate(recipe.name) &&
        !isSideName(recipe.name)
      );
  }
}

/** Lists the first few recipes of a starter, side or dessert category. */
export async function browseKind(
  kind: BrowsableKind,
  limit = BROWSE_LIMIT,
): Promise<{ recipes: Recipe[]; total: number }> {
  const key = `${kind}:${limit}`;
  const cached = browseCache.get(key);
  if (cached) return cached;
  const summaries = await fetchMealsByCategory(KIND_CATEGORY[kind]);
  const fetched = await fetchRecipesInBatches(
    summaries.slice(0, limit).map((m) => m.idMeal),
  );
  const result = {
    recipes: fetched.filter((r): r is Recipe => r !== null),
    total: summaries.length,
  };
  browseCache.set(key, result);
  return result;
}

async function searchByName(term: string): Promise<Recipe[]> {
  const data = await getJson<{ meals: RawMeal[] | null }>(
    `${BASE_URL}/search.php?s=${encodeURIComponent(term)}`,
  );
  const recipes = (data.meals ?? []).map(normalizeMeal);
  for (const recipe of recipes) {
    mealCache.set(recipe.id, recipe);
    writeStored(`recipe:${recipe.id}`, recipe);
  }
  return recipes;
}

/**
 * Searches recipes by name (e.g. "burger"). A plural such as "burgers" is
 * tried as the singular first because TheMealDB matches substrings, so the
 * singular finds more ("Beef Burger" as well as "Aussie Burgers").
 */
export async function searchRecipes(query: string): Promise<Recipe[]> {
  const term = query.trim();
  if (!term) return [];
  const key = term.toLowerCase();
  const cached = searchCache.get(key);
  if (cached) return cached;

  const candidates = /[^s]s$/i.test(term) ? [term.slice(0, -1), term] : [term];
  let recipes: Recipe[] = [];
  for (const candidate of candidates) {
    recipes = await searchByName(candidate);
    if (recipes.length > 0) break;
  }
  searchCache.set(key, recipes);
  return recipes;
}

/** Clears caches. Exposed for tests. */
export function clearMealDbCache(): void {
  categoryCache.clear();
  mealCache.clear();
  searchCache.clear();
  browseCache.clear();
  plannerPool = undefined;
}

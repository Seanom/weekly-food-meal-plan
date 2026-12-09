import { BRANDS } from "../src/brand";
import type { Brand, ImportInfo, Ingredient, Nutrition, Recipe } from "../src/types";

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj => typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown, max = 20_000): string | undefined =>
  typeof value === "string" && value.trim() && value.length <= max ? value.trim() : undefined;

function minutes(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 100_000 ? Math.round(value) : undefined;
}

function strings(value: unknown, maxItems = 100): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.map((item) => text(item, 200)).filter((item): item is string => item !== undefined);
  return items.length > 0 ? items.slice(0, maxItems) : undefined;
}

/** A local photo path or an http(s) link. Anything else could end up in an img src. */
export function safeThumbnail(value: unknown): string | undefined {
  const raw = text(value, 2000);
  if (!raw) return undefined;
  if (/^\/recipe-images\/[A-Za-z0-9._-]+$/.test(raw)) return raw;
  return safeHttpUrl(raw);
}

export function safeHttpUrl(value: unknown): string | undefined {
  const raw = text(value, 2000);
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function ingredients(value: unknown): Ingredient[] | undefined {
  if (!Array.isArray(value) || value.length > 200) return undefined;
  const result: Ingredient[] = [];
  for (const item of value) {
    if (!isObj(item)) return undefined;
    const name = text(item.name, 300);
    if (!name) return undefined;
    result.push({ name, measure: typeof item.measure === "string" ? item.measure.trim().slice(0, 100) : "" });
  }
  return result;
}

function nutrition(value: unknown): Nutrition | undefined {
  if (!isObj(value)) return undefined;
  const result: Nutrition = {};
  for (const key of ["kcal", "fat", "saturates", "carbs", "sugars", "fibre", "protein", "salt"] as const) {
    const amount = value[key];
    if (typeof amount === "number" && Number.isFinite(amount) && amount >= 0 && amount < 100_000) result[key] = amount;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** Drops keys whose value is undefined, so stored recipes stay tidy. */
function tidy<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

type Core = Omit<Recipe, "import" | "editedAt">;

function core(value: Obj): Core | undefined {
  const id = text(value.id, 200);
  const name = text(value.name, 300);
  const list = ingredients(value.ingredients);
  if (!id || !name || !list) return undefined;
  const brand = BRANDS.includes(value.brand as Brand) ? (value.brand as Brand) : undefined;
  const servings = typeof value.servings === "number" && value.servings >= 1 && value.servings <= 100 ? value.servings : undefined;
  return tidy({
    id,
    name,
    category: text(value.category, 100) ?? "Recipe box",
    thumbnail: safeThumbnail(value.thumbnail),
    ingredients: list,
    instructions: text(value.instructions, 50_000),
    area: text(value.area, 100),
    tags: strings(value.tags),
    youtube: safeHttpUrl(value.youtube),
    source: safeHttpUrl(value.source),
    servings,
    brand,
    sourceName: text(value.sourceName, 100),
    prepMinutes: minutes(value.prepMinutes),
    cookMinutes: minutes(value.cookMinutes),
    totalMinutes: minutes(value.totalMinutes),
    description: text(value.description, 5000),
    difficulty: text(value.difficulty, 50),
    nutrition: nutrition(value.nutrition),
    allergens: strings(value.allergens),
    utensils: strings(value.utensils),
  });
}

/** A recipe from a client, cut down to the fields the app knows, or undefined if it is unusable. */
export function sanitiseRecipe(value: unknown): Recipe | undefined {
  if (!isObj(value)) return undefined;
  const recipe = core(value);
  if (!recipe) return undefined;
  const editedAt = typeof value.editedAt === "number" ? value.editedAt : undefined;
  const info = sanitiseImport(value.import);
  return tidy({ ...recipe, editedAt, import: info });
}

function sanitiseImport(value: unknown): ImportInfo | undefined {
  if (!isObj(value) || !isObj(value.original)) return undefined;
  const url = safeHttpUrl(value.url);
  const original = core(value.original);
  if (!url || !original || typeof value.importedAt !== "number") return undefined;
  return { url, importedAt: value.importedAt, original };
}

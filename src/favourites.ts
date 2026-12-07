import type { Recipe } from "./types";

export interface Favourite {
  recipe: Recipe;
  /** Epoch milliseconds when the recipe was saved. */
  savedAt: number;
}

const STORAGE_KEY = "meal-plan:favourites";

function isFavourite(value: unknown): value is Favourite {
  if (typeof value !== "object" || value === null) return false;
  const { recipe, savedAt } = value as Partial<Favourite>;
  return (
    typeof savedAt === "number" &&
    typeof recipe === "object" &&
    recipe !== null &&
    typeof recipe.id === "string" &&
    typeof recipe.name === "string" &&
    Array.isArray(recipe.ingredients)
  );
}

export function loadFavourites(): Favourite[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isFavourite) : [];
  } catch {
    return [];
  }
}

export function saveFavourites(favourites: Favourite[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(favourites));
  } catch {
    // Storage unavailable or full: favourites just won't persist.
  }
}

/** Adds the recipe (newest first) if it is not saved, otherwise removes it. */
export function toggleFavourite(
  favourites: readonly Favourite[],
  recipe: Recipe,
  now: number = Date.now(),
): Favourite[] {
  if (favourites.some((f) => f.recipe.id === recipe.id)) {
    return favourites.filter((f) => f.recipe.id !== recipe.id);
  }
  return [{ recipe, savedAt: now }, ...favourites];
}

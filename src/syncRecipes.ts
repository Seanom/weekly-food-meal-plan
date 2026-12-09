import type { Favourite } from "./favourites";
import type { ThisWeek } from "./thisWeek";
import type { Recipe } from "./types";

/**
 * Favourites and the week hold copies of recipes. When a recipe in the recipe
 * box is edited, the copies are brought up to date. Returns the same object
 * when nothing changed, so React does not re-render.
 */
function latest(recipe: Recipe, byId: ReadonlyMap<string, Recipe>): Recipe {
  const current = byId.get(recipe.id);
  return current && JSON.stringify(current) !== JSON.stringify(recipe) ? current : recipe;
}

export function syncFavourites(favourites: Favourite[], recipes: readonly Recipe[]): Favourite[] {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  let changed = false;
  const next = favourites.map((favourite) => {
    const recipe = latest(favourite.recipe, byId);
    if (recipe === favourite.recipe) return favourite;
    changed = true;
    return { ...favourite, recipe };
  });
  return changed ? next : favourites;
}

export function syncWeek(week: ThisWeek, recipes: readonly Recipe[]): ThisWeek {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  let changed = false;
  const swap = (recipe: Recipe): Recipe => {
    const next = latest(recipe, byId);
    if (next !== recipe) changed = true;
    return next;
  };
  const plan = Object.fromEntries(
    Object.entries(week.plan).map(([day, meals]) => [
      day,
      Object.fromEntries(Object.entries(meals).map(([slot, recipe]) => [slot, recipe ? swap(recipe) : recipe])),
    ]),
  ) as ThisWeek["plan"];
  const sides = Object.fromEntries(
    Object.entries(week.sides).map(([day, recipe]) => [day, recipe ? swap(recipe) : recipe]),
  ) as ThisWeek["sides"];
  return changed ? { plan, sides } : week;
}

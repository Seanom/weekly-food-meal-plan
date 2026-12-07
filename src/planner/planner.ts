import {
  DAYS,
  MEAL_SLOTS,
  type DayName,
  type MealSlot,
  type Recipe,
  type ShoppingItem,
  type SidePlan,
  type WeekPlan,
} from "../types";
import { formatMeasure, measureScale } from "./scale";
import { localiseText } from "../locale";

/** Fisher-Yates shuffle. Accepts an optional RNG so tests can be deterministic. */
export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Generates a 7-day plan for the given meal slots (all slots by default).
 * No recipe is repeated within the week. Throws if the pool has fewer
 * distinct recipes than days × slots.
 */
export function generateWeekPlan(
  recipes: readonly Recipe[],
  slots: readonly MealSlot[] = MEAL_SLOTS,
  rng: () => number = Math.random,
): WeekPlan {
  const unique = uniqueById(recipes);
  const slotsNeeded = DAYS.length * slots.length;
  if (unique.length < slotsNeeded) {
    throw new Error(
      `Need at least ${slotsNeeded} distinct recipes, got ${unique.length}`,
    );
  }
  const pool = shuffle(unique, rng);
  const plan = {} as WeekPlan;
  let index = 0;
  for (const day of DAYS) {
    plan[day] = {};
    for (const slot of slots) {
      plan[day][slot] = pool[index++];
    }
  }
  return plan;
}

/**
 * Replaces one meal with a recipe not already used in the week.
 * Returns a new plan; the input is not mutated.
 * Throws if no unused recipe is available.
 */
export function regenerateSlot(
  plan: WeekPlan,
  day: DayName,
  slot: MealSlot,
  recipes: readonly Recipe[],
  rng: () => number = Math.random,
): WeekPlan {
  const used = new Set(allRecipes(plan).map((r) => r.id));
  const candidates = uniqueById(recipes).filter((r) => !used.has(r.id));
  if (candidates.length === 0) {
    throw new Error("No unused recipes available to swap in");
  }
  const [replacement] = shuffle(candidates, rng);
  const next = structuredClone(plan);
  next[day][slot] = replacement;
  return next;
}

/**
 * Swaps out every meal for which `isExcluded` is true with an unused recipe
 * that is not excluded. Meals that are fine are left untouched. Returns a
 * new plan; throws if there are not enough acceptable recipes.
 */
export function replaceExcluded(
  plan: WeekPlan,
  recipes: readonly Recipe[],
  isExcluded: (recipe: Recipe) => boolean,
  rng: () => number = Math.random,
): WeekPlan {
  const used = new Set(allRecipes(plan).map((r) => r.id));
  const available = uniqueById(recipes).filter((r) => !isExcluded(r));
  const next = structuredClone(plan);
  for (const day of DAYS) {
    for (const slot of MEAL_SLOTS) {
      const current = next[day][slot];
      if (!current || !isExcluded(current)) continue;
      const candidates = available.filter((r) => !used.has(r.id));
      if (candidates.length === 0) {
        throw new Error("Not enough recipes left to replace excluded meals");
      }
      const [replacement] = shuffle(candidates, rng);
      next[day][slot] = replacement;
      used.add(replacement.id);
    }
  }
  return next;
}

/** Every recipe in the plan, in day and slot order. */
export function allRecipes(plan: WeekPlan): Recipe[] {
  return DAYS.flatMap((day) =>
    MEAL_SLOTS.flatMap((slot) => {
      const recipe = plan[day][slot];
      return recipe ? [recipe] : [];
    }),
  );
}

/**
 * Merges ingredients across the week. Ingredients are matched on a
 * normalized name (lowercase, trimmed). Measures are kept as a list so
 * the user can see the original quantities.
 */
export function buildShoppingList(
  plan: WeekPlan,
  scale = 1,
  sidePlan: SidePlan = {},
): ShoppingItem[] {
  const byName = new Map<string, ShoppingItem>();
  for (const recipe of [...allRecipes(plan), ...allSides(sidePlan)]) {
    const factor = measureScale(scale, recipe.servings);
    for (const { name: rawName, measure } of recipe.ingredients) {
      const name = localiseText(rawName);
      const key = normalizeIngredientName(name);
      let item = byName.get(key);
      if (!item) {
        item = { name: displayName(name), measures: [] };
        byName.set(key, item);
      }
      const trimmed = localiseText(formatMeasure(measure.trim(), factor));
      if (trimmed && !item.measures.includes(trimmed)) {
        item.measures.push(trimmed);
      }
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function normalizeIngredientName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function displayName(name: string): string {
  const trimmed = name.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function uniqueById(recipes: readonly Recipe[]): Recipe[] {
  const seen = new Set<string>();
  const result: Recipe[] = [];
  for (const recipe of recipes) {
    if (!seen.has(recipe.id)) {
      seen.add(recipe.id);
      result.push(recipe);
    }
  }
  return result;
}

/** The sides in the plan, in day order. */
export function allSides(sidePlan: SidePlan): Recipe[] {
  return DAYS.flatMap((day) => {
    const side = sidePlan[day];
    return side ? [side] : [];
  });
}

/**
 * Picks a side for each day, avoiding repeats until the pool runs out.
 * Returns an empty plan when there are no sides.
 */
export function generateSidePlan(
  sides: readonly Recipe[],
  rng: () => number = Math.random,
): SidePlan {
  const pool = shuffle(uniqueById(sides), rng);
  const plan: SidePlan = {};
  if (pool.length === 0) return plan;
  DAYS.forEach((day, i) => {
    plan[day] = pool[i % pool.length];
  });
  return plan;
}

/**
 * Replaces one day's side with a different one, preferring a side not already
 * used this week. Returns a new plan; throws if there is no other side.
 */
export function regenerateSide(
  sidePlan: SidePlan,
  day: DayName,
  sides: readonly Recipe[],
  rng: () => number = Math.random,
): SidePlan {
  const current = sidePlan[day];
  const others = uniqueById(sides).filter((r) => r.id !== current?.id);
  if (others.length === 0) throw new Error("No other sides available to swap in");
  const used = new Set(allSides(sidePlan).map((r) => r.id));
  const unused = others.filter((r) => !used.has(r.id));
  const [replacement] = shuffle(unused.length > 0 ? unused : others, rng);
  return { ...sidePlan, [day]: replacement };
}

/**
 * Drops sides that are excluded and gives every day without a side one that
 * is allowed (preferring sides not yet used). Days stay empty if no allowed
 * side is left.
 */
export function replaceExcludedSides(
  sidePlan: SidePlan,
  sides: readonly Recipe[],
  isExcluded: (recipe: Recipe) => boolean,
  rng: () => number = Math.random,
): SidePlan {
  const allowed = uniqueById(sides).filter((r) => !isExcluded(r));
  const next: SidePlan = {};
  for (const day of DAYS) {
    const side = sidePlan[day];
    if (side && !isExcluded(side)) next[day] = side;
  }
  for (const day of DAYS) {
    if (next[day] || allowed.length === 0) continue;
    const used = new Set(allSides(next).map((r) => r.id));
    const unused = allowed.filter((r) => !used.has(r.id));
    [next[day]] = shuffle(unused.length > 0 ? unused : allowed, rng);
  }
  return next;
}

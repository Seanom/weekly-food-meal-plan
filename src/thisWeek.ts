import { DAYS, type DayName, type Recipe, type SidePlan, type WeekPlan } from "./types";

/**
 * The week you are building yourself: a main (dinner) and a side for each
 * day, all empty to start with. Recipes are added from Search, or the
 * Planner fills the empty days.
 */
export interface ThisWeek {
  plan: WeekPlan;
  sides: SidePlan;
}

export type WeekSlot = "main" | "side";

const STORAGE_KEY = "meal-plan:this-week";

export function emptyWeek(): ThisWeek {
  return {
    plan: Object.fromEntries(DAYS.map((day) => [day, {}])) as WeekPlan,
    sides: {},
  };
}

/** Puts a recipe in a day's main or side slot, replacing what was there. */
export function addToDay(week: ThisWeek, day: DayName, recipe: Recipe, slot: WeekSlot): ThisWeek {
  if (slot === "side") return { ...week, sides: { ...week.sides, [day]: recipe } };
  return { ...week, plan: { ...week.plan, [day]: { ...week.plan[day], dinner: recipe } } };
}

/** Empties a day's main or side slot. */
export function removeFromDay(week: ThisWeek, day: DayName, slot: WeekSlot): ThisWeek {
  if (slot === "side") {
    const sides = { ...week.sides };
    delete sides[day];
    return { ...week, sides };
  }
  const meals = { ...week.plan[day] };
  delete meals.dinner;
  return { ...week, plan: { ...week.plan, [day]: meals } };
}

/** One main or side slot on one day. */
export interface SlotRef {
  day: DayName;
  slot: WeekSlot;
}

function dishAt(week: ThisWeek, { day, slot }: SlotRef): Recipe | undefined {
  return slot === "side" ? week.sides[day] : week.plan[day]?.dinner;
}

/**
 * Moves a dish to another day. A main only goes to a main slot and a side to a
 * side slot. If the target is already filled the two dishes swap places.
 * Anything that makes no sense (same slot, empty source, mixed kinds) changes nothing.
 */
export function moveInWeek(week: ThisWeek, from: SlotRef, to: SlotRef): ThisWeek {
  if (from.slot !== to.slot || from.day === to.day) return week;
  const moving = dishAt(week, from);
  if (!moving) return week;
  const displaced = dishAt(week, to);
  const placed = addToDay(week, to.day, moving, to.slot);
  return displaced
    ? addToDay(placed, from.day, displaced, from.slot)
    : removeFromDay(placed, from.day, from.slot);
}

/**
 * Copies a dish to another day, leaving the original where it is. A main only
 * goes to a main slot and a side to a side slot. Whatever was in the target is replaced.
 */
export function copyInWeek(week: ThisWeek, from: SlotRef, to: SlotRef): ThisWeek {
  if (from.slot !== to.slot || from.day === to.day) return week;
  const dish = dishAt(week, from);
  if (!dish) return week;
  return addToDay(week, to.day, dish, to.slot);
}

/**
 * Fills the empty main and side slots from a suggested menu. Slots you have
 * already filled are kept.
 */
export function fillEmptySlots(week: ThisWeek, menu: WeekPlan, menuSides: SidePlan): ThisWeek {
  let next = week;
  for (const day of DAYS) {
    const main = menu[day]?.dinner;
    if (main && !next.plan[day]?.dinner) next = addToDay(next, day, main, "main");
    const side = menuSides[day];
    if (side && !next.sides[day]) next = addToDay(next, day, side, "side");
  }
  return next;
}

/** How many main and side slots are filled. */
export function countFilled(week: ThisWeek): number {
  return (
    DAYS.filter((day) => week.plan[day]?.dinner).length +
    DAYS.filter((day) => week.sides[day]).length
  );
}

function isRecipe(value: unknown): value is Recipe {
  if (typeof value !== "object" || value === null) return false;
  const { id, name, ingredients } = value as Partial<Recipe>;
  return typeof id === "string" && typeof name === "string" && Array.isArray(ingredients);
}

/** Loads the saved week. Anything that is not a recipe is dropped, so bad data gives an empty week. */
export function loadThisWeek(): ThisWeek {
  const week = emptyWeek();
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return week;
    const { plan, sides } = parsed as { plan?: Record<string, { dinner?: unknown }>; sides?: Record<string, unknown> };
    let next = week;
    for (const day of DAYS) {
      const main = plan?.[day]?.dinner;
      if (isRecipe(main)) next = addToDay(next, day, main, "main");
      const side = sides?.[day];
      if (isRecipe(side)) next = addToDay(next, day, side, "side");
    }
    return next;
  } catch {
    return week;
  }
}

export function saveThisWeek(week: ThisWeek): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(week));
  } catch {
    // Storage unavailable or full: the week just won't persist.
  }
}

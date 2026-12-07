import { DAYS, type Recipe, type SidePlan, type WeekPlan } from "../types";
import { localiseText } from "../locale";
import { shuffle } from "./planner";
import { buildPackShoppingListFromRecipes, type PriceOverrides } from "./shop";

export interface PlanMenuOptions {
  /** Spending limit for the shop, in £. */
  budget: number;
  /** Ingredients the menu should use, e.g. ["chicken", "carrot"]. */
  anchors?: readonly string[];
  /** How many dinners should use each anchor. Default 2. */
  anchorDinners?: number;
  /** People scale: 1 is the recipes' own serving size. */
  scale?: number;
  /** Price per pack overrides, keyed by shop line. */
  overrides?: PriceOverrides;
  /** Random number source. Pass a seeded one in tests. */
  rng?: () => number;
  /** How many random starting menus to try. */
  restarts?: number;
  /** Swap attempts per starting menu. */
  iterations?: number;
}

export interface PlannedMenu {
  plan: WeekPlan;
  sidePlan: SidePlan;
  /** For each anchor, how many dinners use it (as a main or as the side). */
  anchorCoverage: { anchor: string; dinners: number }[];
}

interface Dinner {
  main: Recipe;
  side?: Recipe;
}

type Menu = Dinner[];

interface Context {
  mains: Recipe[];
  sides: Recipe[];
  anchors: string[];
  anchorDinners: number;
  budget: number;
  scale: number;
  overrides: PriceOverrides;
  /** Recipe id -> the anchors it uses, worked out once up front. */
  hits: Map<string, Set<string>>;
}

/*
 * Score (lower is better). Going over budget is by far the worst outcome.
 * Within budget, the score favours menus that share ingredients and leave less
 * food unused, with a small preference for cheaper menus.
 */
const OVER_BUDGET_PENALTY = 10;
const ANCHOR_SHORTFALL_PENALTY = 5;
const WASTE_WEIGHT = 0.5;
const COST_WEIGHT = 0.1;
const SHARED_BONUS = 0.1;

/** True when the recipe has an ingredient whose name contains the anchor word, e.g. "chicken" in "Chicken breast". */
export function usesIngredient(recipe: Recipe, anchor: string): boolean {
  const pattern = new RegExp(`\\b${anchor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:e?s)?\\b`, "i");
  return recipe.ingredients.some((ingredient) => pattern.test(localiseText(ingredient.name)));
}

function usesAnchor(ctx: Context, recipe: Recipe, anchor: string): boolean {
  return ctx.hits.get(recipe.id)?.has(anchor) ?? false;
}

function dinnerUsesAnchor(ctx: Context, dinner: Dinner, anchor: string): boolean {
  return (
    usesAnchor(ctx, dinner.main, anchor) ||
    (dinner.side !== undefined && usesAnchor(ctx, dinner.side, anchor))
  );
}

function scoreMenu(menu: Menu, ctx: Context): number {
  const recipes = menu.flatMap((dinner) => (dinner.side ? [dinner.main, dinner.side] : [dinner.main]));
  const shop = buildPackShoppingListFromRecipes(recipes, ctx.scale, ctx.overrides);
  const shared = shop.lines.filter((line) => !line.estimated && line.usedIn > 1).length;
  const overBy = Math.max(0, shop.total - ctx.budget);
  const shortfall = ctx.anchors.reduce(
    (sum, anchor) =>
      sum + Math.max(0, ctx.anchorDinners - menu.filter((d) => dinnerUsesAnchor(ctx, d, anchor)).length),
    0,
  );
  return (
    OVER_BUDGET_PENALTY * overBy +
    ANCHOR_SHORTFALL_PENALTY * shortfall +
    WASTE_WEIGHT * shop.waste +
    COST_WEIGHT * shop.total -
    SHARED_BONUS * shared
  );
}

/** A random week: anchors placed first, then the rest filled from the pool. */
function randomMenu(ctx: Context, rng: () => number): Menu {
  const mains = shuffle(ctx.mains, rng);
  const chosen: (Recipe | undefined)[] = DAYS.map(() => undefined);
  for (const anchor of ctx.anchors) {
    let covered = chosen.filter((r) => r !== undefined && usesAnchor(ctx, r, anchor)).length;
    for (const candidate of mains) {
      if (covered >= ctx.anchorDinners) break;
      if (chosen.includes(candidate) || !usesAnchor(ctx, candidate, anchor)) continue;
      const free = chosen.flatMap((r, i) => (r === undefined ? [i] : []));
      if (free.length === 0) break;
      chosen[free[Math.floor(rng() * free.length)]] = candidate;
      covered++;
    }
  }
  const rest = mains.filter((r) => !chosen.includes(r));
  const sides = shuffle(ctx.sides, rng);
  let next = 0;
  return DAYS.map((_, i) => ({
    main: chosen[i] ?? rest[next++],
    side: sides.length > 0 ? sides[i % sides.length] : undefined,
  }));
}

function replaceMain(menu: Menu, day: number, mains: Recipe[], rng: () => number): Menu | undefined {
  const used = new Set(menu.map((d) => d.main.id));
  const options = mains.filter((r) => !used.has(r.id));
  if (options.length === 0) return undefined;
  const replacement = options[Math.floor(rng() * options.length)];
  return menu.map((d, i) => (i === day ? { ...d, main: replacement } : d));
}

function replaceSide(menu: Menu, day: number, sides: Recipe[], rng: () => number): Menu | undefined {
  const current = menu[day].side;
  const used = new Set(menu.flatMap((d) => (d.side ? [d.side.id] : [])));
  const unused = sides.filter((r) => !used.has(r.id));
  const options = unused.length > 0 ? unused : sides.filter((r) => r.id !== current?.id);
  if (options.length === 0) return undefined;
  const replacement = options[Math.floor(rng() * options.length)];
  return menu.map((d, i) => (i === day ? { ...d, side: replacement } : d));
}

/** Hill-climbing: keep any single-dish swap that does not make the score worse. */
function improve(
  start: Menu,
  ctx: Context,
  rng: () => number,
  iterations: number,
): { menu: Menu; score: number } {
  let menu = start;
  let score = scoreMenu(menu, ctx);
  for (let step = 0; step < iterations; step++) {
    const day = Math.floor(rng() * DAYS.length);
    const candidate =
      ctx.sides.length > 0 && rng() < 0.4
        ? replaceSide(menu, day, ctx.sides, rng)
        : replaceMain(menu, day, ctx.mains, rng);
    if (!candidate) continue;
    const candidateScore = scoreMenu(candidate, ctx);
    if (candidateScore <= score) {
      menu = candidate;
      score = candidateScore;
    }
  }
  return { menu, score };
}

function uniqueById(recipes: readonly Recipe[]): Recipe[] {
  const seen = new Map<string, Recipe>();
  for (const recipe of recipes) if (!seen.has(recipe.id)) seen.set(recipe.id, recipe);
  return [...seen.values()];
}

function toPlannedMenu(menu: Menu, ctx: Context): PlannedMenu {
  const plan = {} as WeekPlan;
  const sidePlan: SidePlan = {};
  DAYS.forEach((day, i) => {
    const dinner = menu[i];
    plan[day] = { dinner: dinner.main };
    if (dinner.side) sidePlan[day] = dinner.side;
  });
  const anchorCoverage = ctx.anchors.map((anchor) => ({
    anchor,
    dinners: menu.filter((d) => dinnerUsesAnchor(ctx, d, anchor)).length,
  }));
  return { plan, sidePlan, anchorCoverage };
}

/**
 * Suggests a week of dinners (a main plus an optional side per day) that
 * fits the budget, uses each anchor ingredient in enough dinners, and shares
 * ingredients between dishes so less is bought and wasted.
 *
 * Throws when the pool has fewer than seven distinct mains.
 */
export function planMenu(
  mains: readonly Recipe[],
  sides: readonly Recipe[],
  options: PlanMenuOptions,
): PlannedMenu {
  const uniqueMains = uniqueById(mains);
  if (uniqueMains.length < DAYS.length) {
    throw new Error(`Need at least ${DAYS.length} recipes to plan a week, got ${uniqueMains.length}`);
  }
  const anchors = [
    ...new Set((options.anchors ?? []).map((a) => a.trim().toLowerCase()).filter((a) => a !== "")),
  ];
  const everything = [...uniqueMains, ...uniqueById(sides)];
  const hits = new Map<string, Set<string>>();
  for (const recipe of everything) {
    hits.set(recipe.id, new Set(anchors.filter((anchor) => usesIngredient(recipe, anchor))));
  }
  const ctx: Context = {
    mains: uniqueMains,
    sides: uniqueById(sides),
    anchors,
    anchorDinners: Math.min(options.anchorDinners ?? 2, DAYS.length),
    budget: options.budget,
    scale: options.scale ?? 1,
    overrides: options.overrides ?? {},
    hits,
  };

  const rng = options.rng ?? Math.random;
  const restarts = Math.max(1, options.restarts ?? 8);
  const iterations = options.iterations ?? 200;
  let best: Menu | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < restarts; attempt++) {
    const result = improve(randomMenu(ctx, rng), ctx, rng, iterations);
    if (result.score < bestScore) {
      best = result.menu;
      bestScore = result.score;
    }
  }
  return toPlannedMenu(best ?? randomMenu(ctx, rng), ctx);
}

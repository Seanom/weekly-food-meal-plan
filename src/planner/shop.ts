import type { Recipe, SidePlan, WeekPlan } from "../types";
import { localiseText } from "../locale";
import { allRecipes, allSides, normalizeIngredientName } from "./planner";
import { formatMeasure, measureScale } from "./scale";
import { findCatalogEntry, type CatalogEntry } from "./catalog";
import { isPantryStaple } from "./pantry";
import { amountInUnit, parseMeasure } from "./quantity";

/** Price per pack in £, keyed by shop line key. Set by the user to correct an estimate. */
export type PriceOverrides = Record<string, number>;

/** Used for ingredients we do not price: one pack at a rough guess. */
export const ESTIMATED_PACK_PRICE = 1.5;

export interface ShopLine {
  key: string;
  name: string;
  packs: number;
  /** e.g. "2 × 1kg bag" or "1 pack (estimated)". */
  packLabel: string;
  packPrice: number;
  cost: number;
  /** True when we do not know the ingredient, so the price is a guess. */
  estimated: boolean;
  /** How many recipe ingredient lines use this item (more than one means it is shared). */
  usedIn: number;
  /** £ value of the part of the bought packs the week does not use. */
  waste: number;
  /** Amounts as the recipes show them, scaled for the number of people. */
  measures: string[];
  /** Amounts we could not convert, e.g. "to taste". These are not costed. */
  unparsed: string[];
}

export interface PackShoppingList {
  lines: ShopLine[];
  /** Store-cupboard staples to check you have, not costed. */
  pantry: string[];
  /** Estimated total in £ for the lines above. */
  total: number;
  /** £ value of leftovers across all lines. */
  waste: number;
  estimatedLines: number;
}

interface Accumulator {
  key: string;
  name: string;
  entry?: CatalogEntry;
  /** Total amount needed, in the catalog entry's unit. */
  amount: number;
  usedIn: number;
  measures: string[];
  unparsed: string[];
}

function displayName(name: string): string {
  const trimmed = name.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * The menu optimiser prices thousands of candidate weeks, and they all use the
 * same small set of ingredient names and measures, so results are memoised.
 */
const localisedCache = new Map<string, string>();
function localise(text: string): string {
  let result = localisedCache.get(text);
  if (result === undefined) {
    result = localiseText(text);
    localisedCache.set(text, result);
  }
  return result;
}

/**
 * Builds a weekly shop from a set of recipes. Amounts are added up per
 * ingredient, rounded up to whole packs, and priced. Pantry staples are listed
 * separately and not costed.
 */
export function buildPackShoppingListFromRecipes(
  recipes: readonly Recipe[],
  scale = 1,
  overrides: PriceOverrides = {},
): PackShoppingList {
  const lines = new Map<string, Accumulator>();
  const pantry = new Map<string, string>();

  for (const recipe of recipes) {
    const factor = measureScale(scale, recipe.servings);
    for (const ingredient of recipe.ingredients) {
      const name = localise(ingredient.name.trim());
      const entry = findCatalogEntry(name);
      if (!entry && isPantryStaple(name)) {
        pantry.set(normalizeIngredientName(name), displayName(name));
        continue;
      }

      const key = entry ? entry.name : normalizeIngredientName(name);
      let line = lines.get(key);
      if (!line) {
        line = {
          key,
          name: displayName(entry ? entry.name : name),
          entry,
          amount: 0,
          usedIn: 0,
          measures: [],
          unparsed: [],
        };
        lines.set(key, line);
      }
      line.usedIn += 1;

      const shown = localise(formatMeasure(ingredient.measure.trim(), factor));
      if (shown && !line.measures.includes(shown)) line.measures.push(shown);

      if (!entry) continue; // Not priced, so there is no amount to add up.
      const quantity = parseMeasure(ingredient.measure);
      const converted =
        quantity === null
          ? null
          : amountInUnit({ amount: quantity.amount * factor, unit: quantity.unit }, entry);
      if (converted === null) {
        line.unparsed.push(ingredient.measure.trim() || "no amount");
      } else {
        line.amount += converted;
      }
    }
  }

  const shopLines = [...lines.values()]
    .map((line) => priceLine(line, overrides))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    lines: shopLines,
    pantry: [...pantry.values()].sort((a, b) => a.localeCompare(b)),
    total: shopLines.reduce((sum, line) => sum + line.cost, 0),
    waste: shopLines.reduce((sum, line) => sum + line.waste, 0),
    estimatedLines: shopLines.filter((line) => line.estimated).length,
  };
}

function priceLine(line: Accumulator, overrides: PriceOverrides): ShopLine {
  const { entry } = line;
  const measures = line.measures;

  if (!entry) {
    const price = overrides[line.key] ?? ESTIMATED_PACK_PRICE;
    return {
      key: line.key,
      name: line.name,
      packs: 1,
      packLabel: "1 pack (estimated)",
      packPrice: price,
      cost: price,
      estimated: true,
      usedIn: line.usedIn,
      waste: 0,
      measures,
      unparsed: line.unparsed,
    };
  }

  const price = overrides[line.key] ?? entry.packPrice;
  // Always buy at least one pack, even when the amounts were not convertible.
  const packs = line.amount > 0 ? Math.ceil(line.amount / entry.packSize - 1e-9) : 1;
  const bought = packs * entry.packSize;
  const cost = packs * price;
  const waste = line.amount > 0 ? (cost * Math.max(0, bought - line.amount)) / bought : 0;

  return {
    key: line.key,
    name: line.name,
    packs,
    packLabel: packs > 1 ? `${packs} × ${entry.packLabel}` : entry.packLabel,
    packPrice: price,
    cost,
    estimated: false,
    usedIn: line.usedIn,
    waste,
    measures,
    unparsed: line.unparsed,
  };
}

/** The shop for a planned week (main dinners plus sides). */
export function buildPackShoppingList(
  plan: WeekPlan,
  scale = 1,
  sidePlan: SidePlan = {},
  overrides: PriceOverrides = {},
): PackShoppingList {
  return buildPackShoppingListFromRecipes([...allRecipes(plan), ...allSides(sidePlan)], scale, overrides);
}

export interface Ingredient {
  name: string;
  measure: string;
}

export interface Recipe {
  id: string;
  name: string;
  category: string;
  thumbnail?: string;
  ingredients: Ingredient[];
  instructions?: string;
  /** Cuisine, e.g. "Japanese" (TheMealDB strArea). */
  area?: string;
  /** Free tags, e.g. ["Meat", "Casserole"]. */
  tags?: string[];
  youtube?: string;
  source?: string;
  /**
   * How many people the written amounts serve. TheMealDB recipes omit this
   * and are treated as about 5. A recipe-box card is usually 2.
   */
  servings?: number;
  /** Where the recipe came from, shown as a flag on its photo. */
  brand?: Brand;
  /** Site name for recipes from a site with no brand of its own, e.g. "BBC Good Food". */
  sourceName?: string;
  prepMinutes?: number;
  cookMinutes?: number;
  /** Total time to get dinner on the table. */
  totalMinutes?: number;
  description?: string;
  difficulty?: string;
  /** Per serving. */
  nutrition?: Nutrition;
  allergens?: string[];
  utensils?: string[];
  /** Epoch milliseconds of the last edit. Set when a recipe is edited after import. */
  editedAt?: number;
  /** Present on recipes imported from a web page. */
  import?: ImportInfo;
}

export type Brand = "hellofresh" | "gousto" | "tesco" | "morrisons" | "other";

/** Per serving. Everything is in grams except `kcal`. */
export interface Nutrition {
  kcal?: number;
  fat?: number;
  saturates?: number;
  carbs?: number;
  sugars?: number;
  fibre?: number;
  protein?: number;
  salt?: number;
}

export interface ImportInfo {
  /** The page the recipe was imported from. */
  url: string;
  /** Epoch milliseconds. */
  importedAt: number;
  /** The recipe as imported, so edits can be undone. */
  original: Omit<Recipe, "import" | "editedAt">;
}

export type MealSlot = "breakfast" | "lunch" | "dinner";

export const MEAL_SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner"];

export const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export type DayName = (typeof DAYS)[number];

/** The chosen recipe for each day and enabled slot, e.g. plan.Monday.dinner */
export type WeekPlan = Record<DayName, Partial<Record<MealSlot, Recipe>>>;

/** The side served with each day's dinner. A day may have no side. */
export type SidePlan = Partial<Record<DayName, Recipe>>;

export interface ShoppingItem {
  name: string;
  measures: string[];
}

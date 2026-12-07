import type { Ingredient, Nutrition } from "../../src/types";

/** What an extractor found on a page, before it becomes a Recipe. */
export interface Extracted {
  name: string;
  description?: string;
  imageUrl?: string;
  prepMinutes?: number;
  cookMinutes?: number;
  totalMinutes?: number;
  servings?: number;
  ingredients: Ingredient[];
  /** One entry per step. */
  instructions: string[];
  category?: string;
  cuisine?: string;
  tags: string[];
  nutrition?: Nutrition;
  allergens: string[];
  utensils: string[];
  difficulty?: string;
  /** The page's own preferred address, when it says so. */
  canonicalUrl?: string;
}

/** A link on a listing page that probably leads to one recipe. */
export interface Candidate {
  url: string;
  title?: string;
}

export type JsonObject = Record<string, unknown>;

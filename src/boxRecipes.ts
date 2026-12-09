import { parseIngredientLine } from "./ingredientParse";
import type { Recipe } from "./types";

const STORAGE_KEY = "meal-plan:box-recipes";

/**
 * HelloFresh recipe card 6ac64f7b2b31f6366f475aa9 (2026 week 50).
 * Amounts are the 2-person column. The 4-person column is double that,
 * except the rocket and the spice sachet, which the card does not scale evenly.
 */
export const PORK_CHEESEBURGER_RICE_BOWL: Recipe = {
  id: "hellofresh:6ac64f7b2b31f6366f475aa9",
  name: "Pork cheeseburger rice bowl",
  category: "Pork",
  area: "British",
  servings: 2,
  brand: "hellofresh",
  totalMinutes: 15,
  allergens: ["Milk", "Egg", "Mustard", "Gluten"],
  source: "https://www.hellofresh.co.uk/recipecards/card/6ac64f7b2b31f6366f475aa9-en-GB.pdf",
  ingredients: [
    { name: "basmati rice", measure: "150g" },
    { name: "pork mince", measure: "240g" },
    { name: "mature cheddar", measure: "30g" },
    { name: "burger sauce", measure: "45g" },
    { name: "carrot and cabbage mix", measure: "120g" },
    { name: "tomato puree", measure: "30g" },
    { name: "Central American style spice mix", measure: "1 sachet" },
    { name: "chicken stock paste", measure: "10g" },
    { name: "wild rocket", measure: "20g" },
    { name: "crispy onions", measure: "15g" },
    { name: "water", measure: "100ml" },
    { name: "tomato ketchup", measure: "2 tbsp" },
    { name: "salt", measure: "1/4 tsp" },
    { name: "pepper", measure: "to taste" },
  ],
  instructions: [
    "Boil a half-full kettle. Pour it into a saucepan with the salt and bring it to a high heat. Boil the rice for 10–12 minutes, then drain it, return it to the pan and cover.",
    "Meanwhile, heat a frying pan over a medium-high heat with no oil.",
    "Fry the pork mince for 5–6 minutes, breaking it up as it cooks, until there is no pink in the middle. Wash your hands and utensils after handling the raw mince.",
    "Grate the cheddar. Mix the burger sauce with the carrot and cabbage and season with salt and pepper.",
    "Drain the fat from the mince and season it. Stir in the tomato puree, spice mix, chicken stock paste and water. Fry for 2–3 minutes. Take the pan off the heat and stir in the ketchup. Loosen it with a splash of water if it is too thick, then taste and season.",
    "Stir the rocket through the carrot and cabbage. Share the rice between bowls, top with the mince and the slaw, and finish with the cheddar and crispy onions.",
  ].join("\n\n"),
};

/**
 * HelloFresh recipe card 6ac64f71e82409293648a2fe (2026 week 50).
 * Amounts are the 2-person column. Doubling matches the 4-person column
 * except the baby leaves, which the card lists as 50g rather than 40g.
 */
export const BEEF_CHEESEBURGER_WELLINGTON: Recipe = {
  id: "hellofresh:6ac64f71e82409293648a2fe",
  name: "Beef cheeseburger Wellington and chips",
  category: "Beef",
  area: "British",
  servings: 2,
  brand: "hellofresh",
  totalMinutes: 50,
  allergens: ["Sesame", "Milk", "Egg", "Mustard", "Gluten", "Sulphites"],
  source: "https://www.hellofresh.co.uk/recipecards/card/6ac64f71e82409293648a2fe-en-GB.pdf",
  ingredients: [
    { name: "puff pastry sheet", measure: "1" },
    { name: "beef mince", measure: "240g" },
    { name: "potatoes", measure: "450g" },
    { name: "savoury seasoning", measure: "1 sachet" },
    { name: "onion", measure: "1" },
    { name: "red leicester", measure: "30g" },
    { name: "sesame seeds", measure: "5g" },
    { name: "medium tomato", measure: "1" },
    { name: "baby leaf mix", measure: "20g" },
    { name: "balsamic glaze", measure: "12g" },
    { name: "burger sauce", measure: "30g" },
    { name: "sugar", measure: "1 tsp" },
    { name: "tomato ketchup", measure: "2 tbsp" },
    { name: "oil", measure: "" },
    { name: "salt", measure: "to taste" },
    { name: "pepper", measure: "to taste" },
  ],
  instructions: [
    "Heat the oven to 220°C (200°C fan, gas 7). Take the puff pastry out of the fridge so it can soften. Cut the potatoes lengthways into 1cm slices, then into 1cm chips. There is no need to peel them. Toss the chips with oil, salt and pepper on a baking tray in a single layer, using two trays if you need to.",
    "Halve, peel and thinly slice the onion, and grate the Red Leicester. Fry the onion in a drizzle of oil over a medium heat for 10–12 minutes, until golden. Stir in the ketchup and sugar and cook for 1–2 minutes more, until caramelised. Bake the chips on the top shelf for 25–30 minutes, turning them halfway.",
    "Mix the savoury seasoning and beef mince with pepper. Shape one burger per person, about 1cm thick, and press them wide because they shrink as they cook. Bake on the middle shelf for 12–15 minutes, until no longer pink in the middle. Wash your hands and equipment after handling the raw mince.",
    "Cut the pastry into two circles per person, one a little larger than the other. Set a cooked burger on each smaller circle, top with the onions and Red Leicester, dampen the pastry edge and cover with a larger circle. Fold and press the edges to seal, trim the excess, brush with a little milk or water and sprinkle with the sesame seeds. Bake on the middle shelf for 15–20 minutes, until the pastry is golden. Chop the tomato into 1cm chunks while it bakes.",
    "Serve the Wellingtons with the chips. Scatter the tomato over the baby leaves, drizzle with oil and the balsamic glaze, and spoon the burger sauce over the Wellingtons.",
  ].join("\n\n"),
};

/**
 * HelloFresh recipe card 6ac64f71656d0794cabdadad (2026 week 50), "Classic Christmas Sides".
 * Amounts are the 2-person column. The card's Honey Roasted Roots section is not included.
 */
export const CHRISTMAS_CAULIFLOWER_CHEESE_AND_ROAST_POTATOES: Recipe = {
  id: "hellofresh:6ac64f71656d0794cabdadad",
  name: "Cauliflower cheese and rosemary roast potatoes",
  category: "Side",
  area: "British",
  servings: 2,
  brand: "hellofresh",
  tags: ["Christmas"],
  allergens: ["Milk", "Gluten"],
  source: "https://www.hellofresh.co.uk/recipecards/card/6ac64f71656d0794cabdadad-en-GB.pdf",
  ingredients: [
    { name: "potatoes", measure: "700g" },
    { name: "plain flour", measure: "40g" },
    { name: "dried rosemary", measure: "1 sachet" },
    { name: "cauliflower", measure: "1" },
    { name: "mature cheddar", measure: "60g" },
    { name: "unsalted butter", measure: "20g" },
    { name: "vegetable stock paste", measure: "10g" },
    { name: "creme fraiche", measure: "150g" },
    { name: "oil", measure: "1 tbsp" },
    { name: "water", measure: "200ml" },
    { name: "salt", measure: "to taste" },
    { name: "pepper", measure: "to taste" },
  ],
  instructions: [
    "Christmas Eve, cauliflower cheese: heat the oven to 220°C (200°C fan, gas 7). Cut the cauliflower into small florets, drizzle with oil, season and roast on the middle shelf for 18–20 minutes, turning halfway. Grate the cheddar.",
    "Melt the butter in a large saucepan over a medium-high heat. Stir in 1 tbsp oil and 20g of the flour and cook for 1–2 minutes until it forms a paste. Add the 200ml water a little at a time, then the stock paste. Bring to the boil, then simmer, stirring, for 1–2 minutes until thick. Take off the heat and stir in the crème fraîche.",
    "Stir the roasted cauliflower and three-quarters of the cheese into the sauce until the cheese has melted. Add a splash of water if it is too thick, then taste and season. Spoon into an ovenproof dish, sprinkle over the rest of the cheese, cool, then cover and chill overnight.",
    "Christmas Eve, potatoes: peel and chop the potatoes into 4cm chunks. Cover them with cold water in a large saucepan, keeping them fully submerged, and leave overnight at room temperature.",
    "Christmas Day, cauliflower cheese: bake the dish on the middle shelf for 15–20 minutes, until golden and bubbling.",
    "Christmas Day, roast potatoes: heat the oven to 220°C (200°C fan, gas 7). Pour enough oil into a deep baking tray to cover the base and heat it in the oven. Bring the potatoes and their water to the boil with 1 tsp salt and cook for 7–8 minutes, until the edges are soft. Drain, sprinkle over 20g flour and shake to fluff them up. Tip into the hot oil, season with salt, sprinkle over the rosemary and roast on the top shelf for 45–50 minutes, turning halfway.",
  ].join("\n\n"),
};

/** The cards that ship with the app. The recipe server is seeded with them. */
export const BUILT_IN_RECIPES: readonly Recipe[] = [
  PORK_CHEESEBURGER_RICE_BOWL,
  BEEF_CHEESEBURGER_WELLINGTON,
  CHRISTMAS_CAULIFLOWER_CHEESE_AND_ROAST_POTATOES,
];
const BUILT_IN_IDS = new Set(BUILT_IN_RECIPES.map((recipe) => recipe.id));

export { parseIngredientLine };

function isRecipe(value: unknown): value is Recipe {
  if (typeof value !== "object" || value === null) return false;
  const recipe = value as Partial<Recipe>;
  return typeof recipe.id === "string" && typeof recipe.name === "string" && Array.isArray(recipe.ingredients);
}

export function loadBoxRecipes(): Recipe[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isRecipe).filter((recipe) => !BUILT_IN_IDS.has(recipe.id));
  } catch {
    return [];
  }
}

export function saveBoxRecipes(recipes: Recipe[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(recipes));
  } catch {
    // Storage unavailable or full: added cards just won't persist.
  }
}

/** Forgets the cards saved in this browser, once the recipe server has taken them over. */
export function clearBoxRecipes(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

/** The built-in card, then any cards saved in this browser. */
export function listBoxRecipes(saved: readonly Recipe[] = loadBoxRecipes()): Recipe[] {
  return [...BUILT_IN_RECIPES, ...saved];
}

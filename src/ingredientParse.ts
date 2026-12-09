import type { Ingredient } from "./types";

const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d*[½¼¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?)`;
/** A quantity or a range such as "2-3". */
const AMOUNT = String.raw`(${NUM}(?:\s*(?:-|–|to)\s*${NUM})?)`;

/** Written units, mapped to the form used in the measure. An empty string means a plain count. */
const UNITS: Record<string, string> = {
  g: "g",
  gr: "g",
  gram: "g",
  grams: "g",
  kg: "kg",
  kilo: "kg",
  kilos: "kg",
  kilogram: "kg",
  kilograms: "kg",
  mg: "mg",
  ml: "ml",
  milliliter: "ml",
  milliliters: "ml",
  millilitre: "ml",
  millilitres: "ml",
  cl: "cl",
  dl: "dl",
  l: "l",
  litre: "l",
  litres: "l",
  liter: "l",
  liters: "l",
  tbsp: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  tsp: "tsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  oz: "oz",
  lb: "lb",
  lbs: "lb",
  cup: "cup",
  cups: "cups",
  sachet: "sachet",
  sachets: "sachets",
  tin: "tin",
  tins: "tins",
  can: "can",
  cans: "cans",
  clove: "clove",
  cloves: "cloves",
  slice: "slice",
  slices: "slices",
  pinch: "pinch",
  pinches: "pinches",
  handful: "handful",
  bunch: "bunch",
  bunches: "bunches",
  pack: "pack",
  packs: "packs",
  packet: "packet",
  packets: "packets",
  stick: "stick",
  sticks: "sticks",
  sprig: "sprig",
  sprigs: "sprigs",
  leaf: "leaf",
  leaves: "leaves",
  head: "head",
  heads: "heads",
  stalk: "stalk",
  stalks: "stalks",
  piece: "piece",
  pieces: "pieces",
  rasher: "rasher",
  rashers: "rashers",
  fillet: "fillet",
  fillets: "fillets",
  jar: "jar",
  jars: "jars",
  bag: "bag",
  bags: "bags",
  pot: "pot",
  pots: "pots",
  block: "block",
  unit: "",
  units: "",
  whole: "",
};

/** "a pinch of salt" and "to taste pepper" carry no number, so the phrase becomes the measure. */
const PHRASE = /^(to taste|(?:a\s+)?(?:pinch|splash|drizzle|handful|dash|knob)(?:\s+of)?|a little|a few)\s+(.+)$/i;

/** "150g basmati rice" or "2 tbsp tomato ketchup" becomes a name and a measure. */
export function parseIngredientLine(line: string): Ingredient | null {
  // "sachet(s)" and "unit(s)" are written for both the singular and the plural.
  const trimmed = line.replace(/\(s\)/gi, "").replace(/\s+/g, " ").trim();
  if (!trimmed) return null;

  const match = trimmed.match(new RegExp(String.raw`^${AMOUNT}\s*([A-Za-z]+)?\s+(.+)$`));
  if (!match) {
    const phrase = trimmed.match(PHRASE);
    if (phrase) {
      const measure = phrase[1].replace(/^a\s+/i, "").replace(/\s+of$/i, "").toLowerCase();
      return { name: phrase[2].trim(), measure };
    }
    return { name: trimmed, measure: "" };
  }

  const [, amount, word, rest] = match;
  const lower = word?.toLowerCase();
  const known = lower !== undefined && Object.prototype.hasOwnProperty.call(UNITS, lower);
  const multiplier = lower === "x";
  const unit = known ? UNITS[lower] : "";
  const remainder = known || multiplier ? rest : `${word ?? ""} ${rest}`;
  const name = remainder.replace(/^of\s+/i, "").trim();
  if (!name) return { name: trimmed, measure: "" };

  const measure = unit ? `${amount}${unit.length <= 2 ? "" : " "}${unit}` : amount;
  return { name, measure: measure.replace(/\s+/g, " ").trim() };
}

/** The text form of an ingredient, which `parseIngredientLine` reads back to the same value. */
export function formatIngredientLine(ingredient: Ingredient): string {
  return ingredient.measure ? `${ingredient.measure} ${ingredient.name}` : ingredient.name;
}

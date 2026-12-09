import { parseNumber } from "./scale";

/** The units we add up in: grams, millilitres, or single items. */
export type QuantityUnit = "g" | "ml" | "each";

export interface Quantity {
  amount: number;
  unit: QuantityUnit;
}

const OZ_TO_G = 28.3495;
const LB_TO_G = 453.592;
const FL_OZ_TO_ML = 29.5735;
/** Matches scale.ts, so a cup means the same thing in the recipe and the shop. */
const CUP_TO_ML = 240;

const AMOUNT = String.raw`(\d+\s+\d+\/\d+|\d+\/\d+|\d*[½¼¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?)`;
/** A leading amount, optionally a range ("1-2"), then the rest of the text. */
const LEADING = new RegExp(String.raw`^\s*${AMOUNT}(?:\s*(?:-|–|to)\s*${AMOUNT})?([\s\S]*)$`);

type UnitKind = QuantityUnit | "container";

interface UnitWord {
  pattern: RegExp;
  kind: UnitKind;
  /** Multiplier to get to grams, millilitres or 1 for counts. */
  factor: number;
}

/** Units that appear straight after the amount, e.g. "200g", "2 tbsp", "1 can". */
const UNIT_WORDS: UnitWord[] = [
  { pattern: /^(?:kgs?|kilograms?)(?![a-z])/, kind: "g", factor: 1000 },
  { pattern: /^(?:g|grams?)(?![a-z])/, kind: "g", factor: 1 },
  { pattern: /^(?:lbs?|pounds?)(?![a-z])/, kind: "g", factor: LB_TO_G },
  { pattern: /^(?:oz|ounces?)(?![a-z])/, kind: "g", factor: OZ_TO_G },
  { pattern: /^fl\.?\s*oz(?![a-z])/, kind: "ml", factor: FL_OZ_TO_ML },
  { pattern: /^(?:litres?|liters?|ltrs?|l)(?![a-z])/, kind: "ml", factor: 1000 },
  { pattern: /^(?:millilitres?|milliliters?|mls?|ml)(?![a-z])/, kind: "ml", factor: 1 },
  { pattern: /^cups?(?![a-z])/, kind: "ml", factor: CUP_TO_ML },
  { pattern: /^(?:tablespoons?|tbsps?|tbs|tbls?|tblsps?|tbl)(?![a-z])/, kind: "ml", factor: 15 },
  { pattern: /^(?:teaspoons?|tsps?)(?![a-z])/, kind: "ml", factor: 5 },
  {
    pattern: /^(?:cans?|tins?|packs?|packets?|bags?|jars?|bottles?|cartons?|tubs?|sachets?|pots?)(?![a-z])/,
    kind: "container",
    factor: 1,
  },
  {
    pattern:
      /^(?:cloves?|slices?|sprigs?|bunch(?:es)?|leaves|leaf|stalks?|sticks?|heads?|bulbs?|pieces?|fillets?|breasts?|thighs?|rashers?|knobs?|large|medium|small|eggs?|cobs?|whole|sheets?|florets?|wraps?|pittas?|rolls?|steaks?|sausages?)(?![a-z])/,
    kind: "each",
    factor: 1,
  },
];

/** A weight or volume written in brackets, e.g. the "(400g)" in "1 can (400g)". */
const EMBEDDED_SIZE = /\(\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l)(?![a-z])/;

/** Preparation words after an amount, e.g. "1 chopped" or "2 finely chopped onions": one item, prepared. */
const PREPARATION = /^(?:(?:finely|roughly|thinly|coarsely|freshly)\s+)?(?:chopped|sliced|beaten|diced|minced|grated|crushed|peeled|halved|quartered|drained|cooked|rinsed|torn|shredded|boneless|skinless|pitted|deseeded|trimmed)(?![a-z])/;

/** Count words that are often written without a number: "Bunch" means one bunch. */
const BARE_COUNT = /^(bunch|bunches|clove|cloves|sprig|sprigs|slice|slices|stick|sticks|can|tin|pack|bulb|head|knob|rasher|rashers)(?![a-z])/i;

function matchUnit(text: string): UnitWord | undefined {
  return UNIT_WORDS.find((word) => word.pattern.test(text));
}

function embeddedSize(text: string): Quantity | undefined {
  const match = text.match(EMBEDDED_SIZE);
  if (!match) return undefined;
  const value = Number(match[1]);
  const unit = match[2];
  if (unit === "kg") return { amount: value * 1000, unit: "g" };
  if (unit === "l") return { amount: value * 1000, unit: "ml" };
  return { amount: value, unit: unit === "g" ? "g" : "ml" };
}

/**
 * Reads a free-text recipe measure as an amount we can add up. Returns null
 * for measures with no usable amount ("to taste", "pinch", "for frying").
 *
 *   "200g"          -> 200 g
 *   "1 1/2 cups"    -> 360 ml
 *   "2 tbsp"        -> 30 ml
 *   "1-2 cloves"    -> 2 each (the larger figure, so the shop never runs short)
 *   "2 cans (400g)" -> 800 g
 *   "1 large"       -> 1 each
 *   "175g/6oz"      -> 175 g
 *   "2 x 400g tins" -> 800 g
 */
export function parseMeasure(measure: string): Quantity | null {
  // "A bunch" and "Bunch" both mean one; "one clove" means one clove.
  const trimmed = measure.trim().toLowerCase();
  const normalised = /^(a|an|one)\s+/.test(trimmed)
    ? trimmed.replace(/^(a|an|one)\s+/, "1 ")
    : BARE_COUNT.test(trimmed)
      ? `1 ${trimmed}`
      : trimmed;
  const match = normalised.match(LEADING);
  if (!match) return null;
  const [, firstText, secondText, restText] = match;

  const first = parseNumber(firstText);
  if (!Number.isFinite(first)) return null;
  const second = secondText ? parseNumber(secondText) : Number.NaN;
  const count = Number.isFinite(second) && second > first ? second : first;

  // "2 x 400g tins": the number after the "x" is the size of one item.
  const multiplied = restText.match(/^\s*[x×]\s*([\s\S]+)$/);
  if (multiplied) {
    const inner = parseMeasure(multiplied[1]);
    return inner ? { amount: count * inner.amount, unit: inner.unit } : null;
  }

  const text = restText.trim();
  const unit = matchUnit(text);
  if (unit && (unit.kind === "g" || unit.kind === "ml")) {
    return { amount: count * unit.factor, unit: unit.kind };
  }
  const size = embeddedSize(text);
  if (size) return { amount: count * size.amount, unit: size.unit };
  if (unit || text === "" || PREPARATION.test(text)) return { amount: count, unit: "each" };
  return null;
}

/**
 * Converts a quantity into the unit an ingredient is bought in. Grams and
 * millilitres are treated as equal (close enough for shopping, since most
 * ingredients are about 1g per ml). Counts need the item weight (`eachWeight`).
 * Returns null when the conversion is not known.
 */
export function amountInUnit(
  quantity: Quantity,
  target: { unit: QuantityUnit; eachWeight?: number },
): number | null {
  const { amount, unit } = quantity;
  if (unit === target.unit) return amount;
  const isMass = (u: QuantityUnit) => u === "g" || u === "ml";
  if (isMass(unit) && isMass(target.unit)) return amount;
  if (target.eachWeight === undefined) return null;
  if (unit === "each") return amount * target.eachWeight;
  if (target.unit === "each") return amount / target.eachWeight;
  return null;
}

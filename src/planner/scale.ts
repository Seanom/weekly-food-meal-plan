/**
 * Scales free-text ingredient measures such as "1 1/4 cup", "200g",
 * "175g/6oz" or "1-2 cloves". Only the leading quantity (and a paired
 * "/" quantity such as the "6" in "175g/6oz") is scaled; text without a
 * leading number ("Pinch", "to taste") is returned unchanged.
 */

const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 1 / 2,
  "¼": 1 / 4,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
};

// Order matters: mixed number, fraction, unicode fraction, then plain number.
const NUMBER = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d*[½¼¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?)`;

const LEADING = new RegExp(
  String.raw`^(\s*)(${NUMBER})(?:(\s*(?:-|–|to)\s*)(${NUMBER}))?([\s\S]*)$`,
);
const PAIRED = new RegExp(String.raw`^(\s*[A-Za-z]{0,8}\s*\/\s*)(${NUMBER})([\s\S]*)$`);

/** Reads "2", "1.5", "1/2", "1 1/2" or "½" as a number. */
export function parseNumber(token: string): number {
  const t = token.trim();
  const unicode = t.match(/^(\d*)([½¼¾⅓⅔⅛⅜⅝⅞])$/);
  if (unicode) {
    return (unicode[1] ? Number(unicode[1]) : 0) + UNICODE_FRACTIONS[unicode[2]];
  }
  const mixed = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = t.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  return Number(t);
}

const FRACTION_STEPS: [number, string][] = [
  [0, ""],
  [1 / 8, "1/8"],
  [1 / 4, "1/4"],
  [1 / 3, "1/3"],
  [3 / 8, "3/8"],
  [1 / 2, "1/2"],
  [5 / 8, "5/8"],
  [2 / 3, "2/3"],
  [3 / 4, "3/4"],
  [7 / 8, "7/8"],
  [1, ""],
];

/** Formats a quantity the way a cook would write it: "1 1/2", "2/3", "250". */
export function formatQuantity(value: number): string {
  if (value >= 10) return String(Math.round(value * 10) / 10);
  const whole = Math.floor(value);
  const remainder = value - whole;
  let best = FRACTION_STEPS[0];
  for (const step of FRACTION_STEPS) {
    if (Math.abs(remainder - step[0]) < Math.abs(remainder - best[0])) best = step;
  }
  if (Math.abs(remainder - best[0]) > 0.03) {
    return String(Math.round(value * 100) / 100);
  }
  const [stepValue, text] = best;
  if (stepValue === 1) return String(whole + 1);
  if (text === "") return whole === 0 ? String(Math.round(value * 100) / 100) : String(whole);
  return whole === 0 ? text : `${whole} ${text}`;
}

function scaleToken(token: string, factor: number): string | null {
  const value = parseNumber(token) * factor;
  return Number.isFinite(value) ? formatQuantity(value) : null;
}

/** Countable units whose singular and plural forms differ. */
const UNIT_FORMS: [singular: string, plural: string][] = [
  ["cup", "cups"],
  ["clove", "cloves"],
  ["can", "cans"],
  ["slice", "slices"],
  ["stick", "sticks"],
  ["sprig", "sprigs"],
  ["bunch", "bunches"],
  ["pack", "packs"],
];

/** Picks "cup" or "cups" to match the amount: "1 cup", "2 cups", "1 1/2 cups". */
function pluralizeUnit(rest: string, value: number): string {
  return rest.replace(/^(\s*)([A-Za-z]+)(?![a-z])/i, (whole, space: string, word: string) => {
    const lower = word.toLowerCase();
    const form = UNIT_FORMS.find(([singular, plural]) => lower === singular || lower === plural);
    if (!form) return whole;
    return `${space}${value === 1 ? form[0] : form[1]}`;
  });
}

export function scaleMeasure(measure: string, factor: number): string {
  if (factor === 1) return measure;
  const match = measure.match(LEADING);
  if (!match) return measure;
  const [, lead, first, rangeSep, second, unitText] = match;

  const scaledFirst = scaleToken(first, factor);
  const scaledSecond = second ? scaleToken(second, factor) : "";
  if (scaledFirst === null || scaledSecond === null) return measure;
  const rest = pluralizeUnit(unitText, parseNumber(first) * factor);

  let result = `${lead}${scaledFirst}`;
  if (second) result += `${rangeSep}${scaledSecond}`;

  // "175g/6oz": keep the paired imperial/metric quantity in step.
  const paired = rest.match(PAIRED);
  if (paired) {
    const scaledPaired = scaleToken(paired[2], factor);
    if (scaledPaired !== null) return `${result}${paired[1]}${scaledPaired}${paired[3]}`;
  }
  return `${result}${rest}`;
}

/* ---------- Metric conversion ---------- */

const OZ_TO_G = 28.3495;
const LB_TO_G = 453.592;
const FL_OZ_TO_ML = 29.5735;
/** US customary cup. Approximate for dry ingredients, which weigh differently by volume. */
const CUP_TO_ML = 240;

/** Rounds to a cook-friendly figure: nearest 10 above 100, nearest 5 above 20. */
function roundAmount(value: number): number {
  if (value >= 100) return Math.round(value / 10) * 10;
  if (value >= 20) return Math.round(value / 5) * 5;
  return Math.round(value);
}

const WEIGHT_OR_VOLUME = new RegExp(
  String.raw`(${NUMBER})\s*(fl\.?\s*oz\.?|oz\.?|lbs?\.?|pounds?)(?![a-z])`,
  "gi",
);
/** "175g/6oz": once grams are given, drop the imperial half of the pair. */
const IMPERIAL_PAIR = new RegExp(
  String.raw`\s*\/\s*${NUMBER}\s*(?:oz|lbs?|pounds?)\.?(?![a-z])`,
  "gi",
);
const HAS_GRAMS = /\d\s*g\b/i;
const HAS_ML = /\d\s*ml\b/i;
const CUPS = new RegExp(String.raw`(${NUMBER})\s*(cups?)(?![a-z])`, "gi");
const FAHRENHEIT = /(\d+(?:\.\d+)?)\s*(?:°|degrees?)\s*F(?![a-z])/gi;

/** Converts ounces and pounds to grams, and fluid ounces to ml. */
function convertWeight(_match: string, num: string, unit: string): string {
  const value = parseNumber(num);
  const key = unit.toLowerCase().replace(/[.\s]/g, "");
  if (key === "floz") return `${roundAmount(value * FL_OZ_TO_ML)}ml`;
  const grams = key === "oz" ? OZ_TO_G : LB_TO_G;
  return `${roundAmount(value * grams)}g`;
}

/** Converts Fahrenheit temperatures in text to Celsius, e.g. "350° F" -> "175°C". */
export function toMetricText(text: string): string {
  return text.replace(FAHRENHEIT, (_match, f: string) => {
    const celsius = ((Number(f) - 32) * 5) / 9;
    return `${Math.round(celsius / 5) * 5}°C`;
  });
}

/**
 * Converts a measure to metric: weights to grams, fluid ounces to ml, and
 * cups to ml in brackets, keeping the cup amount ("1 cup (240ml)").
 * Teaspoons and tablespoons are left alone. Already-metric text is unchanged.
 */
export function toMetricMeasure(measure: string): string {
  let text = toMetricText(measure);
  if (HAS_GRAMS.test(text)) text = text.replace(IMPERIAL_PAIR, "");
  text = text.replace(WEIGHT_OR_VOLUME, convertWeight);
  if (!HAS_ML.test(text)) {
    text = text.replace(CUPS, (match, num: string) => {
      return `${match} (${roundAmount(parseNumber(num) * CUP_TO_ML)}ml)`;
    });
  }
  return text;
}

/** TheMealDB recipes do not say how many they serve, so the people control is relative to this. */
export const ASSUMED_SERVINGS = 5;

/**
 * Turns the app-wide people scale (people ÷ 5) into the factor for one recipe.
 * A HelloFresh card written for 2, with People set to 2, stays at 1.
 * The same card with People set to 5 is multiplied by 2.5.
 */
export function measureScale(peopleScale: number, servings?: number): number {
  if (!servings || servings <= 0 || servings === ASSUMED_SERVINGS) return peopleScale;
  return (peopleScale * ASSUMED_SERVINGS) / servings;
}

/** What a recipe shows for one ingredient: scaled for the number of people, then metric. */
export function formatMeasure(measure: string, factor: number): string {
  return toMetricMeasure(scaleMeasure(measure, factor));
}


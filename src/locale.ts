/**
 * Locale-specific wording. TheMealDB uses American ingredient names
 * ("cilantro", "eggplant", "ground beef"), so for a UK locale we show the
 * British names instead. Applied to ingredient names, measures and
 * instructions; recipe titles are left as the source gives them.
 */

export type Locale = "en-GB" | "en-US";

export const DEFAULT_LOCALE: Locale = "en-GB";

/** Replacement pairs, most specific first. $1 refers to a captured group. */
const UK_TERMS: [RegExp, string][] = [
  [/\bground (beef|pork|lamb|turkey|chicken|veal)\b/gi, "$1 mince"],
  [/\bground meat\b/gi, "mince"],
  [/\bbell peppers\b/gi, "peppers"],
  [/\bbell pepper\b/gi, "pepper"],
  [/\bgreen onions\b/gi, "spring onions"],
  [/\bgreen onion\b/gi, "spring onion"],
  [/\bscallions\b/gi, "spring onions"],
  [/\bscallion\b/gi, "spring onion"],
  [/\bcilantro\b/gi, "coriander"],
  [/\beggplants\b/gi, "aubergines"],
  [/\beggplant\b/gi, "aubergine"],
  [/\bzucchinis\b/gi, "courgettes"],
  [/\bzucchini\b/gi, "courgette"],
  [/\barugula\b/gi, "rocket"],
  [/\bshrimps\b/gi, "prawns"],
  [/\bshrimp\b/gi, "prawn"],
  [/\bpowdered sugar\b/gi, "icing sugar"],
  [/\bconfectioners'? sugar\b/gi, "icing sugar"],
  [/\ball[- ]purpose flour\b/gi, "plain flour"],
  [/\bself-rising flour\b/gi, "self-raising flour"],
  [/\bbaking soda\b/gi, "bicarbonate of soda"],
  [/\bcornstarch\b/gi, "cornflour"],
  [/\bheavy (?:whipping )?cream\b/gi, "double cream"],
  [/\blight cream\b/gi, "single cream"],
  [/\bhalf-and-half\b/gi, "single cream"],
  [/\bmolasses\b/gi, "black treacle"],
  [/\brutabagas\b/gi, "swedes"],
  [/\brutabaga\b/gi, "swede"],
  [/\bcookies\b/gi, "biscuits"],
  [/\bcookie\b/gi, "biscuit"],
  [/\bpotato chips\b/gi, "crisps"],
  [/\bfrench fries\b/gi, "chips"],
  [/\bgarbanzo beans\b/gi, "chickpeas"],
  [/\bgarbanzo bean\b/gi, "chickpea"],
  [/\bcorn kernels\b/gi, "sweetcorn"],
  [/\bpitas\b/gi, "pittas"],
  [/\bpita\b/gi, "pitta"],
  [/\bjello\b/gi, "jelly"],
  [/\bcanned\b/gi, "tinned"],
  [/\bcans\b/gi, "tins"],
  [/\bcan\b/gi, "tin"],
];

/** Keeps the capital letter of the original word: "Cilantro" -> "Coriander". */
function matchCase(original: string, replacement: string): string {
  return /^[A-Z]/.test(original)
    ? replacement.charAt(0).toUpperCase() + replacement.slice(1)
    : replacement;
}

/** Rewrites American wording into the given locale. en-US returns the text unchanged. */
export function localiseText(text: string, locale: Locale = DEFAULT_LOCALE): string {
  if (locale !== "en-GB") return text;
  let result = text;
  for (const [pattern, replacement] of UK_TERMS) {
    result = result.replace(pattern, (...args: unknown[]) => {
      const match = args[0] as string;
      const groups = args.slice(1, -2) as string[];
      const filled = replacement.replace(/\$(\d)/g, (_, i: string) => groups[Number(i) - 1] ?? "");
      return matchCase(match, filled);
    });
  }
  return result;
}

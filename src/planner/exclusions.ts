import type { Recipe } from "../types";

const FISH = [
  "fish", "salmon", "cod", "tuna", "haddock", "hake", "trout", "mackerel",
  "sardine", "pilchard", "anchovy", "anchovies", "herring", "kipper", "bass",
  "sea bass", "halibut", "tilapia", "snapper", "swordfish", "barramundi",
  "monkfish", "plaice", "sole", "skate", "whitebait", "bream", "catfish",
  "kedgeree", "saltfish", "pollock", "coley", "eel",
];

const SHELLFISH = [
  "shellfish", "prawn", "shrimp", "crab", "lobster", "clam", "mussel",
  "oyster", "scallop", "squid", "calamari", "octopus", "conch", "crayfish",
  "langoustine", "cockle", "whelk",
];

/**
 * Common ingredient groups. A tag such as "fish" should also hide recipes that
 * only say "salmon". Any tag without an entry here is matched as plain text
 * (e.g. "mushroom" or "onion").
 */
const GROUPS: Record<string, string[]> = {
  fish: FISH,
  shellfish: SHELLFISH,
  seafood: [...FISH, ...SHELLFISH, "seafood"],
  pasta: [
    "pasta", "spaghetti", "linguine", "fettuccine", "fettucine", "penne",
    "macaroni", "mac and cheese", "lasagna", "lasagne", "tagliatelle",
    "rigatoni", "fusilli", "farfalle", "orzo", "ravioli", "tortellini",
    "cannelloni", "pappardelle",
  ],
  broccoli: ["broccoli", "broccolini", "tenderstem"],
  nuts: [
    "nut", "peanut", "almond", "cashew", "walnut", "pecan", "pistachio",
    "hazelnut", "pine nut", "macadamia",
  ],
};

/** UK and US names for the same ingredient, so excluding one also excludes the other. */
const ALIAS_SETS: string[][] = [
  ["coriander", "cilantro"],
  ["aubergine", "eggplant"],
  ["courgette", "zucchini"],
  ["rocket", "arugula"],
  ["spring onion", "scallion", "green onion"],
  ["prawn", "shrimp"],
  ["biscuit", "cookie"],
  ["crisps", "potato chips"],
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word match that also accepts a simple plural ("egg" -> "eggs", not "eggplant"). */
function termToRegExp(term: string): RegExp {
  return new RegExp(String.raw`\b${escapeRegExp(term)}(?:e?s)?\b`, "i");
}

export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, " ");
}

/** "mushrooms" -> "mushroom", "tomatoes" -> "tomato", "berries" -> "berry". */
function singular(word: string): string {
  if (/(ss|us)$/.test(word)) return word;
  if (/ies$/.test(word)) return word.replace(/ies$/, "y");
  if (/(oes|ches|shes|xes)$/.test(word)) return word.replace(/es$/, "");
  return word.replace(/s$/, "");
}

function expandTag(tag: string): string[] {
  const key = normalizeTag(tag);
  if (!key) return [];
  const alias = ALIAS_SETS.find((set) => set.includes(key) || set.includes(singular(key)));
  if (alias) return alias;
  return GROUPS[key] ?? GROUPS[singular(key)] ?? [singular(key)];
}

/**
 * Returns a predicate that is true when a recipe mentions any excluded
 * ingredient in its name, category or ingredient list.
 */
export function buildExclusionMatcher(tags: readonly string[]): (recipe: Recipe) => boolean {
  const patterns = [...new Set(tags.flatMap(expandTag))].map(termToRegExp);
  if (patterns.length === 0) return () => false;
  return (recipe) => {
    const texts = [recipe.name, recipe.category, ...recipe.ingredients.map((i) => i.name)];
    return texts.some((text) => patterns.some((pattern) => pattern.test(text)));
  };
}

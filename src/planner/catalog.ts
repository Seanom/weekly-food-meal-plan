/**
 * What the shop is bought in, for ingredients we know about.
 *
 * Prices are rough UK shelf prices in £ for one pack and are only estimates.
 * They can be overridden per ingredient in the app. TheMealDB has no prices,
 * and supermarket prices are not available from a public API.
 */

export type CatalogUnit = "g" | "ml" | "each";

export interface CatalogEntry {
  /** Canonical name, lower case. Shopping lines are grouped under this name. */
  name: string;
  /** Other names for the same thing, e.g. "spaghetti" for "pasta". */
  aliases: string[];
  /** The unit we add up in: grams, millilitres, or single items. */
  unit: CatalogUnit;
  /** How much one pack holds, in `unit`. */
  packSize: number;
  /** Shown to the user, e.g. "500g pack". */
  packLabel: string;
  /** Approximate price of one pack in £. */
  packPrice: number;
  /** Typical grams (or ml) in one whole item, e.g. one carrot. Lets "1 carrot" become grams. */
  eachWeight?: number;
}

function item(
  name: string,
  unit: CatalogUnit,
  packSize: number,
  packLabel: string,
  packPrice: number,
  options: { eachWeight?: number; aliases?: string[] } = {},
): CatalogEntry {
  return { name, unit, packSize, packLabel, packPrice, aliases: [], ...options };
}

export const CATALOG: CatalogEntry[] = [
  // Vegetables and fruit
  item("carrot", "g", 1000, "1kg bag", 0.85, { eachWeight: 80 }),
  item("onion", "g", 1500, "1.5kg bag", 1.4, { eachWeight: 150, aliases: ["red onion", "white onion"] }),
  item("garlic", "g", 60, "1 bulb", 0.45, { eachWeight: 5, aliases: ["garlic clove"] }),
  item("potato", "g", 2500, "2.5kg bag", 2.5, { eachWeight: 200, aliases: ["new potato", "baby potato"] }),
  item("sweet potato", "g", 1000, "1kg pack", 2.0, { eachWeight: 250 }),
  item("tomato", "g", 500, "500g pack", 1.3, { eachWeight: 120, aliases: ["vine tomato", "plum tomatoes", "plum tomato", "roma tomatoes"] }),
  item("cherry tomato", "g", 250, "250g punnet", 1.2, { eachWeight: 15 }),
  item("red pepper", "g", 450, "3 pack", 1.5, {
    eachWeight: 150,
    aliases: ["red peppers", "peppers", "bell pepper", "bell peppers", "yellow pepper", "green pepper"],
  }),
  item("courgette", "g", 500, "500g pack", 1.2, { eachWeight: 200, aliases: ["zucchini"] }),
  item("aubergine", "g", 300, "1 aubergine", 0.9, { eachWeight: 300, aliases: ["eggplant"] }),
  item("broccoli", "g", 350, "350g head", 1.1, { eachWeight: 350, aliases: ["broccoli florets", "tenderstem"] }),
  item("spinach", "g", 200, "200g bag", 1.2, { aliases: ["baby spinach"] }),
  item("mushroom", "g", 250, "250g pack", 1.0, { eachWeight: 20, aliases: ["chestnut mushroom", "button mushroom"] }),
  item("cucumber", "g", 350, "1 cucumber", 0.8, { eachWeight: 350 }),
  item("lettuce", "g", 350, "1 lettuce", 0.9, { eachWeight: 350, aliases: ["little gem", "romaine lettuce"] }),
  item("lemon", "g", 300, "3 lemons", 0.75, { eachWeight: 100, aliases: ["lemon juice"] }),
  item("lime", "g", 210, "3 limes", 0.75, { eachWeight: 70 }),
  item("ginger", "g", 100, "100g root", 0.8, { eachWeight: 20, aliases: ["fresh ginger", "root ginger"] }),
  item("red chilli", "g", 50, "chilli pack", 0.6, { eachWeight: 15, aliases: ["chilli", "chili", "green chilli", "red chili", "jalapeno", "jalapeños", "scotch bonnet", "scotch bonnet chilli"] }),
  item("spring onion", "g", 100, "bunch", 0.6, { eachWeight: 15 }),
  item("celery", "g", 400, "400g pack", 0.9, { eachWeight: 40, aliases: ["celery stick"] }),
  item("leek", "g", 500, "500g pack", 0.9, { eachWeight: 200 }),
  item("cabbage", "g", 800, "1 cabbage", 1.0, { eachWeight: 800, aliases: ["white cabbage", "red cabbage"] }),
  item("cauliflower", "g", 600, "1 cauliflower", 1.5, { eachWeight: 600 }),
  item("green bean", "g", 400, "400g pack", 1.0, { aliases: ["green beans", "runner beans"] }),
  item("peas", "g", 450, "450g bag", 1.1, { aliases: ["frozen peas", "garden peas"] }),
  item("sweetcorn", "g", 340, "340g tin", 0.75, { eachWeight: 340, aliases: ["corn", "corn kernels", "tinned sweetcorn"] }),
  item("avocado", "g", 340, "2 avocado pack", 1.5, { eachWeight: 170 }),
  item("apple", "g", 850, "5 apple pack", 1.8, { eachWeight: 170 }),
  item("parsley", "g", 30, "bunch", 0.9, { eachWeight: 30, aliases: ["flat leaf parsley", "fresh parsley"] }),
  item("coriander", "g", 30, "pack", 0.9, { eachWeight: 15, aliases: ["cilantro", "fresh coriander", "coriander leaves"] }),
  item("basil", "g", 30, "pack", 1.0, { eachWeight: 5, aliases: ["fresh basil", "basil leaves"] }),
  item("rocket", "g", 60, "60g bag", 1.0, { aliases: ["wild rocket", "rocket leaves"] }),
  item("thyme", "g", 30, "pack", 0.9, { eachWeight: 2, aliases: ["fresh thyme"] }),
  item("rosemary", "g", 30, "pack", 0.9, { eachWeight: 2, aliases: ["fresh rosemary"] }),

  // Meat, fish and protein
  item("chicken breast", "g", 500, "500g pack", 3.9, { eachWeight: 170, aliases: ["chicken breasts", "chicken fillet", "chicken fillets"] }),
  item("chicken thigh", "g", 800, "8 thigh pack", 3.5, { eachWeight: 100, aliases: ["chicken thighs"] }),
  item("beef mince", "g", 500, "500g pack", 3.5, { aliases: ["minced beef", "mince"] }),
  item("lean minced steak", "g", 500, "500g Tesco Lean Beef Steak Mince 5% Fat", 5.2, {
    aliases: ["lean mince", "minced steak", "lean beef mince", "lean steak mince", "lean minced beef"],
  }),
  item("steak", "g", 450, "2 steak pack", 6.0, { eachWeight: 225, aliases: ["beef steak", "sirloin", "rump steak", "sirloin steak"] }),
  item("stewing beef", "g", 500, "500g pack", 4.5, { aliases: ["beef chunks", "diced beef", "braising steak"] }),
  item("pork", "g", 500, "500g pork", 3.25, {
    aliases: ["pork shoulder", "pork loin", "pork mince", "british pork mince"],
  }),
  item("sausage", "g", 400, "6 sausage pack", 2.5, { eachWeight: 65, aliases: ["sausages", "pork sausage", "pork sausages"] }),
  item("bacon", "g", 250, "250g pack", 2.0, { eachWeight: 25, aliases: ["bacon rasher", "bacon rashers", "streaky bacon", "smoked bacon"] }),
  item("salmon", "g", 240, "2 fillet pack", 4.0, { eachWeight: 120, aliases: ["salmon fillet", "salmon fillets"] }),
  item("cod", "g", 280, "2 fillet pack", 3.5, { eachWeight: 140, aliases: ["cod fillet", "white fish", "white fish fillet"] }),
  item("barramundi", "g", 240, "2 fillet pack", 4.0, { eachWeight: 120, aliases: ["barramundi fillet", "barramundi fillets"] }),
  item("prawn", "g", 200, "200g raw prawns", 3.0, { eachWeight: 10, aliases: ["prawns", "king prawns", "raw prawns", "tiger prawns", "raw tiger prawns", "large prawns"] }),
  item("tuna", "g", 145, "145g tin", 1.0, { eachWeight: 145, aliases: ["tinned tuna", "canned tuna"] }),
  item("egg", "each", 6, "6 eggs", 2.2, { aliases: ["eggs", "large egg", "large eggs"] }),
  item("tofu", "g", 280, "280g pack", 1.5, { aliases: ["firm tofu", "silken tofu"] }),
  item("halloumi", "g", 225, "225g pack", 1.8),
  item("chorizo", "g", 200, "200g pack", 2.0, { aliases: ["chorizo sausage"] }),

  // Dairy and cheese
  item("cheddar", "g", 350, "350g block", 3.0, {
    aliases: ["cheddar cheese", "grated cheese", "mature cheddar", "red leicester"],
  }),
  item("parmesan", "g", 150, "150g pack", 2.8, { aliases: ["parmesan cheese", "parmigiano"] }),
  item("creme fraiche", "g", 150, "150g pot", 1.2, { aliases: ["crème fraîche", "creme fraîche", "crème fraiche"] }),
  item("mozzarella", "g", 125, "125g ball", 1.0, { aliases: ["mozzarella cheese"] }),
  item("feta", "g", 200, "200g pack", 2.0, { aliases: ["feta cheese"] }),
  item("double cream", "ml", 300, "300ml pot", 1.1, { aliases: ["cream", "heavy cream"] }),
  item("natural yoghurt", "g", 500, "500g pot", 1.5, { aliases: ["yoghurt", "yogurt", "greek yogurt", "greek yoghurt"] }),
  item("milk", "ml", 1136, "2 pints", 1.45, { aliases: ["whole milk"] }),
  item("butter", "g", 250, "250g block", 2.3, { aliases: ["unsalted butter", "melted butter", "softened butter"] }),

  // Tins, jars and dry goods
  item("chopped tomatoes", "g", 400, "400g tin", 0.6, { eachWeight: 400, aliases: ["tinned tomatoes", "canned tomatoes", "crushed tomatoes"] }),
  item("coconut milk", "ml", 400, "400ml tin", 0.85, { eachWeight: 400, aliases: ["tinned coconut milk", "tin coconut milk"] }),
  item("kidney beans", "g", 400, "400g tin", 0.7, { eachWeight: 400, aliases: ["red kidney beans", "kidney bean"] }),
  item("chickpeas", "g", 400, "400g tin", 0.7, { eachWeight: 400, aliases: ["chickpea", "tinned chickpeas"] }),
  item("black beans", "g", 400, "400g tin", 0.7, { eachWeight: 400, aliases: ["black bean"] }),
  item("red lentils", "g", 500, "500g bag", 1.0, { aliases: ["lentils", "puy lentils", "green lentils"] }),
  item("black-eyed beans", "g", 400, "400g tin", 0.7, { eachWeight: 400, aliases: ["black eyed peas", "black-eyed peas", "black eyed beans"] }),
  item("semolina", "g", 500, "500g bag", 1.0),
  item("rice", "g", 1000, "1kg bag", 1.2, { aliases: ["basmati rice", "jasmine rice", "long grain rice", "white rice", "arborio rice"] }),
  item("pasta", "g", 500, "500g pack", 0.95, {
    aliases: ["spaghetti", "penne", "fusilli", "linguine", "fettuccine", "fettucine", "tagliatelle", "macaroni", "rigatoni", "farfalle", "orzo"],
  }),
  item("noodles", "g", 300, "300g pack", 1.2, { aliases: ["egg noodles", "rice noodles"] }),
  item("bread", "g", 800, "800g loaf", 1.2, { eachWeight: 35, aliases: ["slice of bread", "crusty bread", "white bread"] }),
  item("tortilla wrap", "g", 360, "8 wrap pack", 1.5, { eachWeight: 45, aliases: ["tortilla", "tortillas", "wrap", "wraps", "flour tortilla"] }),
  item("pitta", "g", 360, "6 pitta pack", 1.2, { eachWeight: 65, aliases: ["pita", "pittas", "pita bread"] }),
  item("tomato puree", "g", 200, "200g tube", 0.85, { aliases: ["tomato paste"] }),
];

const BY_NAME = new Map<string, CatalogEntry>();
for (const entry of CATALOG) {
  BY_NAME.set(entry.name, entry);
  for (const alias of entry.aliases) BY_NAME.set(alias, entry);
}

/** Adjectives that do not change which shop item is needed, e.g. "fresh basil" -> "basil". */
const MODIFIER = /^(fresh|dried|large|small|medium|ripe|boneless|skinless|frozen|tinned|canned|cooked|raw|finely|roughly|thinly)\s+/;

/**
 * Names to try, most exact first: "Tomatoes" -> ["tomatoes", "tomato"].
 * Shared by the catalog and the pantry list.
 */
export function ingredientKeys(name: string): string[] {
  let base = name.trim().toLowerCase().replace(/\s+/g, " ");
  while (MODIFIER.test(base)) base = base.replace(MODIFIER, "");
  const keys = [base];
  if (base.endsWith("ies")) keys.push(`${base.slice(0, -3)}y`);
  if (base.endsWith("es")) keys.push(base.slice(0, -2));
  if (base.endsWith("s")) keys.push(base.slice(0, -1));
  return keys;
}

/** The catalog entry for an ingredient name, or undefined if we do not price it. */
export function findCatalogEntry(name: string): CatalogEntry | undefined {
  for (const key of ingredientKeys(name)) {
    const entry = BY_NAME.get(key);
    if (entry) return entry;
  }
  return undefined;
}

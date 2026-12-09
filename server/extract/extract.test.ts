// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseIsoDuration } from "./duration";
import { extractFromHtml } from "./index";
import { extractGousto, goustoApiUrl } from "./gousto";
import { normaliseCategory, parseServings } from "./jsonld";

const fixture = (name: string) => readFileSync(path.join(__dirname, "..", "__fixtures__", name), "utf8");

const HELLOFRESH_URL = "https://www.hellofresh.co.uk/recipes/family-favourite-pork-and-apple-burger-689b4570464ec79ed4713d33";
const MORRISONS_URL = "https://groceries.morrisons.com/recipes/tabbouleh/33885";
const GOUSTO_URL = "https://www.gousto.co.uk/cookbook/recipes/smoky-halloumi-skewers-with-red-pepper-salsa";
const TESCO_URL = "https://realfood.tesco.com/recipes/slow-cooker-chilli-con-carne.html";

describe("parseIsoDuration", () => {
  it("reads hours, minutes and days as minutes", () => {
    expect(parseIsoDuration("PT25M")).toBe(25);
    expect(parseIsoDuration("PT1H30M")).toBe(90);
    expect(parseIsoDuration("PT8H15M")).toBe(495);
    expect(parseIsoDuration("P1DT2H")).toBe(26 * 60);
  });

  it("ignores anything that is not a positive duration", () => {
    expect(parseIsoDuration("PT0M")).toBeUndefined();
    expect(parseIsoDuration("45 minutes")).toBeUndefined();
    expect(parseIsoDuration(undefined)).toBeUndefined();
    expect(parseIsoDuration(45)).toBeUndefined();
  });
});

describe("parseServings", () => {
  it("finds the first number in the yield", () => {
    expect(parseServings(4)).toBe(4);
    expect(parseServings("Serves 6")).toBe(6);
    expect(parseServings(["4", "4 servings"])).toBe(4);
    expect(parseServings("a few")).toBeUndefined();
  });
});

describe("normaliseCategory", () => {
  it("matches the app's kinds and tidies the rest", () => {
    expect(normaliseCategory("Side dish")).toBe("Side");
    expect(normaliseCategory("dessert")).toBe("Dessert");
    expect(normaliseCategory("Appetizer")).toBe("Starter");
    expect(normaliseCategory("main course")).toBe("Main course");
    expect(normaliseCategory("  ")).toBeUndefined();
  });
});

describe("HelloFresh page", () => {
  const { extracted } = extractFromHtml(HELLOFRESH_URL, fixture("hellofresh-recipe.html"));

  it("reads the recipe from the page's JSON-LD", () => {
    expect(extracted?.name).toBe("Family Favourite Pork and Apple Burger with Wedges and Baby Gem Salad");
    expect(extracted?.totalMinutes).toBe(45);
    expect(extracted?.servings).toBe(2);
    expect(extracted?.category).toBe("Main course");
    expect(extracted?.cuisine).toBe("American");
    expect(extracted?.imageUrl).toContain("img.hellofresh.com");
  });

  it("turns HelloFresh's ingredient lines into a measure and a name", () => {
    expect(extracted?.ingredients).toEqual(
      expect.arrayContaining([
        { name: "Potatoes", measure: "450g" },
        { name: "Mixed Herbs", measure: "1 sachet" },
        { name: "Apple", measure: "½" },
        { name: "Balsamic Glaze", measure: "12ml" },
        { name: "Salt for the Breadcrumbs", measure: "¼ tsp" },
      ]),
    );
  });

  it("strips HTML from the steps", () => {
    expect(extracted?.instructions.length).toBeGreaterThan(3);
    for (const step of extracted?.instructions ?? []) expect(step).not.toMatch(/<[a-z]/i);
    expect(extracted?.instructions[0]).toContain("Preheat your oven to 220°C/200°C fan/gas mark 7.");
  });

  it("adds allergens, utensils, difficulty and nutrition from the page data", () => {
    expect(extracted?.allergens).toContain("Wheat");
    expect(extracted?.utensils).toContain("Baking Tray");
    expect(extracted?.difficulty).toBe("Easy");
    expect(extracted?.nutrition).toMatchObject({ kcal: 829, fat: 34.3, protein: 38.3, salt: 2 });
  });
});

describe("Morrisons recipe page", () => {
  const { extracted } = extractFromHtml(MORRISONS_URL, fixture("morrisons-recipe.html"));

  it("reads times, servings, ingredients and steps", () => {
    expect(extracted).toMatchObject({ name: "Tabbouleh", prepMinutes: 10, totalMinutes: 10, servings: 4 });
    expect(extracted?.ingredients[0]).toEqual({ name: "mint, finely chopped", measure: "20g" });
    expect(extracted?.ingredients).toContainEqual({ name: "olive oil", measure: "2 tbsp" });
    expect(extracted?.ingredients).toContainEqual({ name: "Baby Gem lettuce", measure: "4 leaves" });
    expect(extracted?.instructions).toHaveLength(3);
    expect(extracted?.imageUrl).toContain("images.ctfassets.net");
  });
});

describe("Morrisons recipes listing", () => {
  const result = extractFromHtml("https://groceries.morrisons.com/recipes", fixture("morrisons-listing.html"));

  it("is a listing, not a recipe", () => {
    expect(result.extracted).toBeUndefined();
    expect(result.candidates.length).toBeGreaterThanOrEqual(12);
  });

  it("lists each recipe once, with its title", () => {
    const urls = result.candidates.map((candidate) => candidate.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(result.candidates).toContainEqual({ url: MORRISONS_URL, title: "Tabbouleh" });
  });

  it("leaves out collections, navigation and other sites", () => {
    const urls = result.candidates.map((candidate) => candidate.url);
    expect(urls.some((url) => url.includes("/collections/"))).toBe(false);
    expect(urls).not.toContain("https://groceries.morrisons.com/recipes");
    expect(urls.some((url) => url.includes("example.com"))).toBe(false);
  });
});

describe("Tesco-style page", () => {
  const { extracted } = extractFromHtml(TESCO_URL, fixture("tesco-recipe.html"));

  it("finds the recipe inside @graph, with an ImageObject and a HowToSection", () => {
    expect(extracted).toMatchObject({
      name: "Slow-cooker chilli con carne",
      description: "A hearty chilli & rice supper.",
      prepMinutes: 15,
      cookMinutes: 480,
      totalMinutes: 495,
      servings: 6,
      category: "Dinner",
      cuisine: "Mexican",
      tags: ["slow cooker", "beef", "family"],
    });
    expect(extracted?.imageUrl).toBe("https://realfood.tesco.com/media/images/chilli-1400x919-abc.jpg");
    expect(extracted?.instructions).toHaveLength(2);
  });

  it("converts sodium to salt", () => {
    expect(extracted?.nutrition).toMatchObject({ kcal: 412, fat: 18, salt: 2 });
  });

  it("keeps an ingredient with no amount as a name", () => {
    expect(extracted?.ingredients).toContainEqual({ name: "Salt and pepper", measure: "" });
  });
});

describe("Gousto", () => {
  const response: unknown = JSON.parse(fixture("gousto-recipe.json"));
  const extracted = extractGousto(response, GOUSTO_URL);

  it("maps a cookbook page to its API address", () => {
    expect(goustoApiUrl(GOUSTO_URL)).toBe(
      "https://production-api.gousto.co.uk/cmsreadbroker/v1/recipe/smoky-halloumi-skewers-with-red-pepper-salsa",
    );
    expect(goustoApiUrl("https://www.gousto.co.uk/menu")).toBeUndefined();
    expect(goustoApiUrl("https://example.com/cookbook/recipes/x")).toBeUndefined();
  });

  it("reads the 2-person recipe", () => {
    expect(extracted).toMatchObject({ servings: 2, totalMinutes: 35, cuisine: "Mexican" });
    expect(extracted?.imageUrl).toContain("x1500.jpg");
    expect(extracted?.ingredients).toEqual(
      expect.arrayContaining([
        { name: "Halloumi", measure: "200g" },
        { name: "Ground smoked paprika", measure: "1 tsp" },
        { name: "Mayonnaise", measure: "25ml" },
        { name: "Red pepper", measure: "1" },
        { name: "Olive oil", measure: "" },
      ]),
    );
    // Only the packs used for 2 people, so the 4-person pack sizes are not listed.
    expect(extracted?.ingredients.filter((item) => item.name === "Halloumi")).toHaveLength(1);
  });

  it("reads steps in order, allergens and nutrition per portion", () => {
    expect(extracted?.instructions).toHaveLength(8);
    expect(extracted?.instructions[0]).toMatch(/^Preheat the oven/);
    expect(extracted?.allergens).toEqual(["Sulphites", "Egg", "Milk", "Mustard"]);
    expect(extracted?.nutrition).toMatchObject({ kcal: 561, protein: 25.95, salt: 2.48 });
  });

  it("returns nothing for a response with no recipe", () => {
    expect(extractGousto({ status: "ok", data: {} }, GOUSTO_URL)).toBeUndefined();
    expect(extractGousto(null, GOUSTO_URL)).toBeUndefined();
  });
});

describe("a page with no recipe data", () => {
  it("falls back to the page title, with a warning", () => {
    const html = `<html><head><title>Mum's soup</title><meta property="og:image" content="/soup.jpg"></head></html>`;
    const result = extractFromHtml("https://example.com/soup", html);
    expect(result.extracted?.name).toBe("Mum's soup");
    expect(result.extracted?.imageUrl).toBe("https://example.com/soup.jpg");
    expect(result.warnings[0]).toMatch(/No recipe data/);
  });

  it("finds nothing at all on an empty page", () => {
    expect(extractFromHtml("https://example.com/", "<html></html>")).toEqual({ candidates: [], warnings: [] });
  });

  it("survives invalid JSON-LD", () => {
    const html = `<html><head><title>x</title><script type="application/ld+json">{ nope</script></head></html>`;
    expect(extractFromHtml("https://example.com/x", html).extracted?.name).toBe("x");
  });
});

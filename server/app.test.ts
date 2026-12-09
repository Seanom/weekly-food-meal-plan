// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ImportResult } from "../src/importResult";
import type { Recipe } from "../src/types";
import { buildApp } from "./app";
import { FetchError, type Fetcher } from "./safeFetch";

const fixture = (name: string) => readFileSync(path.join(__dirname, "__fixtures__", name));

// The smallest bytes that sniff as a PNG and a JPEG.
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16)]);

const MORRISONS_LISTING = "https://groceries.morrisons.com/recipes";
const MORRISONS_RECIPE = "https://groceries.morrisons.com/recipes/tabbouleh/33885";
const MORRISONS_IMAGE =
  "https://images.ctfassets.net/19k2avo78jf9/3dLNNaJBMmlIZ63KE19VPP/78a9cd2d0d52a013b5748f2eadc829e1/Screenshot_2026-04-01_142943.png?w=700&h=700&fit=fill&fm=jpg&q=90";
const GOUSTO_PAGE = "https://www.gousto.co.uk/cookbook/recipes/smoky-halloumi-skewers-with-red-pepper-salsa";
const GOUSTO_API = "https://production-api.gousto.co.uk/cmsreadbroker/v1/recipe/smoky-halloumi-skewers-with-red-pepper-salsa";
const TESCO_PAGE = "https://realfood.tesco.com/recipes/slow-cooker-chilli-con-carne.html";

let dir: string;
let app: FastifyInstance;
let requested: string[];
let pages: Record<string, { body: Buffer; contentType: string } | FetchError>;

const fetcher: Fetcher = async (url) => {
  requested.push(url);
  const page = pages[url];
  if (!page) throw new FetchError("Could not reach that page.");
  if (page instanceof FetchError) throw page;
  return { status: 200, url, ...page };
};

const start = async () => buildApp({ dataDir: dir, fetcher, now: () => 1_700_000_000_000, pauseMs: 0 });

async function importUrls(urls: string[], extra: object = {}): Promise<ImportResult[]> {
  const response = await app.inject({ method: "POST", url: "/api/import", payload: { urls, ...extra } });
  expect(response.statusCode).toBe(200);
  return (response.json() as { results: ImportResult[] }).results;
}

async function recipes(): Promise<Recipe[]> {
  return (await app.inject({ url: "/api/recipes" })).json().recipes;
}

function imported(result: ImportResult): Recipe {
  if (result.status !== "imported") throw new Error(`Expected imported, got ${result.status}`);
  return result.recipe;
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "recipes-"));
  requested = [];
  pages = {
    [MORRISONS_LISTING]: { body: fixture("morrisons-listing.html"), contentType: "text/html" },
    [MORRISONS_RECIPE]: { body: fixture("morrisons-recipe.html"), contentType: "text/html" },
    [MORRISONS_IMAGE]: { body: PNG, contentType: "image/jpeg" },
    [GOUSTO_API]: { body: fixture("gousto-recipe.json"), contentType: "application/json" },
    [TESCO_PAGE]: new FetchError("realfood.tesco.com refused the request (403).", true),
  };
  app = await start();
});

afterEach(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
});

describe("importing a recipe page", () => {
  it("saves the recipe, with its photo kept locally and a brand flag", async () => {
    const [result] = await importUrls([MORRISONS_RECIPE]);
    const recipe = imported(result);

    expect(recipe).toMatchObject({
      name: "Tabbouleh",
      brand: "morrisons",
      servings: 4,
      totalMinutes: 10,
      prepMinutes: 10,
      source: MORRISONS_RECIPE,
    });
    expect(recipe.thumbnail).toMatch(/^\/recipe-images\/import-[0-9a-f]{16}\.png$/);
    expect(recipe.import).toMatchObject({ url: MORRISONS_RECIPE, importedAt: 1_700_000_000_000 });
    // The photo was asked for as a JPEG, not AVIF.
    expect(requested).toContain(MORRISONS_IMAGE);

    const photo = await app.inject({ url: recipe.thumbnail ?? "" });
    expect(photo.statusCode).toBe(200);
    expect(photo.headers["content-type"]).toBe("image/png");
    expect(photo.rawPayload.equals(PNG)).toBe(true);

    expect((await recipes()).map((r) => r.id)).toEqual([recipe.id]);
  });

  it("warns about anything it could not find", async () => {
    pages["https://example.com/soup"] = {
      body: Buffer.from("<html><head><title>Mum's soup</title></head></html>"),
      contentType: "text/html",
    };
    const [result] = await importUrls(["https://example.com/soup"]);
    const recipe = imported(result);
    expect(recipe).toMatchObject({ name: "Mum's soup", brand: "other", sourceName: "example.com" });
    expect(result.status === "imported" && result.warnings).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/No recipe data/),
        "No ingredients were found.",
        "No method was found.",
        "No photo was found.",
      ]),
    );
  });

  it("has nothing to warn about when the page has everything", async () => {
    const [result] = await importUrls([MORRISONS_RECIPE]);
    expect(result.status === "imported" && result.warnings).toEqual([]);
  });

  it("imports a Gousto page through its API", async () => {
    const [result] = await importUrls([GOUSTO_PAGE]);
    const recipe = imported(result);
    expect(recipe).toMatchObject({ brand: "gousto", servings: 2, totalMinutes: 35, allergens: ["Sulphites", "Egg", "Milk", "Mustard"] });
    expect(requested[0]).toBe(GOUSTO_API);
    expect(requested).not.toContain(GOUSTO_PAGE);
  });

  it("does not import the same page twice unless asked to", async () => {
    const [first] = await importUrls([MORRISONS_RECIPE]);
    const [again] = await importUrls([`${MORRISONS_RECIPE}/?utm_source=email#top`]);
    expect(again.status).toBe("exists");
    expect(await recipes()).toHaveLength(1);

    const [overwritten] = await importUrls([MORRISONS_RECIPE], { overwrite: true });
    expect(imported(overwritten).id).toBe(imported(first).id);
    expect(await recipes()).toHaveLength(1);
  });

  it("imports several links in order, and keeps going when one fails", async () => {
    const results = await importUrls(["not a link", MORRISONS_RECIPE, "https://nowhere.example/x"]);
    expect(results.map((r) => r.status)).toEqual(["error", "imported", "error"]);
  });

  it("links to the original photo if it cannot be downloaded", async () => {
    delete pages[MORRISONS_IMAGE];
    const [result] = await importUrls([MORRISONS_RECIPE]);
    expect(result.status === "imported" && result.recipe.thumbnail).toContain("images.ctfassets.net");
    expect(result.status === "imported" && result.warnings.join(" ")).toMatch(/photo could not be downloaded/);
  });

  it("does not keep a file that is not an image", async () => {
    pages[MORRISONS_IMAGE] = { body: Buffer.from("<svg onload=alert(1)></svg>".padEnd(30)), contentType: "image/svg+xml" };
    const [result] = await importUrls([MORRISONS_RECIPE]);
    expect(result.status === "imported" && result.recipe.thumbnail?.startsWith("/recipe-images/")).toBe(false);
  });
});

describe("a listing page", () => {
  it("returns the recipe links to choose from instead of importing", async () => {
    const [result] = await importUrls([MORRISONS_LISTING]);
    expect(result.status).toBe("candidates");
    if (result.status !== "candidates") return;
    expect(result.candidates.length).toBeGreaterThanOrEqual(12);
    expect(result.candidates[0]).toEqual({ url: MORRISONS_RECIPE, title: "Tabbouleh" });
    expect(await recipes()).toEqual([]);
  });
});

describe("a site that refuses to be fetched", () => {
  it("offers to take the pasted page source, then imports it", async () => {
    const [refused] = await importUrls([TESCO_PAGE]);
    expect(refused).toMatchObject({ status: "error", canPasteHtml: true });

    const html = fixture("tesco-recipe.html").toString("utf8");
    const [result] = await importUrls([TESCO_PAGE], { html });
    const recipe = imported(result);
    expect(recipe).toMatchObject({ name: "Slow-cooker chilli con carne", brand: "tesco", servings: 6, totalMinutes: 495 });
  });

  it("only takes pasted source for one link", async () => {
    const response = await app.inject({ method: "POST", url: "/api/import", payload: { urls: [TESCO_PAGE, MORRISONS_RECIPE], html: "<html></html>" } });
    expect(response.statusCode).toBe(400);
  });
});

describe("import requests", () => {
  it("needs at least one link, and no more than 25", async () => {
    expect((await app.inject({ method: "POST", url: "/api/import", payload: { urls: [] } })).statusCode).toBe(400);
    const many = Array.from({ length: 26 }, (_, i) => `https://example.com/${i}`);
    expect((await app.inject({ method: "POST", url: "/api/import", payload: { urls: many } })).statusCode).toBe(400);
  });
});

describe("editing", () => {
  let original: Recipe;

  beforeEach(async () => {
    original = imported((await importUrls([MORRISONS_RECIPE]))[0]);
  });

  const put = (recipe: Recipe) => app.inject({ method: "PUT", url: `/api/recipes/${encodeURIComponent(recipe.id)}`, payload: { recipe } });

  it("saves changes and marks the recipe as edited, without touching the import record", async () => {
    const response = await put({
      ...original,
      name: "My tabbouleh",
      totalMinutes: 20,
      brand: "other",
      sourceName: "Mum",
      import: { url: "https://evil.example", importedAt: 1, original: { ...original, name: "Hacked", id: original.id } },
    });
    expect(response.statusCode).toBe(200);
    const saved = (await recipes())[0];
    expect(saved).toMatchObject({ name: "My tabbouleh", totalMinutes: 20, brand: "other", editedAt: 1_700_000_000_000 });
    expect(saved.import?.url).toBe(MORRISONS_RECIPE);
    expect(saved.import?.original.name).toBe("Tabbouleh");
  });

  it("will not point a recipe at another recipe's photo", async () => {
    const response = await put({ ...original, thumbnail: "/recipe-images/someone-elses.png" });
    expect((response.json() as { recipe: Recipe }).recipe.thumbnail).toBe(original.thumbnail);
  });

  it("drops unsafe links", async () => {
    await put({ ...original, source: "javascript:alert(1)", thumbnail: "javascript:alert(1)" });
    const saved = (await recipes())[0];
    expect(saved.source).toBeUndefined();
    expect(saved.thumbnail).toBe(original.thumbnail);
  });

  it("rejects a recipe with no ingredients list or name", async () => {
    expect((await put({ ...original, name: "  " })).statusCode).toBe(400);
    const bad = await app.inject({ method: "PUT", url: `/api/recipes/${encodeURIComponent(original.id)}`, payload: { recipe: { id: original.id, name: "x" } } });
    expect(bad.statusCode).toBe(400);
  });

  it("returns 404 for an unknown recipe", async () => {
    expect((await put({ ...original, id: "import:nope" })).statusCode).toBe(404);
  });

  it("resets an edited recipe to what was imported", async () => {
    await put({ ...original, name: "My tabbouleh", ingredients: [{ name: "just parsley", measure: "" }] });
    const response = await app.inject({ method: "POST", url: `/api/recipes/${encodeURIComponent(original.id)}/reset` });
    expect(response.statusCode).toBe(200);
    const saved = (await recipes())[0];
    expect(saved.name).toBe("Tabbouleh");
    expect(saved.ingredients).toEqual(original.ingredients);
    expect(saved.editedAt).toBeUndefined();
  });

  it("cannot reset a recipe that was typed in", async () => {
    const created = await app.inject({ method: "POST", url: "/api/recipes", payload: { recipe: { name: "Toast", ingredients: [{ name: "bread", measure: "2 slices" }] } } });
    const id = (created.json() as { recipe: Recipe }).recipe.id;
    expect((await app.inject({ method: "POST", url: `/api/recipes/${encodeURIComponent(id)}/reset` })).statusCode).toBe(404);
  });
});

describe("replacing a photo", () => {
  const upload = (id: string, body: Buffer, type = "image/jpeg") =>
    app.inject({ method: "POST", url: `/api/recipes/${encodeURIComponent(id)}/image`, payload: body, headers: { "content-type": type } });

  it("keeps the imported photo until the recipe is reset, and removes replaced uploads", async () => {
    const original = imported((await importUrls([MORRISONS_RECIPE]))[0]);

    const first = (await upload(original.id, JPEG)).json() as { recipe: Recipe };
    expect(first.recipe.thumbnail).toMatch(/-u1700000000000\.jpg$/);
    expect((await app.inject({ url: original.thumbnail ?? "" })).statusCode).toBe(200);
    expect((await app.inject({ url: first.recipe.thumbnail ?? "" })).statusCode).toBe(200);

    const reset = (await app.inject({ method: "POST", url: `/api/recipes/${encodeURIComponent(original.id)}/reset` })).json() as { recipe: Recipe };
    expect(reset.recipe.thumbnail).toBe(original.thumbnail);
    expect((await app.inject({ url: first.recipe.thumbnail ?? "" })).statusCode).toBe(404);
    expect((await app.inject({ url: original.thumbnail ?? "" })).statusCode).toBe(200);
  });

  it("rejects a file that is not an image", async () => {
    const original = imported((await importUrls([MORRISONS_RECIPE]))[0]);
    expect((await upload(original.id, Buffer.from("<html>not an image</html>"))).statusCode).toBe(400);
    expect((await upload("import:nope", JPEG)).statusCode).toBe(404);
  });
});

describe("deleting", () => {
  it("removes the recipe and its photos", async () => {
    const recipe = imported((await importUrls([MORRISONS_RECIPE]))[0]);
    const response = await app.inject({ method: "DELETE", url: `/api/recipes/${encodeURIComponent(recipe.id)}` });
    expect(response.statusCode).toBe(204);
    expect(await recipes()).toEqual([]);
    expect((await app.inject({ url: recipe.thumbnail ?? "" })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/api/recipes/${encodeURIComponent(recipe.id)}` })).statusCode).toBe(404);
  });
});

describe("typed-in recipes", () => {
  it("creates a recipe with a server-made id", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/recipes",
      payload: { recipe: { id: "hellofresh:forged", name: "Gousto stew", servings: 2, ingredients: [{ name: "beef", measure: "300g" }] } },
    });
    expect(response.statusCode).toBe(201);
    const { recipe } = response.json() as { recipe: Recipe };
    expect(recipe.id).toMatch(/^box:/);
    expect(recipe.category).toBe("Recipe box");
  });
});

describe("seeding", () => {
  const card: Recipe = { id: "hellofresh:abc", name: "Built-in card", category: "Pork", ingredients: [{ name: "pork", measure: "240g" }] };

  it("adds cards once, and a card you delete does not come back", async () => {
    const first = (await app.inject({ method: "POST", url: "/api/seed", payload: { recipes: [card] } })).json();
    expect(first.added).toBe(1);

    await app.inject({ method: "DELETE", url: `/api/recipes/${encodeURIComponent(card.id)}` });
    const second = (await app.inject({ method: "POST", url: "/api/seed", payload: { recipes: [card] } })).json();
    expect(second.added).toBe(0);
    expect(await recipes()).toEqual([]);
  });

  it("does not overwrite a card you edited", async () => {
    await app.inject({ method: "POST", url: "/api/seed", payload: { recipes: [card] } });
    await app.inject({ method: "PUT", url: `/api/recipes/${encodeURIComponent(card.id)}`, payload: { recipe: { ...card, name: "Edited" } } });
    await app.inject({ method: "POST", url: "/api/seed", payload: { recipes: [card] } });
    expect((await recipes())[0].name).toBe("Edited");
  });
});

describe("persistence", () => {
  it("keeps recipes and photos across a restart", async () => {
    const recipe = imported((await importUrls([MORRISONS_RECIPE]))[0]);
    await app.close();
    app = await start();
    expect((await recipes()).map((r) => r.id)).toEqual([recipe.id]);
    expect((await app.inject({ url: recipe.thumbnail ?? "" })).statusCode).toBe(200);
  });

  it("serves only plain file names from the images folder", async () => {
    expect((await app.inject({ url: "/recipe-images/..%2Frecipes.json" })).statusCode).toBe(404);
    expect((await app.inject({ url: "/recipe-images/recipes.json" })).statusCode).toBe(404);
  });
});

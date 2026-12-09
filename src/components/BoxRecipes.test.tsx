import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ImportResult } from "../importResult";
import { DAYS, type Recipe } from "../types";
import { BoxRecipes } from "./BoxRecipes";

const TABBOULEH: Recipe = {
  id: "import:aaaa",
  name: "Tabbouleh",
  category: "Imported",
  thumbnail: "/recipe-images/import-aaaa.jpg",
  servings: 4,
  totalMinutes: 10,
  brand: "morrisons",
  source: "https://groceries.morrisons.com/recipes/tabbouleh/33885",
  ingredients: [{ name: "mint, finely chopped", measure: "20g" }],
  instructions: "Chop it all.",
  import: {
    url: "https://groceries.morrisons.com/recipes/tabbouleh/33885",
    importedAt: 1_700_000_000_000,
    original: {
      id: "import:aaaa",
      name: "Tabbouleh",
      category: "Imported",
      ingredients: [{ name: "mint, finely chopped", measure: "20g" }],
    },
  },
};

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A stand-in for the recipe server that keeps its recipes in memory. */
function fakeServer(options: { imports?: (urls: string[], body: { html?: string }) => ImportResult[] } = {}) {
  let recipes: Recipe[] = [];
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const handler = vi.fn(async (path: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, body });
    if (path === "/api/seed") {
      const have = new Set(recipes.map((recipe) => recipe.id));
      recipes = [...recipes, ...(body.recipes as Recipe[]).filter((recipe) => !have.has(recipe.id))];
      return json({ recipes });
    }
    if (path === "/api/recipes" && method === "GET") return json({ recipes });
    if (path === "/api/recipes" && method === "POST") {
      const created = { ...body.recipe, id: "box:new" };
      recipes = [created, ...recipes];
      return json({ recipe: created }, 201);
    }
    if (path === "/api/import") {
      const results = options.imports?.(body.urls, body) ?? [];
      for (const result of results) {
        if (result.status === "imported") recipes = [result.recipe, ...recipes.filter((r) => r.id !== result.recipe.id)];
      }
      return json({ results });
    }
    const match = path.match(/^\/api\/recipes\/([^/]+)(\/reset)?$/);
    if (match) {
      const id = decodeURIComponent(match[1]);
      const existing = recipes.find((recipe) => recipe.id === id);
      if (!existing) return json({ error: "No such recipe." }, 404);
      if (match[2]) {
        const restored = { ...existing.import?.original, import: existing.import } as Recipe;
        recipes = recipes.map((recipe) => (recipe.id === id ? restored : recipe));
        return json({ recipe: restored });
      }
      if (method === "DELETE") {
        recipes = recipes.filter((recipe) => recipe.id !== id);
        return json(null, 204);
      }
      if (method === "PUT") {
        const updated = { ...body.recipe, import: existing.import, editedAt: 1_700_000_100_000 };
        recipes = recipes.map((recipe) => (recipe.id === id ? updated : recipe));
        return json({ recipe: updated });
      }
    }
    return json({ error: "Not found" }, 404);
  });
  vi.stubGlobal("fetch", handler);
  return {
    add: (recipe: Recipe) => {
      recipes = [recipe, ...recipes];
    },
    calls,
    get recipes() {
      return recipes;
    },
  };
}

function renderBox(overrides: Partial<Parameters<typeof BoxRecipes>[0]> = {}) {
  const props = {
    scale: 2 / 5,
    favouriteIds: new Set<string>(),
    onToggleFavourite: vi.fn(),
    isExcluded: () => false,
    onAddToDay: vi.fn(),
    onRecipesChange: vi.fn(),
    ...overrides,
  };
  return { ...render(<BoxRecipes {...props} />), props };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("BoxRecipes without the recipe server", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
  });

  it("offers tonight's HelloFresh card and keeps a card you type in", async () => {
    const { props } = renderBox();

    expect(screen.getByRole("heading", { name: "Pork cheeseburger rice bowl" })).toBeInTheDocument();
    expect(screen.getByText("Pork · British · serves 2")).toBeInTheDocument();

    const today = DAYS[(new Date().getDay() + 6) % 7];
    fireEvent.click(screen.getByRole("button", { name: `Add Pork cheeseburger rice bowl to ${today} as main` }));
    expect(props.onAddToDay).toHaveBeenCalledWith(expect.objectContaining({ servings: 2 }), today, "main");

    fireEvent.click(screen.getByRole("button", { name: "Add a recipe manually" }));
    fireEvent.change(screen.getByLabelText("Recipe name"), { target: { value: "Gousto stew" } });
    fireEvent.change(screen.getByLabelText("Ingredients, one per line"), {
      target: { value: "300g beef mince\n1 onion" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save card" }));
    expect(await screen.findByRole("heading", { name: "Gousto stew" })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("meal-plan:box-recipes") ?? "[]")).toHaveLength(1);
  });

  it("says the server is not running, and does not offer import or edit", async () => {
    renderBox();
    expect(await screen.findByRole("status")).toHaveTextContent(/recipe server is not running/);
    expect(screen.queryByRole("button", { name: "Import from links" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Edit / })).not.toBeInTheDocument();
  });

  it("treats the app's own page as no server", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<!doctype html>", { headers: { "content-type": "text/html" } })));
    renderBox();
    expect(await screen.findByRole("status")).toBeInTheDocument();
  });
});

describe("BoxRecipes with the recipe server", () => {
  it("shows saved recipes with their photo, source flag and time", async () => {
    const server = fakeServer();
    server.add(TABBOULEH);
    const { props } = renderBox();

    const card = (await screen.findByRole("heading", { name: "Tabbouleh" })).closest("article") as HTMLElement;
    expect(within(card).getByRole("img", { name: "Tabbouleh" })).toHaveAttribute("src", "/recipe-images/import-aaaa.jpg");
    expect(within(card).getByText("Morrisons")).toHaveAttribute("data-brand", "morrisons");
    expect(within(card).getByTitle("Total time")).toHaveTextContent("10 min");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    // The built-in cards were handed to the server.
    expect(screen.getByRole("heading", { name: "Pork cheeseburger rice bowl" })).toBeInTheDocument();
    await waitFor(() => expect(props.onRecipesChange).toHaveBeenCalled());
  });

  it("hands cards saved in this browser to the server, then forgets them", async () => {
    localStorage.setItem(
      "meal-plan:box-recipes",
      JSON.stringify([{ id: "box:old", name: "Old card", category: "Recipe box", ingredients: [{ name: "egg", measure: "1" }] }]),
    );
    const server = fakeServer();
    renderBox();
    expect(await screen.findByRole("heading", { name: "Old card" })).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem("meal-plan:box-recipes")).toBeNull());
    expect(server.recipes.map((recipe) => recipe.id)).toContain("box:old");
  });

  it("imports a recipe from a link and shows it", async () => {
    const server = fakeServer({
      imports: (urls) => [{ url: urls[0], status: "imported", recipe: TABBOULEH, warnings: ["The cooking time was not found."] }],
    });
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Import from links" }));
    fireEvent.change(screen.getByLabelText("Recipe links, one per line"), {
      target: { value: "https://groceries.morrisons.com/recipes/tabbouleh/33885" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByText("Imported: Tabbouleh")).toBeInTheDocument();
    expect(screen.getByText("The cooking time was not found.")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Tabbouleh" })).toBeInTheDocument();
    expect(server.calls.find((call) => call.path === "/api/import")?.body).toMatchObject({
      urls: ["https://groceries.morrisons.com/recipes/tabbouleh/33885"],
    });
  });

  it("asks for a real link when there is none", async () => {
    fakeServer();
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Import from links" }));
    fireEvent.change(screen.getByLabelText("Recipe links, one per line"), { target: { value: "tabbouleh" } });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/http/);
  });

  it("lets you choose recipes from a listing page", async () => {
    const listing = "https://groceries.morrisons.com/recipes";
    const second = { ...TABBOULEH, id: "import:bbbb", name: "Cobb Salad Pizza" };
    const server = fakeServer({
      imports: (urls) =>
        urls[0] === listing
          ? [
              {
                url: listing,
                status: "candidates",
                candidates: [
                  { url: "https://groceries.morrisons.com/recipes/tabbouleh/33885", title: "Tabbouleh" },
                  { url: "https://groceries.morrisons.com/recipes/cobb-salad-pizza/5f", title: "Cobb Salad Pizza" },
                ],
              },
            ]
          : urls.map((url) => ({ url, status: "imported" as const, recipe: url.includes("cobb") ? second : TABBOULEH, warnings: [] })),
    });
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Import from links" }));
    fireEvent.change(screen.getByLabelText("Recipe links, one per line"), { target: { value: listing } });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByText("Found 2 recipes on groceries.morrisons.com")).toBeInTheDocument();
    const importSelected = screen.getByRole("button", { name: "Import selected (0)" });
    expect(importSelected).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: "Cobb Salad Pizza" }));
    fireEvent.click(screen.getByRole("button", { name: "Import selected (1)" }));
    expect(await screen.findByText("Imported: Cobb Salad Pizza")).toBeInTheDocument();
    expect(server.calls.filter((call) => call.path === "/api/import").at(-1)?.body).toMatchObject({
      urls: ["https://groceries.morrisons.com/recipes/cobb-salad-pizza/5f"],
    });

    fireEvent.click(screen.getByRole("button", { name: "Select all" }));
    expect(screen.getByRole("button", { name: "Import selected (2)" })).toBeEnabled();
  });

  it("takes pasted page source when a site refuses to be fetched", async () => {
    const url = "https://realfood.tesco.com/recipes/chilli.html";
    const tesco = { ...TABBOULEH, id: "import:tesco", name: "Slow-cooker chilli", brand: "tesco" as const };
    const server = fakeServer({
      imports: (urls, body) =>
        body.html
          ? [{ url: urls[0], status: "imported", recipe: tesco, warnings: [] }]
          : [{ url: urls[0], status: "error", error: "realfood.tesco.com refused the request (403).", canPasteHtml: true }],
    });
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Import from links" }));
    fireEvent.change(screen.getByLabelText("Recipe links, one per line"), { target: { value: url } });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByText(/refused the request \(403\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Paste the page source instead"));
    const paste = screen.getByRole("button", { name: "Import pasted page" });
    expect(paste).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Page source"), { target: { value: "<html>…</html>" } });
    fireEvent.click(paste);

    expect(await screen.findByText("Imported: Slow-cooker chilli")).toBeInTheDocument();
    expect(screen.queryByText(/refused the request/)).not.toBeInTheDocument();
    expect(server.calls.filter((call) => call.path === "/api/import").at(-1)?.body).toMatchObject({ html: "<html>…</html>" });
  });

  it("offers to import again when a recipe is already saved", async () => {
    const server = fakeServer({
      imports: (urls, body) =>
        (body as { overwrite?: boolean }).overwrite
          ? [{ url: urls[0], status: "imported", recipe: TABBOULEH, warnings: [] }]
          : [{ url: urls[0], status: "exists", recipe: TABBOULEH }],
    });
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Import from links" }));
    fireEvent.change(screen.getByLabelText("Recipe links, one per line"), {
      target: { value: "https://groceries.morrisons.com/recipes/tabbouleh/33885" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    fireEvent.click(await screen.findByRole("button", { name: "Import Tabbouleh again" }));
    expect(await screen.findByText("Imported: Tabbouleh")).toBeInTheDocument();
    expect(server.calls.filter((call) => call.path === "/api/import").at(-1)?.body).toMatchObject({ overwrite: true });
  });

  it("edits a recipe, and passes the change on", async () => {
    const server = fakeServer();
    server.add(TABBOULEH);
    const { props } = renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Tabbouleh" }));

    const form = screen.getByRole("form", { name: "Edit Tabbouleh" });
    expect(within(form).getByLabelText("Recipe name")).toHaveValue("Tabbouleh");
    expect(within(form).getByLabelText("Total time (minutes)")).toHaveValue(10);
    expect(within(form).getByLabelText("Source brand")).toHaveValue("morrisons");
    expect(within(form).getByLabelText("Ingredients, one per line")).toHaveValue("20g mint, finely chopped");

    fireEvent.change(within(form).getByLabelText("Recipe name"), { target: { value: "My tabbouleh" } });
    fireEvent.change(within(form).getByLabelText("Total time (minutes)"), { target: { value: "15" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save changes" }));

    const card = (await screen.findByRole("heading", { name: "My tabbouleh" })).closest("article") as HTMLElement;
    expect(screen.queryByRole("form", { name: /Edit/ })).not.toBeInTheDocument();
    expect(within(card).getByTitle("Total time")).toHaveTextContent("15 min");
    // The photo, link and import record were kept.
    const sent = server.calls.find((call) => call.method === "PUT")?.body as { recipe: Recipe };
    expect(sent.recipe).toMatchObject({ thumbnail: "/recipe-images/import-aaaa.jpg", brand: "morrisons", totalMinutes: 15 });
    await waitFor(() =>
      expect(props.onRecipesChange).toHaveBeenLastCalledWith(
        expect.arrayContaining([expect.objectContaining({ name: "My tabbouleh" })]),
      ),
    );
  });

  it("shows a problem with the form instead of saving", async () => {
    const server = fakeServer();
    server.add(TABBOULEH);
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Tabbouleh" }));
    fireEvent.change(screen.getByLabelText("Ingredients, one per line"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one ingredient.");
    expect(server.calls.some((call) => call.method === "PUT")).toBe(false);
  });

  it("resets an imported recipe to how it was imported", async () => {
    const server = fakeServer();
    server.add({ ...TABBOULEH, name: "My tabbouleh", editedAt: 1 });
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Edit My tabbouleh" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset to imported" }));
    expect(await screen.findByRole("heading", { name: "Tabbouleh" })).toBeInTheDocument();
  });

  it("only offers reset for imported recipes", async () => {
    const server = fakeServer();
    server.add({ id: "box:typed", name: "Typed", category: "Recipe box", ingredients: [{ name: "egg", measure: "1" }] });
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Typed" }));
    expect(screen.queryByRole("button", { name: "Reset to imported" })).not.toBeInTheDocument();
  });

  it("removes a recipe", async () => {
    const server = fakeServer();
    server.add(TABBOULEH);
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Remove Tabbouleh" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Tabbouleh" })).not.toBeInTheDocument());
    expect(server.recipes.some((recipe) => recipe.id === TABBOULEH.id)).toBe(false);
  });

  it("adds a typed recipe through the server", async () => {
    const server = fakeServer();
    renderBox();
    fireEvent.click(await screen.findByRole("button", { name: "Add a recipe manually" }));
    fireEvent.change(screen.getByLabelText("Recipe name"), { target: { value: "Gousto stew" } });
    fireEvent.change(screen.getByLabelText("Ingredients, one per line"), { target: { value: "300g beef mince" } });
    fireEvent.click(screen.getByRole("button", { name: "Save card" }));
    expect(await screen.findByRole("heading", { name: "Gousto stew" })).toBeInTheDocument();
    expect(server.recipes[0].id).toBe("box:new");
  });
});

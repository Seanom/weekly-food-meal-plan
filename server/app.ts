import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import type { Recipe } from "../src/types";
import { importUrl, type ImportDeps } from "./importer";
import { sniffImage } from "./images";
import { createSafeFetcher, type Fetcher } from "./safeFetch";
import { RecipeStore } from "./store";
import { sanitiseRecipe } from "./validate";

export interface AppOptions {
  dataDir: string;
  fetcher?: Fetcher;
  now?: () => number;
  /** Wait between pages in one import, to be polite to the site. */
  pauseMs?: number;
}

const MAX_URLS = 25;
const MAX_HTML_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The recipe server: imports recipes from web pages, and keeps them, with their photos, on disk. */
export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
  const store = new RecipeStore(options.dataDir);
  await store.init();
  const now = options.now ?? Date.now;
  const deps: ImportDeps = { fetcher: options.fetcher ?? createSafeFetcher(), store, now };
  const pauseMs = options.pauseMs ?? 300;

  const app = Fastify({ bodyLimit: MAX_HTML_BYTES + 1024 * 1024 });
  app.addContentTypeParser(/^image\//, { parseAs: "buffer", bodyLimit: MAX_IMAGE_BYTES }, (_request, body, done) => {
    done(null, body);
  });

  app.get("/api/health", async () => ({ ok: true }));

  app.get("/api/recipes", async () => ({ recipes: store.list() }));

  app.post("/api/recipes", async (request, reply) => {
    const body = request.body as { recipe?: unknown } | undefined;
    const candidate = body?.recipe;
    const recipe = sanitiseRecipe(
      typeof candidate === "object" && candidate !== null ? { ...candidate, id: `box:${randomUUID()}` } : undefined,
    );
    if (!recipe) return reply.code(400).send({ error: "That recipe is missing a name or ingredients." });
    delete recipe.import;
    await store.put(recipe);
    return reply.code(201).send({ recipe });
  });

  app.put<{ Params: { id: string } }>("/api/recipes/:id", async (request, reply) => {
    const existing = store.get(request.params.id);
    if (!existing) return reply.code(404).send({ error: "No such recipe." });
    const body = request.body as { recipe?: unknown } | undefined;
    const incoming = sanitiseRecipe(
      typeof body?.recipe === "object" && body.recipe !== null ? { ...body.recipe, id: existing.id } : undefined,
    );
    if (!incoming) return reply.code(400).send({ error: "That recipe is missing a name or ingredients." });
    // The import record belongs to the server. Edits never change it.
    const updated: Recipe = { ...incoming, import: existing.import, editedAt: now() };
    if (!updated.import) delete updated.import;
    // A local photo path must be one this recipe already has: that is how a photo is kept, and uploads go through /image.
    const owned = new Set(store.imagesOf(existing).map((file) => `/recipe-images/${file}`));
    if (!updated.thumbnail || (updated.thumbnail.startsWith("/recipe-images/") && !owned.has(updated.thumbnail))) {
      updated.thumbnail = existing.thumbnail;
    }
    if (!updated.thumbnail) delete updated.thumbnail;
    await store.put(updated);
    return { recipe: updated };
  });

  app.delete<{ Params: { id: string } }>("/api/recipes/:id", async (request, reply) => {
    const removed = await store.remove(request.params.id);
    return removed ? reply.code(204).send() : reply.code(404).send({ error: "No such recipe." });
  });

  app.post<{ Params: { id: string } }>("/api/recipes/:id/reset", async (request, reply) => {
    const existing = store.get(request.params.id);
    if (!existing?.import) return reply.code(404).send({ error: "That recipe was not imported, so there is nothing to reset to." });
    const original = existing.import.original;
    // A photo you uploaded is replaced by the imported one.
    for (const file of store.imagesOf(existing)) {
      if (`/recipe-images/${file}` !== original.thumbnail) await store.deleteImage(file);
    }
    const restored: Recipe = { ...structuredClone(original), import: existing.import };
    await store.put(restored);
    return { recipe: restored };
  });

  app.post<{ Params: { id: string } }>("/api/recipes/:id/image", async (request, reply) => {
    const existing = store.get(request.params.id);
    if (!existing) return reply.code(404).send({ error: "No such recipe." });
    const body = request.body;
    const ext = Buffer.isBuffer(body) ? sniffImage(body) : undefined;
    if (!Buffer.isBuffer(body) || !ext) return reply.code(400).send({ error: "That file is not a supported image." });

    const originalThumbnail = existing.import?.original.thumbnail;
    const name = `${existing.id.replace(/[^A-Za-z0-9]/g, "-")}-u${now()}`;
    const thumbnail = await store.saveImage(name, body, ext);
    // Keep the imported photo so the recipe can be reset. An earlier upload is no longer needed.
    for (const file of store.imagesOf(existing)) {
      if (`/recipe-images/${file}` !== originalThumbnail) await store.deleteImage(file);
    }
    const updated: Recipe = { ...existing, thumbnail, editedAt: now() };
    await store.put(updated);
    return { recipe: updated };
  });

  app.post("/api/seed", async (request, reply) => {
    const body = request.body as { recipes?: unknown } | undefined;
    if (!Array.isArray(body?.recipes) || body.recipes.length > 200) return reply.code(400).send({ error: "Expected a list of recipes." });
    const recipes = body.recipes.map(sanitiseRecipe).filter((recipe): recipe is Recipe => recipe !== undefined);
    const added = await store.seed(recipes);
    return { added, recipes: store.list() };
  });

  app.post("/api/import", async (request, reply) => {
    const body = request.body as { urls?: unknown; html?: unknown; overwrite?: unknown } | undefined;
    const urls = Array.isArray(body?.urls) ? body.urls.filter((url): url is string => typeof url === "string" && url.trim() !== "") : [];
    if (urls.length === 0) return reply.code(400).send({ error: "Add at least one recipe link." });
    if (urls.length > MAX_URLS) return reply.code(400).send({ error: `Import up to ${MAX_URLS} links at a time.` });
    const html = typeof body?.html === "string" ? body.html : undefined;
    if (html !== undefined && urls.length !== 1) return reply.code(400).send({ error: "Pasted page source works for one link at a time." });

    const results = [];
    for (const [index, url] of urls.entries()) {
      if (index > 0 && pauseMs > 0) await sleep(pauseMs);
      results.push(await importUrl(url, deps, { html, overwrite: body?.overwrite === true }));
    }
    return { results };
  });

  app.get<{ Params: { file: string } }>("/recipe-images/:file", async (request, reply) => {
    const image = await store.readImage(request.params.file);
    if (!image) return reply.code(404).send();
    const ext = request.params.file.split(".").pop() ?? "";
    return reply
      .header("content-type", IMAGE_TYPES[ext] ?? "application/octet-stream")
      .header("cache-control", "public, max-age=31536000, immutable")
      .header("x-content-type-options", "nosniff")
      .send(image);
  });

  return app;
}

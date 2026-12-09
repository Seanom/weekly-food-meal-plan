import type { ImportResult } from "../importResult";
import type { Recipe } from "../types";

/** The recipe server could not be reached, or refused the request. */
export class RecipeServerError extends Error {
  constructor(
    message: string,
    /** True when the server did not answer at all. */
    readonly unreachable = false,
  ) {
    super(message);
    this.name = "RecipeServerError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new RecipeServerError("The recipe server is not running.", true);
  }
  // Without the server, Vite answers with the app's own page. That is not the server either.
  const isJson = response.headers.get("content-type")?.includes("application/json") ?? false;
  if (response.status === 204) return undefined as T;
  if (!isJson) throw new RecipeServerError("The recipe server is not running.", true);
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new RecipeServerError(body.error ?? `The recipe server answered ${response.status}.`);
  return body;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

const recipePath = (id: string) => `/api/recipes/${encodeURIComponent(id)}`;

export interface ImportOptions {
  /** The page's source, pasted when the site would not let the server fetch it. */
  html?: string;
  overwrite?: boolean;
}

/** The server pages of 25 at most, so a long list is sent in chunks. */
const IMPORT_CHUNK = 10;

export const recipeBox = {
  async list(): Promise<Recipe[]> {
    return (await request<{ recipes: Recipe[] }>("/api/recipes")).recipes;
  },

  /** Offers the built-in cards, and any saved in this browser, to the server. It adds each one once. */
  async seed(recipes: readonly Recipe[]): Promise<Recipe[]> {
    return (await request<{ recipes: Recipe[] }>("/api/seed", json("POST", { recipes }))).recipes;
  },

  async create(recipe: Recipe): Promise<Recipe> {
    return (await request<{ recipe: Recipe }>("/api/recipes", json("POST", { recipe }))).recipe;
  },

  async update(recipe: Recipe): Promise<Recipe> {
    return (await request<{ recipe: Recipe }>(recipePath(recipe.id), json("PUT", { recipe }))).recipe;
  },

  async remove(id: string): Promise<void> {
    await request<void>(recipePath(id), { method: "DELETE" });
  },

  /** Puts an edited import back to how it was imported. */
  async reset(id: string): Promise<Recipe> {
    return (await request<{ recipe: Recipe }>(`${recipePath(id)}/reset`, { method: "POST" })).recipe;
  },

  async uploadImage(id: string, file: Blob): Promise<Recipe> {
    const init = { method: "POST", headers: { "content-type": file.type || "application/octet-stream" }, body: file };
    return (await request<{ recipe: Recipe }>(`${recipePath(id)}/image`, init)).recipe;
  },

  /** Imports each link. Calls `onProgress` after every chunk so a long list can show how far it has got. */
  async importUrls(
    urls: readonly string[],
    options: ImportOptions = {},
    onProgress?: (done: number, total: number) => void,
  ): Promise<ImportResult[]> {
    const results: ImportResult[] = [];
    for (let start = 0; start < urls.length; start += IMPORT_CHUNK) {
      const chunk = urls.slice(start, start + IMPORT_CHUNK);
      const body = await request<{ results: ImportResult[] }>("/api/import", json("POST", { urls: chunk, ...options }));
      results.push(...body.results);
      onProgress?.(results.length, urls.length);
    }
    return results;
  },
};

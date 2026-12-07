import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Recipe } from "../src/types";
import { sanitiseRecipe } from "./validate";

interface StoreFile {
  version: 1;
  /** Ids of the built-in cards already offered, so a card you delete is not added again. */
  seeded: string[];
  recipes: Recipe[];
}

const IMAGE_URL_PREFIX = "/recipe-images/";

/** Recipes and their photos, kept as a JSON file and a folder of images. */
export class RecipeStore {
  private recipes: Recipe[] = [];
  private seeded = new Set<string>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly dir: string) {}

  get imagesDir(): string {
    return path.join(this.dir, "images");
  }

  private get file(): string {
    return path.join(this.dir, "recipes.json");
  }

  async init(): Promise<void> {
    await mkdir(this.imagesDir, { recursive: true });
    try {
      const parsed = JSON.parse(await readFile(this.file, "utf8")) as Partial<StoreFile>;
      this.recipes = (Array.isArray(parsed.recipes) ? parsed.recipes : [])
        .map(sanitiseRecipe)
        .filter((recipe): recipe is Recipe => recipe !== undefined);
      this.seeded = new Set(Array.isArray(parsed.seeded) ? parsed.seeded.filter((id) => typeof id === "string") : []);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  list(): Recipe[] {
    return structuredClone(this.recipes);
  }

  get(id: string): Recipe | undefined {
    const found = this.recipes.find((recipe) => recipe.id === id);
    return found ? structuredClone(found) : undefined;
  }

  /** Saves writes one at a time, and swaps the file in whole so a crash cannot leave half a file. */
  private persist(): Promise<void> {
    const snapshot: StoreFile = { version: 1, seeded: [...this.seeded], recipes: this.recipes };
    const run = async () => {
      const temp = `${this.file}.${randomBytes(4).toString("hex")}.tmp`;
      await writeFile(temp, JSON.stringify(snapshot, null, 2));
      await rename(temp, this.file);
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Replaces the recipe with the same id, or adds it at the top. */
  async put(recipe: Recipe): Promise<void> {
    const copy = structuredClone(recipe);
    const index = this.recipes.findIndex((existing) => existing.id === recipe.id);
    if (index === -1) this.recipes.unshift(copy);
    else this.recipes[index] = copy;
    await this.persist();
  }

  async remove(id: string): Promise<boolean> {
    const existing = this.recipes.find((recipe) => recipe.id === id);
    if (!existing) return false;
    this.recipes = this.recipes.filter((recipe) => recipe.id !== id);
    await this.persist();
    for (const file of this.imagesOf(existing)) await this.deleteImage(file);
    return true;
  }

  /** Adds cards that were never offered before. Returns how many were added. */
  async seed(recipes: Recipe[]): Promise<number> {
    let added = 0;
    for (const recipe of recipes) {
      if (this.seeded.has(recipe.id)) continue;
      this.seeded.add(recipe.id);
      if (this.recipes.some((existing) => existing.id === recipe.id)) continue;
      this.recipes.push(structuredClone(recipe));
      added++;
    }
    await this.persist();
    return added;
  }

  /** Stores a photo and returns the path it is served from. */
  async saveImage(name: string, body: Buffer, ext: string): Promise<string> {
    const file = `${name}.${ext}`;
    await writeFile(path.join(this.imagesDir, file), body);
    return `${IMAGE_URL_PREFIX}${file}`;
  }

  async readImage(file: string): Promise<Buffer | undefined> {
    if (!/^[A-Za-z0-9._-]+$/.test(file)) return undefined;
    try {
      return await readFile(path.join(this.imagesDir, file));
    } catch {
      return undefined;
    }
  }

  async deleteImage(file: string): Promise<void> {
    if (!/^[A-Za-z0-9._-]+$/.test(file)) return;
    await rm(path.join(this.imagesDir, file), { force: true });
  }

  /** The local photo files a recipe uses, from its current and its original photo. */
  imagesOf(recipe: Recipe): string[] {
    const paths = [recipe.thumbnail, recipe.import?.original.thumbnail];
    return [...new Set(paths)]
      .filter((value): value is string => typeof value === "string" && value.startsWith(IMAGE_URL_PREFIX))
      .map((value) => value.slice(IMAGE_URL_PREFIX.length));
  }
}

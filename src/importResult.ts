import type { Recipe } from "./types";

/** A link on a listing page that probably leads to one recipe. */
export interface ImportCandidate {
  url: string;
  title?: string;
}

/** What happened to one address in an import. */
export type ImportResult =
  | { url: string; status: "imported"; recipe: Recipe; warnings: string[] }
  | { url: string; status: "exists"; recipe: Recipe }
  | { url: string; status: "candidates"; candidates: ImportCandidate[] }
  | { url: string; status: "error"; error: string; canPasteHtml: boolean };

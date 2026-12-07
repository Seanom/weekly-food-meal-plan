import { useState, type FormEvent } from "react";
import { recipeBox, RecipeServerError } from "../api/recipeBox";
import type { ImportCandidate, ImportResult } from "../importResult";

interface ImportPanelProps {
  /** Called after recipes were saved, so the recipe box can reload. */
  onImported: () => void;
}

function describe(error: unknown): string {
  return error instanceof RecipeServerError ? error.message : "Something went wrong while importing.";
}

/** The links in a box of text, one per line. Anything that is not a web address is dropped. */
function linksIn(text: string): string[] {
  const links = text
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => /^https?:\/\//i.test(part));
  return [...new Set(links)];
}

/**
 * Imports recipes from links. A link to one recipe is saved straight away. A link to
 * a list of recipes shows the recipes on it, to choose from. A site that refuses to be
 * read can be imported by pasting the page's source instead.
 */
export function ImportPanel({ onImported }: ImportPanelProps) {
  const [results, setResults] = useState<ImportResult[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [pasted, setPasted] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [failure, setFailure] = useState<string>();

  const busy = progress !== undefined;

  /** Imports, then replaces any earlier result for the same link, and keeps the rest. */
  const run = async (urls: string[], options: { html?: string; overwrite?: boolean } = {}) => {
    if (urls.length === 0) return;
    setFailure(undefined);
    setProgress({ done: 0, total: urls.length });
    try {
      const fresh = await recipeBox.importUrls(urls, options, (done, total) => setProgress({ done, total }));
      setResults((current) => [
        ...current.filter((entry) => !fresh.some((result) => result.url === entry.url)),
        ...fresh,
      ]);
      if (fresh.some((entry) => entry.status === "imported")) onImported();
    } catch (error) {
      setFailure(describe(error));
    } finally {
      setProgress(undefined);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("urls") ?? "");
    const urls = linksIn(text);
    if (urls.length === 0) {
      setFailure("Paste at least one link that starts with http:// or https://.");
      return;
    }
    void run(urls);
  };

  const toggle = (url: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });

  const setAll = (candidates: ImportCandidate[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const { url } of candidates) {
        if (on) next.add(url);
        else next.delete(url);
      }
      return next;
    });

  const importSelected = (candidates: ImportCandidate[]) =>
    void run(candidates.map(({ url }) => url).filter((url) => selected.has(url)));

  return (
    <div>
      <form className="box-form" onSubmit={submit} aria-label="Import recipes from links">
        <label>
          Recipe links, one per line
          <textarea
            name="urls"
            rows={4}
            placeholder={"https://groceries.morrisons.com/recipes/tabbouleh/33885\nhttps://www.hellofresh.co.uk/recipes/…"}
          />
        </label>
        <p className="filter-note">
          Works with HelloFresh, Gousto, Morrisons, Tesco and most recipe sites. Paste the link to a list of
          recipes, such as https://groceries.morrisons.com/recipes, to choose which ones to import.
        </p>
        <div className="box-actions">
          <button type="submit" disabled={busy}>
            {progress ? `Importing ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : "Import"}
          </button>
        </div>
        {failure && (
          <p className="box-form-error" role="alert">
            {failure}
          </p>
        )}
      </form>

      {results.length > 0 && (
        <ul className="import-results" aria-label="Import results">
          {results.map((result) => (
            <li key={`${result.status}:${result.url}`} className="import-result" data-status={result.status}>
              {result.status === "imported" && (
                <>
                  <strong>Imported: {result.recipe.name}</strong>
                  {result.warnings.length > 0 && (
                    <ul aria-label={`Things to check for ${result.recipe.name}`}>
                      {result.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {result.status === "exists" && (
                <>
                  <span>Already in your recipe box: {result.recipe.name}. </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run([result.url], { overwrite: true })}
                    aria-label={`Import ${result.recipe.name} again`}
                  >
                    Import again
                  </button>
                </>
              )}

              {result.status === "candidates" && (
                <>
                  <strong>
                    Found {result.candidates.length} recipes on {new URL(result.url).hostname}
                  </strong>
                  <div className="box-actions">
                    <button type="button" onClick={() => setAll(result.candidates, true)}>
                      Select all
                    </button>
                    <button type="button" onClick={() => setAll(result.candidates, false)}>
                      Select none
                    </button>
                  </div>
                  <ul className="import-candidates" aria-label="Recipes found">
                    {result.candidates.map((candidate) => (
                      <li key={candidate.url}>
                        <label>
                          <input
                            type="checkbox"
                            checked={selected.has(candidate.url)}
                            onChange={() => toggle(candidate.url)}
                          />
                          {candidate.title ?? candidate.url}
                        </label>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={busy || !result.candidates.some(({ url }) => selected.has(url))}
                    onClick={() => importSelected(result.candidates)}
                  >
                    Import selected ({result.candidates.filter(({ url }) => selected.has(url)).length})
                  </button>
                </>
              )}

              {result.status === "error" && (
                <>
                  <strong>Could not import {result.url}</strong>
                  <p>{result.error}</p>
                  {result.canPasteHtml && (
                    <details className="import-paste">
                      <summary>Paste the page source instead</summary>
                      <label>
                        Page source
                        <textarea
                          rows={5}
                          value={pasted[result.url] ?? ""}
                          onChange={(event) => setPasted((current) => ({ ...current, [result.url]: event.target.value }))}
                          placeholder="In your browser, open the recipe, choose View Page Source, copy it all and paste it here."
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy || !(pasted[result.url] ?? "").trim()}
                        onClick={() => void run([result.url], { html: pasted[result.url] })}
                      >
                        Import pasted page
                      </button>
                    </details>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

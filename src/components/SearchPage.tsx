import { useRef, useState, type FormEvent } from "react";
import {
  browseKind,
  isBrowsableKind,
  matchesKind,
  searchRecipes,
  type RecipeKind,
} from "../api/mealdb";
import type { DayName, Recipe } from "../types";
import type { WeekSlot } from "../thisWeek";
import { AddToDay } from "./AddToDay";
import { recipeBadge } from "../brand";
import { MealImage } from "./MealImage";
import { RecipeDetails } from "./RecipeDetails";
import { RecipeMeta } from "./RecipeMeta";

interface SearchPageProps {
  scale: number;
  favouriteIds: ReadonlySet<string>;
  onToggleFavourite: (recipe: Recipe) => void;
  /** True when a recipe contains an ingredient the user has excluded. */
  isExcluded: (recipe: Recipe) => boolean;
  /** Puts a recipe in a day's main or side slot on the This week tab. */
  onAddToDay: (recipe: Recipe, day: DayName, slot: WeekSlot) => void;
}

type SearchState = "idle" | "loading" | "error" | "done";

const KINDS: { value: RecipeKind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "main", label: "Mains" },
  { value: "starter", label: "Starters" },
  { value: "side", label: "Sides" },
  { value: "dessert", label: "Desserts" },
];

const IDEAS = ["burger", "curry", "tacos", "stew", "pie", "roast"];

function kindLabel(kind: RecipeKind): string {
  return KINDS.find((k) => k.value === kind)?.label ?? "All";
}

/** A search needs a term, unless the kind can be browsed (starters, sides, desserts). */
function canSearch(term: string, kind: RecipeKind): boolean {
  return term.trim() !== "" || isBrowsableKind(kind);
}

export function SearchPage({
  scale,
  favouriteIds,
  onToggleFavourite,
  isExcluded,
  onAddToDay,
}: SearchPageProps) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<RecipeKind>("all");
  const [searched, setSearched] = useState({ term: "", kind: "all" as RecipeKind });
  const [results, setResults] = useState<Recipe[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<SearchState>("idle");
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const runSearch = async (raw: string, searchKind: RecipeKind) => {
    const term = raw.trim();
    if (!canSearch(term, searchKind)) return;
    const id = ++requestId.current;
    setSearched({ term, kind: searchKind });
    setState("loading");
    setError(null);
    try {
      let found: Recipe[];
      let foundTotal: number;
      if (term === "" && isBrowsableKind(searchKind)) {
        ({ recipes: found, total: foundTotal } = await browseKind(searchKind));
      } else {
        found = (await searchRecipes(term)).filter((r) => matchesKind(r, searchKind));
        foundTotal = found.length;
      }
      if (id !== requestId.current) return; // a newer search replaced this one
      setResults(found);
      setTotal(foundTotal);
      setState("done");
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err instanceof Error ? err.message : "Search failed");
      setState("error");
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runSearch(query, kind);
  };

  const handleKindChange = (next: RecipeKind) => {
    setKind(next);
    // Re-run straight away if there is something to search for (results are cached).
    if (canSearch(query, next) && (query.trim() !== "" || state !== "idle")) {
      void runSearch(query, next);
    }
  };

  const label = kindLabel(searched.kind).toLowerCase();
  const isBrowse = searched.term === "";

  return (
    <section aria-label="Recipe search" className="search-page">
      <form role="search" onSubmit={handleSubmit} className="search-form">
        <div className="search-row">
          <div className="search-field">
            <label htmlFor="recipe-search">Search recipes</label>
            <input
              id="recipe-search"
              type="search"
              value={query}
              placeholder={
                isBrowsableKind(kind)
                  ? `Leave blank to browse ${kindLabel(kind).toLowerCase()}`
                  : 'e.g. "burgers" for a themed night'
              }
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="search-field search-kind">
            <label htmlFor="recipe-kind">Category</label>
            <select
              id="recipe-kind"
              value={kind}
              onChange={(e) => handleKindChange(e.target.value as RecipeKind)}
            >
              {KINDS.map(({ value, label: text }) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={!canSearch(query, kind) || state === "loading"}>
            Search
          </button>
        </div>
      </form>

      <p className="search-ideas">
        Ideas:{" "}
        {IDEAS.map((idea) => (
          <button
            key={idea}
            type="button"
            className="idea"
            onClick={() => {
              setQuery(idea);
              void runSearch(idea, kind);
            }}
          >
            {idea}
          </button>
        ))}
      </p>

      {state === "loading" && <p role="status">Searching…</p>}
      {state === "error" && (
        <p role="alert" className="error">
          Search failed: {error}
        </p>
      )}
      {state === "done" && results.length === 0 && (
        <p role="status">
          No {searched.kind === "all" ? "recipes" : label} found
          {isBrowse ? "" : ` for "${searched.term}"`}.
          {searched.kind !== "all" && !isBrowse && " Try the All category."}
        </p>
      )}
      {state === "done" && results.length > 0 && (
        <>
          <p role="status" className="filter-note">
            {isBrowse
              ? `Showing ${results.length} of ${total} ${label}. Add a search term to narrow it down.`
              : `${results.length} ${results.length === 1 ? "recipe" : "recipes"} for "${searched.term}"${
                  searched.kind === "all" ? "" : ` in ${label}`
                }`}
          </p>
          <div className="week-grid">
            {results.map((recipe) => (
              <article key={recipe.id} className="day-card favourite-card">
                {recipe.thumbnail && (
                  <MealImage
                    src={recipe.thumbnail}
                    alt={recipe.name}
                    className="meal-image"
                    badge={recipeBadge(recipe)}
                  />
                )}
                <h2>{recipe.name}</h2>
                <RecipeMeta recipe={recipe} />
                {isExcluded(recipe) && (
                  <p className="excluded-warning">Contains an excluded ingredient</p>
                )}
                <button
                  type="button"
                  className="favourite-button"
                  aria-pressed={favouriteIds.has(recipe.id)}
                  aria-label={`Save ${recipe.name} to favourites`}
                  onClick={() => onToggleFavourite(recipe)}
                >
                  {favouriteIds.has(recipe.id) ? "♥ Saved" : "♡ Save"}
                </button>
                <AddToDay recipe={recipe} onAdd={(day, slot) => onAddToDay(recipe, day, slot)} />
                <details className="recipe">
                  <summary>View recipe</summary>
                  <RecipeDetails recipe={recipe} scale={scale} showImage={false} />
                </details>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

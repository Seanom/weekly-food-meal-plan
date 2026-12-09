import { useCallback, useEffect, useRef, useState } from "react";
import { recipeBox, RecipeServerError } from "../api/recipeBox";
import { recipeBadge } from "../brand";
import {
  BUILT_IN_RECIPES,
  clearBoxRecipes,
  listBoxRecipes,
  loadBoxRecipes,
  saveBoxRecipes,
} from "../boxRecipes";
import { DAYS, type DayName, type Recipe } from "../types";
import type { WeekSlot } from "../thisWeek";
import { AddToDay } from "./AddToDay";
import { ImportPanel } from "./ImportPanel";
import { MealImage } from "./MealImage";
import { RecipeDetails } from "./RecipeDetails";
import { RecipeForm } from "./RecipeForm";
import { RecipeMeta } from "./RecipeMeta";

interface BoxRecipesProps {
  scale: number;
  favouriteIds: ReadonlySet<string>;
  onToggleFavourite: (recipe: Recipe) => void;
  isExcluded: (recipe: Recipe) => boolean;
  onAddToDay: (recipe: Recipe, day: DayName, slot: WeekSlot) => void;
  /** Called with the saved recipes whenever they load or change, so copies elsewhere can be kept up to date. */
  onRecipesChange?: (recipes: Recipe[]) => void;
}

/** Sunday is 0 in JavaScript. The week list starts on Monday. */
function todayName(now = new Date()): DayName {
  return DAYS[(now.getDay() + 6) % 7];
}

/** "checking" shows the built-in cards until the recipe server answers. "offline" keeps the old behaviour. */
type Mode = "checking" | "server" | "offline";
type Panel = "none" | "import" | "add";

function describe(error: unknown): string {
  return error instanceof RecipeServerError ? error.message : "Something went wrong.";
}

/**
 * HelloFresh, Gousto, Morrisons, Tesco and other site recipes. They are imported from a
 * link by the recipe server, saved on this computer with their photos, and can be edited.
 * Without the server, only the built-in cards and cards typed in are available.
 */
export function BoxRecipes({
  scale,
  favouriteIds,
  onToggleFavourite,
  isExcluded,
  onAddToDay,
  onRecipesChange,
}: BoxRecipesProps) {
  const [mode, setMode] = useState<Mode>("checking");
  const [stored, setStored] = useState<Recipe[]>([]);
  const [legacy, setLegacy] = useState<Recipe[]>(() => loadBoxRecipes());
  const [panel, setPanel] = useState<Panel>("none");
  const [editingId, setEditingId] = useState<string>();
  const [problem, setProblem] = useState<string>();

  const recipes = mode === "server" ? stored : listBoxRecipes(legacy);
  const editing = editingId === undefined ? undefined : stored.find((recipe) => recipe.id === editingId);
  const serverMode = mode === "server";

  const onChange = useRef(onRecipesChange);
  onChange.current = onRecipesChange;

  // Hand any cards saved in this browser to the server, once. It also adds the built-in cards the first time.
  useEffect(() => {
    let live = true;
    recipeBox
      .seed([...BUILT_IN_RECIPES, ...loadBoxRecipes()])
      .then((list) => {
        clearBoxRecipes();
        if (!live) return;
        setLegacy([]);
        setStored(list);
        setMode("server");
      })
      .catch(() => {
        if (live) setMode("offline");
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (mode === "server") onChange.current?.(stored);
  }, [mode, stored]);

  const reload = useCallback(async () => {
    try {
      setStored(await recipeBox.list());
    } catch (error) {
      setProblem(describe(error));
    }
  }, []);

  const replaceStored = (recipe: Recipe) =>
    setStored((current) => current.map((item) => (item.id === recipe.id ? recipe : item)));

  const addTypedRecipe = async (recipe: Recipe): Promise<string | void> => {
    if (serverMode) {
      try {
        const created = await recipeBox.create(recipe);
        setStored((current) => [created, ...current]);
      } catch (error) {
        return describe(error);
      }
    } else {
      const next = [recipe, ...legacy];
      setLegacy(next);
      saveBoxRecipes(next);
    }
    setPanel("none");
  };

  const saveEdit = async (recipe: Recipe, photo: File | undefined): Promise<string | void> => {
    try {
      let saved = await recipeBox.update(recipe);
      if (photo) saved = await recipeBox.uploadImage(saved.id, photo);
      replaceStored(saved);
      setEditingId(undefined);
    } catch (error) {
      return describe(error);
    }
  };

  const reset = async (recipe: Recipe) => {
    try {
      replaceStored(await recipeBox.reset(recipe.id));
      setEditingId(undefined);
    } catch (error) {
      setProblem(describe(error));
    }
  };

  const remove = async (recipe: Recipe) => {
    setProblem(undefined);
    if (!serverMode) {
      const next = legacy.filter((item) => item.id !== recipe.id);
      setLegacy(next);
      saveBoxRecipes(next);
      return;
    }
    try {
      await recipeBox.remove(recipe.id);
      setStored((current) => current.filter((item) => item.id !== recipe.id));
      if (editingId === recipe.id) setEditingId(undefined);
    } catch (error) {
      setProblem(describe(error));
    }
  };

  const canRemove = (recipe: Recipe) => serverMode || recipe.id.startsWith("box:");

  return (
    <section aria-label="Recipe box" className="box-recipes">
      <h2>Recipe box</h2>
      <p className="filter-note">
        Recipes from HelloFresh, Gousto, Morrisons, Tesco and other sites. Amounts are written for the servings on
        the card, then scaled with People. Set People to 2 to match a 2-person HelloFresh column.
        {serverMode && " Imported recipes are saved on this computer, with their photos, and you can edit them."}
      </p>
      {mode === "offline" && (
        <p className="box-notice" role="status">
          The recipe server is not running, so links cannot be imported and recipes cannot be edited. Start the app
          with <code>npm run dev</code> to turn them on. Built-in cards and cards you type in still work.
        </p>
      )}
      {problem && (
        <p className="box-form-error" role="alert">
          {problem}
        </p>
      )}

      {editing && (
        <RecipeForm
          key={`${editing.id}:${editing.editedAt ?? 0}`}
          recipe={editing}
          canChangePhoto={serverMode}
          onSave={saveEdit}
          onCancel={() => setEditingId(undefined)}
          onReset={editing.import ? () => void reset(editing) : undefined}
        />
      )}

      <div className="week-grid">
        {recipes.map((recipe) => (
          <article key={recipe.id} className="day-card favourite-card">
            {recipe.thumbnail && (
              <MealImage
                src={recipe.thumbnail}
                alt={recipe.name}
                className="meal-image"
                badge={recipeBadge(recipe)}
              />
            )}
            <h3>{recipe.name}</h3>
            <RecipeMeta recipe={recipe} />
            {isExcluded(recipe) && <p className="excluded-warning">Contains an excluded ingredient</p>}
            <button
              type="button"
              className="favourite-button"
              aria-pressed={favouriteIds.has(recipe.id)}
              aria-label={`Save ${recipe.name} to favourites`}
              onClick={() => onToggleFavourite(recipe)}
            >
              {favouriteIds.has(recipe.id) ? "♥ Saved" : "♡ Save"}
            </button>
            <AddToDay
              recipe={recipe}
              defaultDay={todayName()}
              onAdd={(day, slot) => onAddToDay(recipe, day, slot)}
            />
            <details className="recipe">
              <summary>View recipe</summary>
              <RecipeDetails recipe={recipe} scale={scale} showImage={false} />
            </details>
            {serverMode && (
              <button
                type="button"
                aria-label={`Edit ${recipe.name}`}
                onClick={() => {
                  setPanel("none");
                  setEditingId(recipe.id);
                }}
              >
                Edit
              </button>
            )}
            {canRemove(recipe) && (
              <button type="button" aria-label={`Remove ${recipe.name}`} onClick={() => void remove(recipe)}>
                Remove
              </button>
            )}
          </article>
        ))}
      </div>

      <div className="box-actions">
        {serverMode && (
          <button
            type="button"
            onClick={() => setPanel((current) => (current === "import" ? "none" : "import"))}
            aria-expanded={panel === "import"}
          >
            {panel === "import" ? "Close import" : "Import from links"}
          </button>
        )}
        <button
          type="button"
          onClick={() => setPanel((current) => (current === "add" ? "none" : "add"))}
          aria-expanded={panel === "add"}
        >
          {panel === "add" ? "Close form" : "Add a recipe manually"}
        </button>
      </div>

      {panel === "import" && serverMode && <ImportPanel onImported={() => void reload()} />}
      {panel === "add" && (
        <RecipeForm canChangePhoto={false} onSave={addTypedRecipe} onCancel={() => setPanel("none")} />
      )}
    </section>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchRecipePools } from "./api/mealdb";
import { WeekGrid, type SwapTarget } from "./components/WeekGrid";
import { ShoppingList } from "./components/ShoppingList";
import { FavouritesList } from "./components/FavouritesList";
import { SearchPage } from "./components/SearchPage";
import { BoxRecipes } from "./components/BoxRecipes";
import { PlannerPage } from "./components/PlannerPage";
import { PrintRecipeCards } from "./components/PrintRecipeCards";
import { TagInput } from "./components/TagInput";
import { loadFavourites, saveFavourites, toggleFavourite } from "./favourites";
import { syncFavourites, syncWeek } from "./syncRecipes";
import { buildExclusionMatcher } from "./planner/exclusions";
import {
  buildShoppingList,
  generateSidePlan,
  generateWeekPlan,
  regenerateSide,
  regenerateSlot,
  replaceExcluded,
  replaceExcludedSides,
} from "./planner/planner";
import { buildPackShoppingList, type PriceOverrides } from "./planner/shop";
import {
  loadPriceOverrides,
  savePriceOverrides,
  setPriceOverride,
} from "./planner/priceOverrides";
import {
  addToDay,
  copyInWeek,
  countFilled,
  emptyWeek,
  fillEmptySlots,
  loadThisWeek,
  moveInWeek,
  removeFromDay,
  saveThisWeek,
  type SlotRef,
  type ThisWeek,
  type WeekSlot,
} from "./thisWeek";
import { DAYS, type DayName, type MealSlot, type Recipe, type SidePlan, type WeekPlan } from "./types";

type Status = "loading" | "ready" | "error";
type View = "week" | "suggested" | "favourites" | "planner" | "search" | "box";

/** Recipes from TheMealDB don't list servings; we assume they serve about 5. */
const BASE_SERVINGS = 5;
const MAX_PEOPLE = 20;

/** This is a dinner plan: one main per day. */
const PLAN_SLOTS: MealSlot[] = ["dinner"];

const EXCLUDED_STORAGE_KEY = "meal-plan:excluded-ingredients";

function loadExcluded(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(EXCLUDED_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string") : [];
  } catch {
    return [];
  }
}

function saveExcluded(tags: string[]): void {
  try {
    localStorage.setItem(EXCLUDED_STORAGE_KEY, JSON.stringify(tags));
  } catch {
    // Storage unavailable: exclusions just won't persist between visits.
  }
}

function describePlanError(err: unknown, hasExclusions: boolean): string {
  const message = err instanceof Error ? err.message : "Could not build plan";
  return hasExclusions ? `${message} (try removing an exclusion)` : message;
}

export default function App() {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [pool, setPool] = useState<Recipe[]>([]);
  const [sides, setSides] = useState<Recipe[]>([]);
  const [plan, setPlan] = useState<WeekPlan | null>(null);
  const [sidePlan, setSidePlan] = useState<SidePlan>({});
  const [people, setPeople] = useState(BASE_SERVINGS);
  const [peopleText, setPeopleText] = useState(String(BASE_SERVINGS));
  const [excluded, setExcluded] = useState<string[]>(loadExcluded);
  const excludedRef = useRef(excluded);
  /** The week you build yourself, from Search and the Planner. */
  const [thisWeek, setThisWeek] = useState<ThisWeek>(loadThisWeek);
  const [view, setView] = useState<View>(() =>
    countFilled(loadThisWeek()) > 0 ? "week" : "suggested",
  );
  const [favourites, setFavourites] = useState(loadFavourites);
  const favouriteIds = useMemo(
    () => new Set(favourites.map((f) => f.recipe.id)),
    [favourites],
  );
  const [priceOverrides, setPriceOverrides] = useState<PriceOverrides>(loadPriceOverrides);
  /** Shopping list items ticked off. Kept here so they survive switching tabs. */
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  /** Same again for the This week shopping list. */
  const [weekTicked, setWeekTicked] = useState<ReadonlySet<string>>(new Set());
  const [weekError, setWeekError] = useState<string | null>(null);
  /** True while the "Clear this week?" question is showing. */
  const [confirmingClear, setConfirmingClear] = useState(false);
  const scale = people / BASE_SERVINGS;
  const weekFilled = countFilled(thisWeek);
  const weekEmpty = DAYS.length * 2 - weekFilled;
  const weekShop = useMemo(
    () =>
      weekFilled > 0
        ? buildPackShoppingList(thisWeek.plan, scale, thisWeek.sides, priceOverrides)
        : null,
    [thisWeek, weekFilled, scale, priceOverrides],
  );
  const shop = useMemo(
    () => (plan ? buildPackShoppingList(plan, scale, sidePlan, priceOverrides) : null),
    [plan, scale, sidePlan, priceOverrides],
  );

  const isExcluded = useMemo(() => buildExclusionMatcher(excluded), [excluded]);
  const allowedPool = useMemo(() => pool.filter((r) => !isExcluded(r)), [pool, isExcluded]);
  const allowedSides = useMemo(() => sides.filter((r) => !isExcluded(r)), [sides, isExcluded]);
  const hiddenCount = pool.length - allowedPool.length;

  const load = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const { mains, sides: sidePool } = await fetchRecipePools();
      setPool(mains);
      setSides(sidePool);
      const matcher = buildExclusionMatcher(excludedRef.current);
      setSidePlan(generateSidePlan(sidePool.filter((r) => !matcher(r))));
      try {
        setPlan(generateWeekPlan(mains.filter((r) => !matcher(r)), PLAN_SLOTS));
      } catch (err) {
        setPlan(null);
        setError(describePlanError(err, excludedRef.current.length > 0));
      }
      setStatus("ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Swaps a day's main, its side, or both. Whatever can't be swapped is left as is. */
  const handleSwap = (day: DayName, slot: MealSlot, target: SwapTarget) => {
    if (!plan) return;
    let nextPlan = plan;
    let nextSides = sidePlan;
    const errors: string[] = [];
    if (target !== "side") {
      try {
        nextPlan = regenerateSlot(plan, day, slot, allowedPool);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : "Could not swap meal");
      }
    }
    if (target !== "main") {
      try {
        nextSides = regenerateSide(sidePlan, day, allowedSides);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : "Could not swap side");
      }
    }
    if (nextPlan === plan && nextSides === sidePlan) {
      setError(errors[0] ?? null);
      return;
    }
    setPlan(nextPlan);
    setSidePlan(nextSides);
    setError(null);
  };

  const toggleIn = (key: string) => (current: ReadonlySet<string>) => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  };
  const handleToggleTicked = (key: string) => setTicked(toggleIn(key));
  const handleToggleWeekTicked = (key: string) => setWeekTicked(toggleIn(key));

  const handleRegenerateWeek = () => {
    if (pool.length === 0) return;
    try {
      setPlan(generateWeekPlan(allowedPool, PLAN_SLOTS));
      setSidePlan(generateSidePlan(allowedSides));
      setTicked(new Set());
      setError(null);
    } catch (err) {
      setError(describePlanError(err, excluded.length > 0));
    }
  };

  /** Only meals that now contain an excluded ingredient are swapped out. */
  const handleExcludedChange = (next: string[]) => {
    setExcluded(next);
    excludedRef.current = next;
    saveExcluded(next);
    if (status !== "ready") return;
    const matcher = buildExclusionMatcher(next);
    setSidePlan((current) => replaceExcludedSides(current, sides, matcher));
    try {
      setPlan(
        plan
          ? replaceExcluded(plan, pool, matcher)
          : generateWeekPlan(pool.filter((r) => !matcher(r)), PLAN_SLOTS),
      );
      setError(null);
    } catch (err) {
      setError(describePlanError(err, next.length > 0));
    }
  };

  useEffect(() => {
    saveFavourites(favourites);
  }, [favourites]);

  /** Edits made in the recipe box reach the copies in favourites and this week. */
  const handleBoxRecipesChange = useCallback((recipes: Recipe[]) => {
    setFavourites((current) => syncFavourites(current, recipes));
    setThisWeek((current) => syncWeek(current, recipes));
  }, []);

  const handleToggleFavourite = (recipe: Recipe) =>
    setFavourites((current) => toggleFavourite(current, recipe));

  const handlePriceChange = (key: string, price: number | null) => {
    const next = setPriceOverride(priceOverrides, key, price);
    setPriceOverrides(next);
    savePriceOverrides(next);
  };

  useEffect(() => {
    saveThisWeek(thisWeek);
  }, [thisWeek]);

  /** Ticks belong to a shopping list that has changed, so they start again. */
  const changeWeek = (next: ThisWeek) => {
    setThisWeek(next);
    setWeekTicked(new Set());
  };

  const handleAddToDay = (recipe: Recipe, day: DayName, slot: WeekSlot) =>
    changeWeek(addToDay(thisWeek, day, recipe, slot));

  const handleRemoveFromWeek = (day: DayName, slot: WeekSlot) =>
    changeWeek(removeFromDay(thisWeek, day, slot));

  /** Moving a dish keeps the same ingredients, so ticks on the shopping list stay. */
  const handleMove = (from: SlotRef, to: SlotRef) =>
    setThisWeek((current) => moveInWeek(current, from, to));

  /** Copying adds a dish, so the shopping list changes and ticks start again. */
  const handleCopy = (from: SlotRef, to: SlotRef) => changeWeek(copyInWeek(thisWeek, from, to));

  const handleClearWeek = () => {
    changeWeek(emptyWeek());
    setConfirmingClear(false);
  };

  /** Fills the empty days of This week with a random week. Dishes already chosen are kept. */
  const handleShuffleWeek = () => {
    if (pool.length === 0) return;
    try {
      const menu = generateWeekPlan(allowedPool, PLAN_SLOTS);
      changeWeek(fillEmptySlots(thisWeek, menu, generateSidePlan(allowedSides)));
      setWeekError(null);
    } catch (err) {
      setWeekError(describePlanError(err, excluded.length > 0));
    }
  };

  /** Takes a menu from the Planner into the empty days of This week. */
  const handleFillWeek = (menu: WeekPlan, menuSides: SidePlan) => {
    changeWeek(fillEmptySlots(thisWeek, menu, menuSides));
    setView("week");
  };

  const handlePeopleChange = (value: string) => {
    setPeopleText(value);
    const n = parseInt(value, 10);
    if (Number.isFinite(n) && n >= 1) setPeople(Math.min(n, MAX_PEOPLE));
  };

  return (
    <main className="app">
      <header className="app-header">
        <h1>Weekly Food Meal Plan</h1>
        <div className="actions">
          <label
            className="people"
            title={`Recipes are written for about ${BASE_SERVINGS} people`}
          >
            People
            <input
              type="number"
              min={1}
              max={MAX_PEOPLE}
              value={peopleText}
              onChange={(e) => handlePeopleChange(e.target.value)}
              onBlur={() => setPeopleText(String(people))}
            />
          </label>
          <button
            type="button"
            onClick={handleRegenerateWeek}
            disabled={status !== "ready" || view !== "suggested"}
          >
            New week
          </button>
        </div>
      </header>

      <nav aria-label="View" className="view-tabs">
        <button type="button" aria-pressed={view === "week"} onClick={() => setView("week")}>
          This week
        </button>
        <button
          type="button"
          aria-pressed={view === "suggested"}
          onClick={() => setView("suggested")}
        >
          Suggested
        </button>
        <button
          type="button"
          aria-pressed={view === "favourites"}
          onClick={() => setView("favourites")}
        >
          Favourites ({favourites.length})
        </button>
        <button type="button" aria-pressed={view === "planner"} onClick={() => setView("planner")}>
          Planner
        </button>
        <button type="button" aria-pressed={view === "search"} onClick={() => setView("search")}>
          Search
        </button>
        <button type="button" aria-pressed={view === "box"} onClick={() => setView("box")}>
          Recipe box
        </button>
      </nav>

      {view === "favourites" && (
        <FavouritesList
          favourites={favourites}
          scale={scale}
          onRemove={handleToggleFavourite}
          onAddToDay={handleAddToDay}
        />
      )}

      {view === "week" && (
        <>
          <div className="week-toolbar">
            <div>
              <p>
                {weekFilled === 0
                  ? "Nothing planned yet. Shuffle a week, add dishes from Search, or fill the week from the Planner."
                  : `${weekFilled} of ${DAYS.length * 2} slots planned.`}
              </p>
              {weekFilled > 0 && (
                <p className="drag-hint">
                  Drag a main or a side onto another day to move it, or use Move or copy on each dish.
                  Moving onto a planned dish swaps them. Copying replaces it.
                </p>
              )}
            </div>
            <div className="week-buttons">
              <button
                type="button"
                onClick={handleShuffleWeek}
                disabled={status !== "ready" || pool.length === 0 || weekEmpty === 0}
              >
                Shuffle empty days
              </button>
              <button type="button" onClick={() => window.print()} disabled={weekFilled === 0}>
                Print list and recipes
              </button>
              {confirmingClear ? (
                <span className="confirm-clear" role="group" aria-label="Confirm clear week">
                  <span>Clear all {weekFilled} planned dishes?</span>
                  <button type="button" className="danger" onClick={handleClearWeek}>
                    Confirm clear
                  </button>
                  <button type="button" onClick={() => setConfirmingClear(false)}>
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingClear(true)}
                  disabled={weekFilled === 0}
                >
                  Clear week
                </button>
              )}
            </div>
          </div>
          {weekError && (
            <p role="alert" className="error">
              {weekError}
            </p>
          )}
          <div className="layout">
            <WeekGrid
              plan={thisWeek.plan}
              sidePlan={thisWeek.sides}
              showEmpty
              scale={scale}
              onRemove={handleRemoveFromWeek}
              onMove={handleMove}
              onCopy={handleCopy}
              favouriteIds={favouriteIds}
              onToggleFavourite={handleToggleFavourite}
            />
            {weekShop && (
              <ShoppingList
                items={buildShoppingList(thisWeek.plan, scale, thisWeek.sides)}
                shop={weekShop}
                ticked={weekTicked}
                onToggle={handleToggleWeekTicked}
                onClearTicks={() => setWeekTicked(new Set())}
              />
            )}
          </div>
          <PrintRecipeCards week={thisWeek} scale={scale} people={people} />
        </>
      )}

      {view === "suggested" && (
        <>
          <section aria-label="Ingredient filters" className="filters">
            <TagInput
              label="Exclude ingredients"
              tags={excluded}
              onChange={handleExcludedChange}
              placeholder="e.g. fish, pasta, broccoli (press Enter to add)"
            />
            {excluded.length > 0 && status === "ready" && (
              <p className="filter-note">
                {hiddenCount} of {pool.length} recipes hidden by your exclusions.
              </p>
            )}
          </section>

          {status === "loading" && <p role="status">Loading recipes…</p>}

          {status === "error" && (
            <div role="alert" className="error">
              <p>Could not load recipes: {error}</p>
              <button type="button" onClick={load}>
                Try again
              </button>
            </div>
          )}

          {status === "ready" && (
            <>
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              {plan && (
                <div className="layout">
                  <WeekGrid
                    plan={plan}
                    sidePlan={sidePlan}
                    scale={scale}
                    onSwap={handleSwap}
                    onAddToDay={handleAddToDay}
                    favouriteIds={favouriteIds}
                    onToggleFavourite={handleToggleFavourite}
                  />
                  {shop && (
                    <ShoppingList
                      items={buildShoppingList(plan, scale, sidePlan)}
                      shop={shop}
                      ticked={ticked}
                      onToggle={handleToggleTicked}
                      onClearTicks={() => setTicked(new Set())}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      <div hidden={view !== "planner"}>
        <PlannerPage
          active={view === "planner"}
          scale={scale}
          isExcluded={isExcluded}
          priceOverrides={priceOverrides}
          onPriceChange={handlePriceChange}
          onFillWeek={handleFillWeek}
        />
      </div>

      <div hidden={view !== "search"}>
        <SearchPage
          scale={scale}
          favouriteIds={favouriteIds}
          onToggleFavourite={handleToggleFavourite}
          isExcluded={isExcluded}
          onAddToDay={handleAddToDay}
        />
      </div>

      <div hidden={view !== "box"}>
        <BoxRecipes
          onRecipesChange={handleBoxRecipesChange}
          scale={scale}
          favouriteIds={favouriteIds}
          onToggleFavourite={handleToggleFavourite}
          isExcluded={isExcluded}
          onAddToDay={handleAddToDay}
        />
      </div>
    </main>
  );
}

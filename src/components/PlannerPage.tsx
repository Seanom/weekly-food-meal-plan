import { useEffect, useMemo, useState, type FormEvent } from "react";
import { fetchPlannerPool } from "../api/mealdb";
import { planMenu, type PlannedMenu } from "../planner/optimiser";
import { buildPackShoppingList, type PackShoppingList, type PriceOverrides } from "../planner/shop";
import { DAYS, type Recipe, type SidePlan, type WeekPlan } from "../types";
import { recipeBadge } from "../brand";
import { MealImage } from "./MealImage";
import { TagInput } from "./TagInput";

interface PlannerPageProps {
  /** True while the Planner tab is open. The recipe pool is only fetched then. */
  active: boolean;
  scale: number;
  isExcluded: (recipe: Recipe) => boolean;
  priceOverrides: PriceOverrides;
  onPriceChange: (key: string, price: number | null) => void;
  /** Puts the menu into the empty days of This week; days already planned are kept. */
  onFillWeek: (plan: WeekPlan, sidePlan: SidePlan) => void;
}

type PoolStatus = "idle" | "loading" | "ready" | "error";

const DEFAULT_BUDGET = 100;
const ANCHOR_DINNER_OPTIONS = [1, 2, 3];

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const money = (value: number) => `£${value.toFixed(2)}`;

interface PriceInputProps {
  label: string;
  price: number;
  overridden: boolean;
  onCommit: (price: number) => void;
  onReset: () => void;
}

/** A price box that only saves when you leave it or press Enter, so typing is not interrupted. */
function PriceInput({ label, price, overridden, onCommit, onReset }: PriceInputProps) {
  const [draft, setDraft] = useState(price.toFixed(2));
  useEffect(() => setDraft(price.toFixed(2)), [price]);

  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(parsed) && parsed >= 0) {
      onCommit(parsed);
    } else {
      setDraft(price.toFixed(2));
    }
  };

  return (
    <span className="price-input">
      <span aria-hidden="true">£</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
      {overridden && (
        <button type="button" className="reset-price" onClick={onReset}>
          Reset
        </button>
      )}
    </span>
  );
}

export function PlannerPage({
  active,
  scale,
  isExcluded,
  priceOverrides,
  onPriceChange,
  onFillWeek,
}: PlannerPageProps) {
  const [pool, setPool] = useState<{ mains: Recipe[]; sides: Recipe[] }>({ mains: [], sides: [] });
  const [poolStatus, setPoolStatus] = useState<PoolStatus>("idle");
  const [poolError, setPoolError] = useState<string | null>(null);
  const [budgetText, setBudgetText] = useState(String(DEFAULT_BUDGET));
  const [anchors, setAnchors] = useState<string[]>([]);
  const [anchorDinners, setAnchorDinners] = useState(2);
  const [menu, setMenu] = useState<PlannedMenu | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);

  const loadPool = () => {
    setPoolStatus("loading");
    setPoolError(null);
    fetchPlannerPool().then(
      (loaded) => {
        setPool(loaded);
        setPoolStatus("ready");
      },
      (err: unknown) => {
        setPoolError(err instanceof Error ? err.message : "Could not load recipes");
        setPoolStatus("error");
      },
    );
  };

  useEffect(() => {
    if (active && poolStatus === "idle") loadPool();
  }, [active, poolStatus]);

  const budget = Number(budgetText);
  const budgetValid = Number.isFinite(budget) && budget > 0;

  // Recomputed from the chosen menu, so price and people changes show straight away.
  const shop: PackShoppingList | null = useMemo(
    () => (menu ? buildPackShoppingList(menu.plan, scale, menu.sidePlan, priceOverrides) : null),
    [menu, scale, priceOverrides],
  );

  const handleGenerate = (event: FormEvent) => {
    event.preventDefault();
    if (!budgetValid) {
      setMenuError("Enter a budget above £0.");
      return;
    }
    try {
      const next = planMenu(
        pool.mains.filter((r) => !isExcluded(r)),
        pool.sides.filter((r) => !isExcluded(r)),
        { budget, anchors, anchorDinners, scale, overrides: priceOverrides },
      );
      setMenu(next);
      setMenuError(null);
    } catch (err) {
      setMenu(null);
      const message = err instanceof Error ? err.message : "Could not plan a menu";
      setMenuError(pool.mains.some(isExcluded) ? `${message} (try removing an exclusion)` : message);
    }
  };

  const withinBudget = shop !== null && budgetValid && shop.total <= budget;

  return (
    <section aria-label="Planner" className="planner">
      <h2>Planner</h2>
      <p className="filter-note">
        Choose a budget and any ingredients you want to use. We will suggest a week of dinners that
        shares ingredients and fits the limit, and build the shop from whole packs.
      </p>

      <form className="planner-form" onSubmit={handleGenerate}>
        <div className="planner-controls">
          <label className="planner-field">
            Budget (£)
            <input
              type="number"
              min={1}
              step="any"
              value={budgetText}
              onChange={(e) => setBudgetText(e.target.value)}
            />
          </label>
          <label className="planner-field">
            Use each ingredient in at least
            <select value={anchorDinners} onChange={(e) => setAnchorDinners(Number(e.target.value))}>
              {ANCHOR_DINNER_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "dinner" : "dinners"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <TagInput
          label="Ingredients to use"
          tags={anchors}
          onChange={setAnchors}
          placeholder="e.g. chicken, carrot (press Enter to add)"
        />
        <button type="submit" disabled={poolStatus !== "ready" || !budgetValid}>
          Generate menu
        </button>
      </form>

      {poolStatus === "loading" && <p role="status">Loading recipes…</p>}
      {poolStatus === "error" && (
        <div role="alert" className="error">
          <p>Could not load recipes: {poolError}</p>
          <button type="button" onClick={loadPool}>
            Try again
          </button>
        </div>
      )}
      {menuError && (
        <p role="alert" className="error">
          {menuError}
        </p>
      )}

      {menu && shop && (
        <div className="planner-results">
          <section aria-label="Cost summary" className={withinBudget ? "cost-summary" : "cost-summary over-budget"}>
            <p className="cost-total">
              Estimated shop <strong>{money(shop.total)}</strong>
              {budgetValid ? ` of ${money(budget)} budget` : ""}
            </p>
            <p className="filter-note">
              {!budgetValid
                ? "Enter a budget to compare."
                : withinBudget
                  ? `${money(budget - shop.total)} to spare.`
                  : `${money(shop.total - budget)} over budget. Try a higher budget, fewer ingredients to use, or check the prices below.`}
            </p>
            <p className="filter-note">
              Prices are estimates and pantry staples are not included. Edit a price to match your shop.
              {shop.estimatedLines > 0 &&
                ` ${shop.estimatedLines} ${shop.estimatedLines === 1 ? "item is" : "items are"} not in our price list.`}
            </p>
          </section>

          {menu.anchorCoverage.length > 0 && (
            <ul className="anchor-coverage" aria-label="Ingredients used">
              {menu.anchorCoverage.map(({ anchor, dinners }) => (
                <li key={anchor} className={dinners < anchorDinners ? "warn" : undefined}>
                  {capitalise(anchor)}: {dinners} {dinners === 1 ? "dinner" : "dinners"}
                  {dinners < anchorDinners && " (not enough recipes use this)"}
                </li>
              ))}
            </ul>
          )}

          <section aria-label="Suggested menu" className="planner-menu">
            <h3>Suggested dinners</h3>
            <ol>
              {DAYS.map((day) => {
                const main = menu.plan[day].dinner;
                const side = menu.sidePlan[day];
                return (
                  <li key={day} className="planner-day">
                    <span className="day-name">{day}</span>
                    {main?.thumbnail && (
                      <MealImage src={main.thumbnail} alt="" className="planner-thumb" badge={recipeBadge(main)} />
                    )}
                    <span className="planner-dish">
                      {main?.name}
                      {side && <span className="meal-side"> with {side.name}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
            <button type="button" onClick={() => onFillWeek(menu.plan, menu.sidePlan)}>
              Fill this week
            </button>
            <p className="fill-note">
              Only empty days on the This week tab are filled. Dishes you have already chosen are kept.
            </p>
          </section>

          <section aria-label="Planner shopping list" className="planner-shop">
            <h3>Shopping list</h3>
            <table className="shop-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Buy</th>
                  <th scope="col">Price per pack</th>
                  <th scope="col">Cost</th>
                </tr>
              </thead>
              <tbody>
                {shop.lines.map((line) => (
                  <tr key={line.key}>
                    <td>
                      <span>{line.name}</span>
                      {line.usedIn > 1 && <span className="shared-badge">used in {line.usedIn} dishes</span>}
                      {line.estimated && <span className="estimated-badge">estimate</span>}
                      {line.unparsed.length > 0 && (
                        <span className="measures"> (not costed: {line.unparsed.join(", ")})</span>
                      )}
                    </td>
                    <td>{line.packLabel}</td>
                    <td>
                      <PriceInput
                        label={`Price per pack for ${line.name}`}
                        price={line.packPrice}
                        overridden={priceOverrides[line.key] !== undefined}
                        onCommit={(price) => onPriceChange(line.key, price)}
                        onReset={() => onPriceChange(line.key, null)}
                      />
                    </td>
                    <td>{money(line.cost)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={3}>
                    Estimated total
                  </th>
                  <td>{money(shop.total)}</td>
                </tr>
              </tfoot>
            </table>
            {shop.waste > 0 && (
              <p className="filter-note">
                About {money(shop.waste)} of what you buy is left over after this week.
              </p>
            )}
            {shop.pantry.length > 0 && (
              <p className="pantry-note">
                <strong>Check you have:</strong> {shop.pantry.join(", ")}
              </p>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

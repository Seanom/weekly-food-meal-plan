import { useState, type DragEvent } from "react";
import type { SlotRef, WeekSlot } from "../thisWeek";
import { AddToDay } from "./AddToDay";
import { MoveToDay } from "./MoveToDay";
import { recipeBadge } from "../brand";
import { MealImage } from "./MealImage";
import { RecipeDetails } from "./RecipeDetails";
import { RecipeMeta } from "./RecipeMeta";
import {
  DAYS,
  MEAL_SLOTS,
  type DayName,
  type MealSlot,
  type Recipe,
  type SidePlan,
  type WeekPlan,
} from "../types";

export type SwapTarget = "main" | "side" | "both";

interface WeekGridProps {
  plan: WeekPlan;
  sidePlan: SidePlan;
  /** Offers Swap buttons that replace a dish with a random one. Leave out for a hand-picked week. */
  onSwap?: (day: DayName, slot: MealSlot, target: SwapTarget) => void;
  /** Offers Remove buttons that empty a main or a side. */
  onRemove?: (day: DayName, target: "main" | "side") => void;
  /** Offers an "Add to a day" control on each dish. Used for suggestions. */
  onAddToDay?: (recipe: Recipe, day: DayName, slot: WeekSlot) => void;
  /** Lets a dish be dragged to another day. A main goes to a main slot, a side to a side slot. */
  onMove?: (from: SlotRef, to: SlotRef) => void;
  /** Offers a Copy button beside Move on each planned dish. Needs onMove too. */
  onCopy?: (from: SlotRef, to: SlotRef) => void;
  /** Show every day, with empty slots where nothing is planned, instead of hiding them. */
  showEmpty?: boolean;
  /** Multiplier applied to ingredient amounts (people / base servings). */
  scale?: number;
  favouriteIds: ReadonlySet<string>;
  onToggleFavourite: (recipe: Recipe) => void;
}

const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

/** A hand-picked week is dinners only. */
const DINNER_ONLY: MealSlot[] = ["dinner"];

export function WeekGrid({
  plan,
  sidePlan,
  onSwap,
  onRemove,
  onAddToDay,
  onMove,
  onCopy,
  showEmpty = false,
  scale = 1,
  favouriteIds,
  onToggleFavourite,
}: WeekGridProps) {
  const saveButton = (recipe: Recipe) => (
    <button
      type="button"
      className="favourite-button"
      aria-pressed={favouriteIds.has(recipe.id)}
      aria-label={`Save ${recipe.name} to favourites`}
      onClick={() => onToggleFavourite(recipe)}
    >
      {favouriteIds.has(recipe.id) ? "♥ Saved" : "♡ Save"}
    </button>
  );

  const slots = showEmpty ? DINNER_ONLY : MEAL_SLOTS;

  /** The dish being dragged, and the slot it is hovering over (as "Day:slot"). */
  const [dragging, setDragging] = useState<SlotRef | null>(null);
  const [over, setOver] = useState<string | null>(null);

  /** Attributes for a main or side card: a label, plus drag and drop when moving is on. */
  const slotProps = (day: DayName, slot: WeekSlot, filled: boolean, baseClass: string) => {
    const key = `${day}:${slot}`;
    const isTarget = dragging !== null && dragging.slot === slot && dragging.day !== day;
    const classes = [
      baseClass,
      dragging?.day === day && dragging.slot === slot ? "dragging" : "",
      over === key && isTarget ? "drop-over" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const base = { className: classes, role: "group", "aria-label": `${day} ${slot}` };
    if (!onMove) return base;
    return {
      ...base,
      draggable: filled,
      title: filled ? "Drag to another day to move it" : undefined,
      onDragStart: (event: DragEvent) => {
        if (!filled) return;
        // Firefox will not start a drag unless some data is set.
        event.dataTransfer?.setData("text/plain", `${day} ${slot}`);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        setDragging({ day, slot });
      },
      onDragEnd: () => {
        setDragging(null);
        setOver(null);
      },
      onDragOver: (event: DragEvent) => {
        if (!isTarget) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        setOver((current) => (current === key ? current : key));
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOver((current) => (current === key ? null : current));
        }
      },
      onDrop: (event: DragEvent) => {
        if (!isTarget || !dragging) return;
        event.preventDefault();
        onMove(dragging, { day, slot });
        setDragging(null);
        setOver(null);
      },
    };
  };

  return (
    <section aria-label="Weekly meal plan" className="week-rows">
      {DAYS.map((day) => (
        <article key={day} className="day-card">
          <h2>{day}</h2>
          <ul>
            {slots.map((slot) => {
              const recipe = plan[day][slot];
              const side = sidePlan[day];
              if (!recipe && !showEmpty) return null;
              return (
                <li key={slot} className={side || showEmpty ? "meal meal--paired" : "meal"}>
                  <div className="meal-col">
                    {recipe ? (
                      <div {...slotProps(day, "main", true, "meal-main meal-card")}>
                        {recipe.thumbnail && (
                          <MealImage
                            src={recipe.thumbnail}
                            alt={recipe.name}
                            className="meal-image"
                            badge={recipeBadge(recipe)}
                          />
                        )}
                        <div className="meal-info">
                          <span className="slot-label">{SLOT_LABELS[slot]}</span>
                          <span className="meal-name">{recipe.name}</span>
                          <RecipeMeta recipe={recipe} />
                        </div>
                        <div className="meal-actions">{saveButton(recipe)}</div>
                      </div>
                    ) : (
                      <div {...slotProps(day, "main", false, "meal-main meal-card slot-empty")}>
                        <span className="slot-label">{SLOT_LABELS[slot]}</span>
                        <span className="empty-text">Nothing planned yet</span>
                      </div>
                    )}

                    {onAddToDay && recipe && (
                      <AddToDay
                        recipe={recipe}
                        slots={["main"]}
                        defaultDay={day}
                        onAdd={(target, slotChoice) => onAddToDay(recipe, target, slotChoice)}
                      />
                    )}
                    {onMove && recipe && (
                      <MoveToDay
                        recipe={recipe}
                        slot="main"
                        fromDay={day}
                        onMove={(to) => onMove({ day, slot: "main" }, { day: to, slot: "main" })}
                        onCopy={
                          onCopy &&
                          ((to) => onCopy({ day, slot: "main" }, { day: to, slot: "main" }))
                        }
                        onRemove={onRemove && (() => onRemove(day, "main"))}
                      />
                    )}
                    {onSwap && recipe && (
                      <div className="swap-actions">
                        <button
                          type="button"
                          onClick={() => onSwap(day, slot, "main")}
                          aria-label={`Swap main on ${day}`}
                        >
                          Swap main
                        </button>
                      </div>
                    )}
                    {onRemove && !onMove && recipe && (
                      <div className="swap-actions">
                        <button
                          type="button"
                          onClick={() => onRemove(day, "main")}
                          aria-label={`Remove main from ${day}`}
                        >
                          Remove main
                        </button>
                      </div>
                    )}
                  </div>

                  {(side || showEmpty) && (
                    <div className="meal-col">
                      {side ? (
                        <div {...slotProps(day, "side", true, "side-card")}>
                          {side.thumbnail && (
                            <MealImage
                              src={side.thumbnail}
                              alt={side.name}
                              className="side-thumb"
                              badge={recipeBadge(side)}
                            />
                          )}
                          <div className="meal-info">
                            <span className="slot-label">Side</span>
                            <span className="meal-name">{side.name}</span>
                            <RecipeMeta recipe={side} />
                          </div>
                          <div className="meal-actions">{saveButton(side)}</div>
                        </div>
                      ) : (
                        <div {...slotProps(day, "side", false, "side-card slot-empty")}>
                          <div className="meal-info">
                            <span className="slot-label">Side</span>
                            <span className="empty-text">No side yet</span>
                          </div>
                        </div>
                      )}

                      {onAddToDay && side && (
                        <AddToDay
                          recipe={side}
                          slots={["side"]}
                          defaultDay={day}
                          onAdd={(target, slotChoice) => onAddToDay(side, target, slotChoice)}
                        />
                      )}
                      {onMove && side && (
                        <MoveToDay
                          recipe={side}
                          slot="side"
                          fromDay={day}
                          onMove={(to) => onMove({ day, slot: "side" }, { day: to, slot: "side" })}
                          onCopy={
                            onCopy &&
                            ((to) => onCopy({ day, slot: "side" }, { day: to, slot: "side" }))
                          }
                          onRemove={onRemove && (() => onRemove(day, "side"))}
                        />
                      )}
                      {onSwap && recipe && side && (
                        <div className="swap-actions">
                          <button
                            type="button"
                            onClick={() => onSwap(day, slot, "side")}
                            aria-label={`Swap side on ${day}`}
                          >
                            Swap side
                          </button>
                        </div>
                      )}
                      {onRemove && !onMove && side && (
                        <div className="swap-actions">
                          <button
                            type="button"
                            onClick={() => onRemove(day, "side")}
                            aria-label={`Remove side from ${day}`}
                          >
                            Remove side
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {onSwap && recipe && side && (
                    <div className="swap-actions meal-swap-both">
                      <button
                        type="button"
                        onClick={() => onSwap(day, slot, "both")}
                        aria-label={`Swap both on ${day}`}
                      >
                        Swap both
                      </button>
                    </div>
                  )}

                  {(recipe || side) && (
                    <details className="recipe">
                      <summary>View recipe</summary>
                      {recipe && (
                        <div className="recipe-main">
                          <h3>Main: {recipe.name}</h3>
                          <RecipeDetails recipe={recipe} scale={scale} showImage={false} />
                        </div>
                      )}
                      {side && (
                        <div className="recipe-side">
                          <h3>Side: {side.name}</h3>
                          <RecipeDetails recipe={side} scale={scale} showImage={false} />
                        </div>
                      )}
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </article>
      ))}
    </section>
  );
}

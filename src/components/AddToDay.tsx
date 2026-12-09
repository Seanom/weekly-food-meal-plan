import { useState } from "react";
import { DAYS, type DayName, type Recipe } from "../types";
import type { WeekSlot } from "../thisWeek";

interface AddToDayProps {
  recipe: Recipe;
  /** Which slots to offer. A side card only offers "side", for example. */
  slots?: WeekSlot[];
  /** The day selected to start with. */
  defaultDay?: DayName;
  onAdd: (day: DayName, slot: WeekSlot) => void;
}

/** Picks a day and adds a dish to This week as a main or a side. */
export function AddToDay({
  recipe,
  slots = ["main", "side"],
  defaultDay = DAYS[0],
  onAdd,
}: AddToDayProps) {
  const [day, setDay] = useState<DayName>(defaultDay);
  const [note, setNote] = useState("");
  /** When only one section is offered, say which one in the labels. */
  const only = slots.length === 1 ? slots[0] : null;

  const add = (slot: WeekSlot) => {
    onAdd(day, slot);
    setNote(`Added to ${day} as ${slot}.`);
  };

  return (
    <div className="add-to-day-wrap">
      <div className="add-to-day">
        <span aria-hidden="true">{only ? `Add ${only} to` : "Add to"}</span>
        <select
          aria-label={only ? `Day for ${only} ${recipe.name}` : `Day for ${recipe.name}`}
          value={day}
          onChange={(e) => setDay(e.target.value as DayName)}
        >
          {DAYS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        {slots.includes("main") && (
          <button
            type="button"
            aria-label={`Add ${recipe.name} to ${day} as main`}
            onClick={() => add("main")}
          >
            Add as main
          </button>
        )}
        {slots.includes("side") && (
          <button
            type="button"
            aria-label={`Add ${recipe.name} to ${day} as side`}
            onClick={() => add("side")}
          >
            Add as side
          </button>
        )}
      </div>
      <p className="added-note" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

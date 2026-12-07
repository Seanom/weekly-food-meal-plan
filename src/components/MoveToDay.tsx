import { useId, useState } from "react";
import type { WeekSlot } from "../thisWeek";
import { DAYS, type DayName, type Recipe } from "../types";

interface MoveToDayProps {
  recipe: Recipe;
  /** Whether this is the day's main or its side. Used in every label. */
  slot: WeekSlot;
  /** The day the dish is on now. It is left out of the list of days. */
  fromDay: DayName;
  onMove: (day: DayName) => void;
  /** Leave out to offer Move only. */
  onCopy?: (day: DayName) => void;
  /** Adds a Remove button to the same row. */
  onRemove?: () => void;
}

/**
 * Controls for a planned dish, hidden behind an Options button until it is
 * pressed. Inside: a day picker on one line, and below it a group of buttons on
 * one line to move or copy the dish there, or remove it. A keyboard and touch
 * alternative to dragging. Every label names the section (main or side) so the
 * controls for the two cards can be told apart.
 */
export function MoveToDay({ recipe, slot, fromDay, onMove, onCopy, onRemove }: MoveToDayProps) {
  const others = DAYS.filter((day) => day !== fromDay);
  const [day, setDay] = useState<DayName>(others[0]);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const actions = ["Move", onCopy && "copy", onRemove && "remove"].filter(Boolean) as string[];
  const last = actions[actions.length - 1];
  const groupLabel =
    actions.length > 1 ? `${actions.slice(0, -1).join(", ")} or ${last}` : last;

  return (
    <div className="add-to-day-wrap">
      <button
        type="button"
        className="options-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Options for ${slot} ${recipe.name} on ${fromDay}`}
        onClick={() => setOpen((current) => !current)}
      >
        Options <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      <div id={panelId} className="options-panel" hidden={!open}>
        <div className="add-to-day">
          <span aria-hidden="true">{onCopy ? `Move or copy ${slot} to` : `Move ${slot} to`}</span>
          <select
            aria-label={`${onCopy ? "Move or copy" : "Move"} ${slot} ${recipe.name} on ${fromDay} to`}
            value={day}
            onChange={(e) => setDay(e.target.value as DayName)}
          >
            {others.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div className="move-buttons" role="group" aria-label={`${groupLabel} ${slot} on ${fromDay}`}>
          <button
            type="button"
            aria-label={`Move ${slot} ${recipe.name} from ${fromDay} to ${day}`}
            title="If that day is already planned, the two dishes swap places"
            onClick={() => onMove(day)}
          >
            Move {slot}
          </button>
          {onCopy && (
            <button
              type="button"
              aria-label={`Copy ${slot} ${recipe.name} from ${fromDay} to ${day}`}
              title="Replaces whatever is planned on that day"
              onClick={() => {
                onCopy(day);
                setNote(`Copied ${slot} to ${day}.`);
              }}
            >
              Copy {slot}
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove ${slot} from ${fromDay}`}
              onClick={onRemove}
            >
              Remove {slot}
            </button>
          )}
        </div>
      </div>
      <p className="added-note" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

import { recipeBadge } from "../brand";
import { formatMinutes } from "../formatTime";
import type { Recipe } from "../types";

/**
 * Category, cuisine, time and tags, shown on the card so they are visible without opening it.
 * A recipe with no photo has nowhere to show where it came from, so the flag is shown here instead.
 */
export function RecipeMeta({ recipe }: { recipe: Recipe }) {
  const line = [recipe.category, recipe.area, recipe.servings ? `serves ${recipe.servings}` : ""]
    .filter(Boolean)
    .join(" · ");
  const tags = recipe.tags ?? [];
  const badge = recipe.thumbnail ? undefined : recipeBadge(recipe);
  return (
    <>
      <span className="meal-category">{line}</span>
      {(badge || recipe.totalMinutes !== undefined) && (
        <span className="meal-facts">
          {badge && (
            <span className="brand-badge brand-badge--inline" data-brand={badge.brand}>
              {badge.label}
            </span>
          )}
          {recipe.totalMinutes !== undefined && (
            <span className="meal-time" title="Total time">
              <span aria-hidden="true">⏱ </span>
              {formatMinutes(recipe.totalMinutes)}
            </span>
          )}
        </span>
      )}
      {tags.length > 0 && (
        <ul className="recipe-tags" aria-label="Tags">
          {tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      )}
    </>
  );
}

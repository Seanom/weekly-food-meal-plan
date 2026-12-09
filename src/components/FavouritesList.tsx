import type { Favourite } from "../favourites";
import type { DayName, Recipe } from "../types";
import type { WeekSlot } from "../thisWeek";
import { AddToDay } from "./AddToDay";
import { recipeBadge } from "../brand";
import { MealImage } from "./MealImage";
import { RecipeDetails } from "./RecipeDetails";
import { RecipeMeta } from "./RecipeMeta";

interface FavouritesListProps {
  favourites: Favourite[];
  scale: number;
  onRemove: (recipe: Recipe) => void;
  /** Puts a favourite in a day's main or side slot on the This week tab. */
  onAddToDay: (recipe: Recipe, day: DayName, slot: WeekSlot) => void;
}

function formatDate(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function FavouritesList({
  favourites,
  scale,
  onRemove,
  onAddToDay,
}: FavouritesListProps) {
  if (favourites.length === 0) {
    return (
      <p className="favourites-empty">
        No favourites yet. Press "♡ Save" on a meal to keep it here.
      </p>
    );
  }
  return (
    <section aria-label="Favourite recipes" className="week-grid">
      {favourites.map(({ recipe, savedAt }) => (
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
          <p className="meal-category">Saved {formatDate(savedAt)}</p>
          <button type="button" onClick={() => onRemove(recipe)}>
            Remove
          </button>
          <AddToDay recipe={recipe} onAdd={(day, slot) => onAddToDay(recipe, day, slot)} />
          <details className="recipe">
            <summary>View recipe</summary>
            <RecipeDetails recipe={recipe} scale={scale} showImage={false} />
          </details>
        </article>
      ))}
    </section>
  );
}

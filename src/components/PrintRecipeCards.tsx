import type { ThisWeek, WeekSlot } from "../thisWeek";
import { DAYS, type DayName, type Recipe } from "../types";
import { recipeBadge } from "../brand";
import { MealImage } from "./MealImage";
import { RecipeIngredients, RecipeInstructions } from "./RecipeDetails";

interface PrintRecipeCardsProps {
  week: ThisWeek;
  /** Multiplier applied to ingredient amounts (people / base servings). */
  scale: number;
  people: number;
}

interface Card {
  day: DayName;
  slot: WeekSlot;
  recipe: Recipe;
}

/** Every planned main and side, day by day, main before side. */
function cardsFor(week: ThisWeek): Card[] {
  const cards: Card[] = [];
  for (const day of DAYS) {
    const main = week.plan[day]?.dinner;
    if (main) cards.push({ day, slot: "main", recipe: main });
    const side = week.sides[day];
    if (side) cards.push({ day, slot: "side", recipe: side });
  }
  return cards;
}

/**
 * A recipe card for each main and side in the week. Only shown when printing,
 * after the shopping list, so there is a recipe on paper for everything on the list.
 * The photo sits to the left of the ingredients, with the method underneath.
 */
export function PrintRecipeCards({ week, scale, people }: PrintRecipeCardsProps) {
  const cards = cardsFor(week);
  if (cards.length === 0) return null;
  return (
    <section aria-label="Recipe cards for printing" className="print-recipes">
      {cards.map(({ day, slot, recipe }) => (
        <article key={`${day}-${slot}`} className="print-card">
          <p className="print-card-kicker">
            {day} · {slot === "main" ? "Main" : "Side"} · quantities for {people}{" "}
            {people === 1 ? "person" : "people"}
          </p>
          <h2>
            {slot === "main" ? "Main" : "Side"}: {recipe.name}
          </h2>
          <div className="print-card-body">
            {recipe.thumbnail && (
              <MealImage
                src={recipe.thumbnail}
                alt=""
                className="print-card-image"
                badge={recipeBadge(recipe)}
                // Not lazy: the card is hidden on screen, but its photo must be loaded when printing.
                loading="eager"
              />
            )}
            <div className="print-card-ingredients">
              <RecipeIngredients recipe={recipe} scale={scale} />
            </div>
          </div>
          <RecipeInstructions recipe={recipe} />
        </article>
      ))}
    </section>
  );
}

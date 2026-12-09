import { formatMeasure, measureScale, toMetricText } from "../planner/scale";
import { recipeBadge } from "../brand";
import { formatMinutes } from "../formatTime";
import { MealImage } from "./MealImage";
import { localiseText } from "../locale";
import type { Nutrition, Recipe } from "../types";

interface RecipeDetailsProps {
  recipe: Recipe;
  /** Multiplier applied to ingredient amounts (people / base servings). */
  scale: number;
  showImage?: boolean;
}

function RecipeAbout({ recipe }: { recipe: Recipe }) {
  const { youtube, source } = recipe;
  if (!youtube && !source) return null;
  return (
    <div className="recipe-about">
      {(youtube || source) && (
        <p className="recipe-links">
          {youtube && (
            <a href={youtube} target="_blank" rel="noopener noreferrer">
              Watch on YouTube
            </a>
          )}
          {youtube && source && " · "}
          {source && (
            <a href={source} target="_blank" rel="noopener noreferrer">
              Original source
            </a>
          )}
        </p>
      )}
    </div>
  );
}

const NUTRITION_ROWS: [key: keyof Nutrition, label: string, unit: string][] = [
  ["kcal", "Calories", "kcal"],
  ["fat", "Fat", "g"],
  ["saturates", "Saturates", "g"],
  ["carbs", "Carbs", "g"],
  ["sugars", "Sugars", "g"],
  ["fibre", "Fibre", "g"],
  ["protein", "Protein", "g"],
  ["salt", "Salt", "g"],
];

/** Times, difficulty and the description a recipe site gives. Nothing shows for a recipe with none of them. */
function RecipeFacts({ recipe }: { recipe: Recipe }) {
  const times: [string, number | undefined][] = [
    ["Prep", recipe.prepMinutes],
    ["Cook", recipe.cookMinutes],
    ["Total", recipe.totalMinutes],
  ];
  const shownTimes = times.filter((time): time is [string, number] => time[1] !== undefined);
  if (!recipe.description && shownTimes.length === 0 && !recipe.difficulty) return null;
  return (
    <div className="recipe-facts">
      {recipe.description && <p className="recipe-description">{recipe.description}</p>}
      {(shownTimes.length > 0 || recipe.difficulty) && (
        <dl className="recipe-times" aria-label="Time and difficulty">
          {shownTimes.map(([label, minutes]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{formatMinutes(minutes)}</dd>
            </div>
          ))}
          {recipe.difficulty && (
            <div>
              <dt>Difficulty</dt>
              <dd>{recipe.difficulty}</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

/** Per-serving nutrition, allergens and utensils, when the recipe has them. */
function RecipeExtras({ recipe }: { recipe: Recipe }) {
  const nutrition = recipe.nutrition;
  const rows = nutrition ? NUTRITION_ROWS.filter(([key]) => nutrition[key] !== undefined) : [];
  const allergens = recipe.allergens ?? [];
  const utensils = recipe.utensils ?? [];
  if (rows.length === 0 && allergens.length === 0 && utensils.length === 0) return null;
  return (
    <div className="recipe-extras">
      {rows.length > 0 && nutrition && (
        <>
          <h3>Nutrition per serving</h3>
          <dl className="recipe-nutrition">
            {rows.map(([key, label, unit]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {nutrition[key]} {unit}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {allergens.length > 0 && (
        <p>
          <strong>Allergens:</strong> {allergens.join(", ")}
        </p>
      )}
      {utensils.length > 0 && (
        <p>
          <strong>You will need:</strong> {utensils.join(", ")}
        </p>
      )}
    </div>
  );
}

/** Where an imported recipe came from, and whether it has been edited since. */
function RecipeProvenance({ recipe }: { recipe: Recipe }) {
  const info = recipe.import;
  if (!info) return null;
  const site = recipeBadge(recipe)?.label ?? new URL(info.url).hostname.replace(/^www\./, "");
  const date = new Date(info.importedAt).toLocaleDateString("en-GB");
  return (
    <p className="recipe-provenance">
      Imported from {site} on {date}
      {recipe.editedAt ? ", then edited." : "."}
    </p>
  );
}

/** The "Ingredients" heading and list, with amounts scaled for the number of people. */
export function RecipeIngredients({ recipe, scale }: { recipe: Recipe; scale: number }) {
  const factor = measureScale(scale, recipe.servings);
  return (
    <>
      <h3>Ingredients</h3>
      <ul className="recipe-ingredients">
        {recipe.ingredients.map((ing, i) => (
          <li key={`${ing.name}-${i}`}>
            {ing.measure ? `${localiseText(formatMeasure(ing.measure, factor))} ` : ""}
            {localiseText(ing.name)}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The "Instructions" heading and method. */
export function RecipeInstructions({ recipe }: { recipe: Recipe }) {
  return (
    <>
      <h3>Instructions</h3>
      {recipe.instructions ? (
        <p className="recipe-instructions">{localiseText(toMetricText(recipe.instructions))}</p>
      ) : (
        <p>No instructions available for this recipe.</p>
      )}
    </>
  );
}

export function RecipeDetails({ recipe, scale, showImage = true }: RecipeDetailsProps) {
  return (
    <>
      {showImage && recipe.thumbnail && (
        <MealImage src={recipe.thumbnail} alt="" className="recipe-thumb" badge={recipeBadge(recipe)} />
      )}
      <RecipeFacts recipe={recipe} />
      <RecipeAbout recipe={recipe} />
      <RecipeIngredients recipe={recipe} scale={scale} />
      <RecipeInstructions recipe={recipe} />
      <RecipeExtras recipe={recipe} />
      <RecipeProvenance recipe={recipe} />
    </>
  );
}

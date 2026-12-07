import { useState, type FormEvent } from "react";
import { BRAND_LABELS, BRANDS } from "../brand";
import { formatIngredientLine } from "../ingredientParse";
import { isFormProblem, NUTRITION_FIELDS, recipeFromForm } from "../recipeForm";
import type { Brand, Recipe } from "../types";

interface RecipeFormProps {
  /** The recipe being edited. Leave out to add a new one. */
  recipe?: Recipe;
  /** A photo can only be replaced when the recipe server is running. */
  canChangePhoto: boolean;
  onSave: (recipe: Recipe, photo: File | undefined) => Promise<string | void> | string | void;
  onCancel: () => void;
  /** Puts an edited import back as it was imported. */
  onReset?: () => void;
}

const BRAND_OPTIONS = BRANDS.filter((brand) => brand !== "other");

/** Adds a recipe by hand, or edits one: typed in, or imported from a site. */
export function RecipeForm({ recipe, canChangePhoto, onSave, onCancel, onReset }: RecipeFormProps) {
  const [brand, setBrand] = useState<Brand | "">(recipe?.brand ?? "");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const editing = recipe !== undefined;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = recipeFromForm(data, recipe);
    if (isFormProblem(result)) {
      setError(result.problem);
      return;
    }
    const photo = data.get("photo");
    setError(undefined);
    setSaving(true);
    try {
      const failure = await onSave(result, photo instanceof File && photo.size > 0 ? photo : undefined);
      if (failure) setError(failure);
      else if (!editing) form.reset();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="box-form" onSubmit={submit} aria-label={editing ? `Edit ${recipe.name}` : "Add a recipe"}>
      <label>
        Recipe name
        <input name="name" required defaultValue={recipe?.name} placeholder="e.g. Gousto chicken traybake" />
      </label>
      <div className="box-form-row">
        <label>
          Servings on the card
          <input
            name="servings"
            type="number"
            min={1}
            max={100}
            defaultValue={editing ? (recipe.servings ?? "") : 2}
            required={!editing}
          />
        </label>
        <label>
          Prep time (minutes)
          <input name="prepMinutes" type="number" min={1} defaultValue={recipe?.prepMinutes} />
        </label>
        <label>
          Cook time (minutes)
          <input name="cookMinutes" type="number" min={1} defaultValue={recipe?.cookMinutes} />
        </label>
        <label>
          Total time (minutes)
          <input name="totalMinutes" type="number" min={1} defaultValue={recipe?.totalMinutes} />
        </label>
      </div>
      <div className="box-form-row">
        <label>
          Category
          <input name="category" defaultValue={recipe?.category} placeholder="e.g. Pork, Side" />
        </label>
        <label>
          Cuisine
          <input name="area" defaultValue={recipe?.area} placeholder="e.g. British" />
        </label>
        <label>
          Difficulty
          <input name="difficulty" defaultValue={recipe?.difficulty} placeholder="e.g. Easy" />
        </label>
      </div>
      <div className="box-form-row">
        <label>
          Source brand
          <select name="brand" value={brand} onChange={(event) => setBrand(event.target.value as Brand | "")}>
            <option value="">None</option>
            {BRAND_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {BRAND_LABELS[option]}
              </option>
            ))}
            <option value="other">{BRAND_LABELS.other}</option>
          </select>
        </label>
        {brand === "other" && (
          <label>
            Site name
            <input name="sourceName" defaultValue={recipe?.sourceName} placeholder="e.g. bbcgoodfood.com" />
          </label>
        )}
      </div>
      <label>
        Description
        <textarea name="description" rows={2} defaultValue={recipe?.description} />
      </label>
      <label>
        Ingredients, one per line
        <textarea
          name="ingredients"
          required
          rows={6}
          defaultValue={recipe?.ingredients.map(formatIngredientLine).join("\n")}
          placeholder={"150g basmati rice\n240g pork mince\n2 tbsp tomato ketchup"}
        />
      </label>
      <label>
        Method
        <textarea
          name="method"
          rows={6}
          defaultValue={recipe?.instructions}
          placeholder="Cooking steps from the card"
        />
      </label>
      <div className="box-form-row">
        <label>
          Tags, separated by commas
          <input name="tags" defaultValue={recipe?.tags?.join(", ")} placeholder="e.g. Family friendly, Quick" />
        </label>
        <label>
          Allergens, separated by commas
          <input name="allergens" defaultValue={recipe?.allergens?.join(", ")} placeholder="e.g. Milk, Egg" />
        </label>
      </div>
      <fieldset>
        <legend>Nutrition per serving</legend>
        {NUTRITION_FIELDS.map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              name={`nutrition.${key}`}
              type="number"
              min={0}
              step="any"
              defaultValue={recipe?.nutrition?.[key]}
            />
          </label>
        ))}
      </fieldset>
      <label>
        Link to the card
        <input name="source" type="url" defaultValue={recipe?.source} placeholder="https://" />
      </label>
      {canChangePhoto && editing && (
        <label>
          Replace the photo
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" />
        </label>
      )}
      {error && (
        <p className="box-form-error" role="alert">
          {error}
        </p>
      )}
      <div className="box-actions">
        <button type="submit" disabled={saving}>
          {editing ? "Save changes" : "Save card"}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        {onReset && (
          <button type="button" onClick={onReset}>
            Reset to imported
          </button>
        )}
      </div>
    </form>
  );
}

import { isStockThumbnail } from "../api/mealdb";
import type { RecipeBadge } from "../brand";

interface MealImageProps {
  src: string;
  alt: string;
  className: string;
  loading?: "lazy" | "eager";
  draggable?: boolean;
  /** Where the recipe came from, e.g. HelloFresh. Shown in the top corner. */
  badge?: RecipeBadge;
}

/**
 * A recipe photo. Stock shots from TheMealDB get a corner note, because those
 * pictures often include food the written recipe does not. Recipes from a
 * meal-kit or supermarket site get a flag naming it.
 */
export function MealImage({ src, alt, className, loading = "lazy", draggable = false, badge }: MealImageProps) {
  const stock = isStockThumbnail(src);
  return (
    <span className={`photo-frame ${className}`}>
      <img src={src} alt={alt} loading={loading} draggable={draggable} />
      {badge && (
        <span className="brand-badge" data-brand={badge.brand} title={`Recipe from ${badge.label}`}>
          {badge.label}
        </span>
      )}
      {stock && (
        <span className="stock-note" title="Stock photo. It may not match this recipe.">
          Stock photo
        </span>
      )}
    </span>
  );
}

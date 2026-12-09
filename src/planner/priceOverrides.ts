import type { PriceOverrides } from "./shop";

const STORAGE_KEY = "meal-plan:price-overrides";

/** Loads the user's per-pack prices. Anything that is not a sensible price is dropped. */
export function loadPriceOverrides(): PriceOverrides {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const overrides: PriceOverrides = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) overrides[key] = value;
    }
    return overrides;
  } catch {
    return {};
  }
}

export function savePriceOverrides(overrides: PriceOverrides): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Storage unavailable or full: prices just won't persist.
  }
}

/** Sets a price for one shop line, or removes the override when `price` is null. */
export function setPriceOverride(
  overrides: PriceOverrides,
  key: string,
  price: number | null,
): PriceOverrides {
  const next = { ...overrides };
  if (price === null || !Number.isFinite(price) || price < 0) {
    delete next[key];
  } else {
    next[key] = price;
  }
  return next;
}

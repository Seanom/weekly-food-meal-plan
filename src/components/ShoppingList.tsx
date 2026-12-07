import { useState } from "react";
import type { PackShoppingList } from "../planner/shop";
import type { ShoppingItem } from "../types";

interface ShoppingListProps {
  /** Amounts per recipe, e.g. "1 carrot" and "2 large" as the recipes write them. */
  items: ShoppingItem[];
  /** The same week as whole packs, with prices. */
  shop: PackShoppingList;
  /** Keys of ticked items (see `shopKey` and `recipeKey`). Ticked items are struck through and left out of exports. */
  ticked: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onClearTicks: () => void;
}

type ListView = "shop" | "recipes";

/** Tick keys, so the two views do not share ticks. */
export const shopKey = (lineKey: string) => `shop:${lineKey}`;
export const recipeKey = (name: string) => `recipe:${name}`;

function formatItem(item: ShoppingItem): string {
  const measures = item.measures.length > 0 ? ` (${item.measures.join(", ")})` : "";
  return `${item.name}${measures}`;
}

const money = (value: number) => `£${value.toFixed(2)}`;

export function ShoppingList({ items, shop, ticked, onToggle, onClearTicks }: ShoppingListProps) {
  const [view, setView] = useState<ListView>("shop");
  const [copied, setCopied] = useState(false);

  // Ticked items are things you do not need to buy, so they are left out of the total and the export.
  const shopLines = shop.lines.filter((line) => !ticked.has(shopKey(line.key)));
  const recipeItems = items.filter((item) => !ticked.has(recipeKey(item.name)));
  const remainingTotal = shopLines.reduce((sum, line) => sum + line.cost, 0);

  const tickedCount =
    view === "shop"
      ? shop.lines.length - shopLines.length
      : items.length - recipeItems.length;
  const nothingToBuy = view === "shop" ? shopLines.length === 0 : recipeItems.length === 0;

  const exportText = () => {
    if (view === "shop") {
      const lines = shopLines.map((line) => `- ${line.name}: ${line.packLabel} (${money(line.cost)})`);
      const pantry = shop.pantry.length > 0 ? ["", `Check you have: ${shop.pantry.join(", ")}`] : [];
      return ["Shopping list", ...lines, "", `Estimated total: ${money(remainingTotal)}`, ...pantry].join("\n");
    }
    return ["Shopping list", ...recipeItems.map((item) => `- ${formatItem(item)}`)].join("\n");
  };

  const mailtoHref = () =>
    `mailto:?subject=${encodeURIComponent("Shopping list")}&body=${encodeURIComponent(exportText())}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const tickBox = (key: string, name: string) => (
    <input
      type="checkbox"
      checked={ticked.has(key)}
      onChange={() => onToggle(key)}
      aria-label={`Tick off ${name}`}
    />
  );

  return (
    <section aria-label="Shopping list" className="shopping-list">
      <div className="shopping-header">
        <h2>Shopping list</h2>
        <div className="shopping-actions">
          <button type="button" onClick={handleCopy} disabled={nothingToBuy}>
            {copied ? "Copied" : "Copy"}
          </button>
          {nothingToBuy ? (
            <button type="button" disabled>
              Email
            </button>
          ) : (
            <a className="button-link" href={mailtoHref()}>
              Email
            </a>
          )}
          <button type="button" onClick={() => window.print()} disabled={nothingToBuy}>
            Print
          </button>
        </div>
      </div>
      <div className="list-view" role="group" aria-label="List view">
        <button type="button" aria-pressed={view === "shop"} onClick={() => setView("shop")}>
          Weekly shop
        </button>
        <button type="button" aria-pressed={view === "recipes"} onClick={() => setView("recipes")}>
          Per recipe
        </button>
      </div>
      {tickedCount > 0 && (
        <p className="tick-note">
          {tickedCount} ticked off and left out of Copy, Email and Print.{" "}
          <button type="button" className="link-button" onClick={onClearTicks}>
            Clear ticks
          </button>
        </p>
      )}

      {view === "shop" ? (
        shop.lines.length === 0 ? (
          <p>No ingredients yet.</p>
        ) : (
          <>
            <ul>
              {shop.lines.map((line) => {
                const key = shopKey(line.key);
                return (
                  <li key={line.key} className={ticked.has(key) ? "ticked" : undefined}>
                    <label className="tick">
                      {tickBox(key, line.name)}
                      <span className="tick-text">
                        {line.name}
                        {line.estimated && <span className="estimated-badge">estimate</span>}
                      </span>
                    </label>
                    <span className="measures">
                      {line.packLabel} · {money(line.cost)}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="shop-total">Estimated total {money(remainingTotal)}</p>
            {shop.pantry.length > 0 && (
              <p className="pantry-note">
                <strong>Check you have:</strong> {shop.pantry.join(", ")}
              </p>
            )}
          </>
        )
      ) : items.length === 0 ? (
        <p>No ingredients yet.</p>
      ) : (
        <ul>
          {items.map((item) => {
            const key = recipeKey(item.name);
            return (
              <li key={item.name} className={ticked.has(key) ? "ticked" : undefined}>
                <label className="tick">
                  {tickBox(key, item.name)}
                  <span className="tick-text">{item.name}</span>
                </label>
                {item.measures.length > 0 && (
                  <span className="measures">{item.measures.join(", ")}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

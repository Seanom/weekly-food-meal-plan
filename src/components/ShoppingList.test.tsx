import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { PackShoppingList, ShopLine } from "../planner/shop";
import { ShoppingList } from "./ShoppingList";

const line = (key: string, name: string, packLabel: string, cost: number): ShopLine => ({
  key,
  name,
  packs: 1,
  packLabel,
  packPrice: cost,
  cost,
  estimated: false,
  usedIn: 1,
  waste: 0,
  measures: ["1"],
  unparsed: [],
});

const shop: PackShoppingList = {
  lines: [line("carrot", "Carrot", "1kg bag", 0.85), line("onion", "Onion", "1.5kg bag", 1.4)],
  pantry: ["Salt"],
  total: 2.25,
  waste: 0.6,
  estimatedLines: 0,
};

const items = [
  { name: "Carrot", measures: ["1", "2"] },
  { name: "Onion", measures: ["1"] },
];

/** Holds the ticked set the way App does. */
function Harness({ initial = [] }: { initial?: string[] }) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set(initial));
  return (
    <ShoppingList
      items={items}
      shop={shop}
      ticked={ticked}
      onToggle={(key) =>
        setTicked((current) => {
          const next = new Set(current);
          if (!next.delete(key)) next.add(key);
          return next;
        })
      }
      onClearTicks={() => setTicked(new Set())}
    />
  );
}

function mockClipboard() {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}

describe("ShoppingList", () => {
  it("shows the weekly shop in packs by default", () => {
    render(<Harness />);
    expect(screen.getByText("1kg bag · £0.85")).toBeInTheDocument();
    expect(screen.getByText("Check you have:").parentElement).toHaveTextContent("Salt");
  });

  it("switches to the per-recipe amounts", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Per recipe" }));
    expect(screen.getByText("1, 2")).toBeInTheDocument();
    expect(screen.queryByText("1kg bag · £0.85")).not.toBeInTheDocument();
  });

  it("strikes through a ticked item and takes it out of the total", () => {
    render(<Harness />);
    const box = screen.getByRole("checkbox", { name: "Tick off Carrot" });
    expect(box).not.toBeChecked();
    fireEvent.click(box);

    expect(box).toBeChecked();
    expect(box.closest("li")).toHaveClass("ticked");
    expect(screen.getByText("Estimated total £1.40")).toBeInTheDocument();
    expect(screen.getByText(/1 ticked off/)).toBeInTheDocument();
  });

  it("leaves ticked items out of Copy", async () => {
    const writeText = mockClipboard();
    render(<Harness />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Tick off Carrot" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain("Onion: 1.5kg bag (£1.40)");
    expect(text).not.toContain("Carrot");
    expect(text).toContain("Estimated total: £1.40");
    expect(text).toContain("Check you have: Salt");
  });

  it("leaves ticked items out of the email", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Tick off Onion" }));
    const href = screen.getByRole("link", { name: "Email" }).getAttribute("href") ?? "";

    expect(href.startsWith("mailto:?subject=Shopping%20list&body=")).toBe(true);
    const body = decodeURIComponent(href.split("&body=")[1]);
    expect(body).toContain("Carrot: 1kg bag (£0.85)");
    expect(body).not.toContain("Onion");
  });

  it("prints the list", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });

  it("clears ticks and keeps the two views' ticks apart", () => {
    render(<Harness initial={["shop:carrot"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Per recipe" }));
    expect(screen.getByRole("checkbox", { name: "Tick off Carrot" })).not.toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Weekly shop" }));
    expect(screen.getByRole("checkbox", { name: "Tick off Carrot" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Clear ticks" }));
    expect(screen.getByRole("checkbox", { name: "Tick off Carrot" })).not.toBeChecked();
  });

  it("disables exporting when everything is ticked", () => {
    render(<Harness initial={["shop:carrot", "shop:onion"]} />);
    expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Print" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Email" })).toBeDisabled();
  });
});

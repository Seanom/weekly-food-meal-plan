import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Recipe } from "../types";
import { PlannerPage } from "./PlannerPage";

vi.mock("../api/mealdb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/mealdb")>()),
  fetchPlannerPool: vi.fn(),
}));
import { fetchPlannerPool } from "../api/mealdb";

const chicken = (id: number): Recipe => ({
  id: `c${id}`,
  name: `Chicken dish ${id}`,
  category: "Chicken",
  thumbnail: `https://example.com/c${id}.jpg`,
  ingredients: [
    { name: "Chicken breast", measure: "300g" },
    { name: "Onion", measure: "1" },
  ],
});

const pool = { mains: Array.from({ length: 10 }, (_, i) => chicken(i + 1)), sides: [] };

function setup(overrides: Partial<Parameters<typeof PlannerPage>[0]> = {}) {
  const onFillWeek = vi.fn();
  const onPriceChange = vi.fn();
  render(
    <PlannerPage
      active
      scale={1}
      isExcluded={() => false}
      priceOverrides={{}}
      onPriceChange={onPriceChange}
      onFillWeek={onFillWeek}
      {...overrides}
    />,
  );
  return { onFillWeek, onPriceChange };
}

async function waitForReady() {
  const button = await screen.findByRole("button", { name: "Generate menu" });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe("PlannerPage", () => {
  beforeEach(() => {
    vi.mocked(fetchPlannerPool).mockReset();
    vi.mocked(fetchPlannerPool).mockResolvedValue(pool);
  });

  it("only loads recipes once the Planner is opened", () => {
    setup({ active: false });
    expect(fetchPlannerPool).not.toHaveBeenCalled();
  });

  it("builds a menu and a shop from whole packs", async () => {
    setup();
    const button = await waitForReady();
    fireEvent.click(button);

    expect(await screen.findByText(/Estimated shop/)).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    // Seven dinners of 300g chicken need 2.1kg, so five 500g packs.
    expect(screen.getByRole("cell", { name: "5 × 500g pack" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fill this week" })).toBeInTheDocument();
  });

  it("hands the chosen menu over to fill This week", async () => {
    const { onFillWeek } = setup();
    fireEvent.click(await waitForReady());
    fireEvent.click(await screen.findByRole("button", { name: "Fill this week" }));

    expect(onFillWeek).toHaveBeenCalledTimes(1);
    const [plan, sidePlan] = onFillWeek.mock.calls[0];
    expect(plan.Monday.dinner).toBeDefined();
    expect(sidePlan).toEqual({});
  });

  it("will not generate without a budget", async () => {
    setup();
    await waitForReady();
    fireEvent.change(screen.getByLabelText("Budget (£)"), { target: { value: "" } });
    expect(screen.getByRole("button", { name: "Generate menu" })).toBeDisabled();
  });

  it("explains when there are not enough recipes", async () => {
    vi.mocked(fetchPlannerPool).mockResolvedValue({ mains: pool.mains.slice(0, 3), sides: [] });
    setup();
    fireEvent.click(await waitForReady());
    expect(await screen.findByRole("alert")).toHaveTextContent("Need at least 7 recipes");
  });

  it("saves a price the user types in for a shopping line", async () => {
    const { onPriceChange } = setup();
    fireEvent.click(await waitForReady());
    const price = await screen.findByLabelText("Price per pack for Chicken breast");
    fireEvent.change(price, { target: { value: "5" } });
    fireEvent.blur(price);
    expect(onPriceChange).toHaveBeenCalledWith("chicken breast", 5);
  });

  it("shows an error when loading recipes fails", async () => {
    vi.mocked(fetchPlannerPool).mockRejectedValue(new Error("Failed to fetch"));
    setup();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load recipes: Failed to fetch");
  });
});

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Recipe } from "../types";
import { SearchPage } from "./SearchPage";

vi.mock("../api/mealdb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/mealdb")>()),
  searchRecipes: vi.fn(),
  browseKind: vi.fn(),
}));
import { browseKind, searchRecipes } from "../api/mealdb";

const burger: Recipe = {
  id: "1",
  name: "Aussie Burgers",
  category: "Beef",
  ingredients: [{ name: "Beef", measure: "500g" }],
  instructions: "Grill them.",
};

function setup(overrides: Partial<Parameters<typeof SearchPage>[0]> = {}) {
  const onToggleFavourite = vi.fn();
  const onAddToDay = vi.fn();
  render(
    <SearchPage
      scale={1}
      favouriteIds={new Set()}
      onToggleFavourite={onToggleFavourite}
      isExcluded={() => false}
      onAddToDay={onAddToDay}
      {...overrides}
    />,
  );
  return { onToggleFavourite, onAddToDay };
}

function search(term: string) {
  fireEvent.change(screen.getByLabelText("Search recipes"), { target: { value: term } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

describe("SearchPage", () => {
  beforeEach(() => {
    vi.mocked(searchRecipes).mockReset();
    vi.mocked(browseKind).mockReset();
  });

  it("shows results for a search and lets you save one", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([burger]);
    const { onToggleFavourite } = setup();
    search("burgers");

    expect(await screen.findByText("Aussie Burgers")).toBeInTheDocument();
    expect(searchRecipes).toHaveBeenCalledWith("burgers");
    fireEvent.click(screen.getByRole("button", { name: "Save Aussie Burgers to favourites" }));
    expect(onToggleFavourite).toHaveBeenCalledWith(burger);
    expect(screen.getByText("Grill them.")).toBeInTheDocument();
  });

  it("tells you when nothing matches", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([]);
    setup();
    search("zzzz");
    expect(await screen.findByText(/No recipes found for "zzzz"/)).toBeInTheDocument();
  });

  it("shows an error when the search fails", async () => {
    vi.mocked(searchRecipes).mockImplementation(async () => {
      throw new Error("Failed to fetch");
    });
    setup();
    search("burger");
    expect(await screen.findByRole("alert")).toHaveTextContent("Search failed: Failed to fetch");
  });

  it("warns when a result contains an excluded ingredient", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([burger]);
    setup({ isExcluded: () => true });
    search("burger");
    expect(await screen.findByText("Contains an excluded ingredient")).toBeInTheDocument();
  });

  it("searches when an idea is clicked", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([burger]);
    setup();
    fireEvent.click(screen.getByRole("button", { name: "curry" }));
    expect(await screen.findByText("Aussie Burgers")).toBeInTheDocument();
    expect(searchRecipes).toHaveBeenCalledWith("curry");
  });

  const dessert: Recipe = {
    id: "9",
    name: "Apple Pie",
    category: "Dessert",
    ingredients: [{ name: "Apple", measure: "3" }],
  };

  it("filters search results by the chosen category", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([burger, dessert]);
    setup();
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "dessert" } });
    search("pie");
    expect(await screen.findByText("Apple Pie")).toBeInTheDocument();
    expect(screen.queryByText("Aussie Burgers")).not.toBeInTheDocument();
  });

  it("keeps mains and desserts apart", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([burger, dessert]);
    setup();
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "main" } });
    search("a");
    expect(await screen.findByText("Aussie Burgers")).toBeInTheDocument();
    expect(screen.queryByText("Apple Pie")).not.toBeInTheDocument();
  });

  it("re-filters existing results when the category changes", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([burger, dessert]);
    setup();
    search("pie");
    expect(await screen.findByText("Aussie Burgers")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "dessert" } });
    await waitFor(() => expect(screen.queryByText("Aussie Burgers")).not.toBeInTheDocument());
    expect(screen.getByText("Apple Pie")).toBeInTheDocument();
  });

  it("needs a search term for All and Mains, but can browse desserts", async () => {
    vi.mocked(browseKind).mockResolvedValue({ recipes: [dessert], total: 30 });
    setup();
    const searchButton = screen.getByRole("button", { name: "Search" });
    expect(searchButton).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "dessert" } });
    expect(searchButton).toBeEnabled();
    fireEvent.click(searchButton);

    expect(await screen.findByText("Apple Pie")).toBeInTheDocument();
    expect(browseKind).toHaveBeenCalledWith("dessert");
    expect(screen.getByText(/Showing 1 of 30 desserts/)).toBeInTheDocument();
  });
});


describe("SearchPage add to day", () => {
  beforeEach(() => {
    vi.mocked(searchRecipes).mockReset();
    vi.mocked(browseKind).mockReset();
  });

  it("adds a result to the chosen day as a main", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([burger]);
    const { onAddToDay } = setup();
    search("burgers");
    await screen.findByText("Aussie Burgers");

    fireEvent.change(screen.getByLabelText("Day for Aussie Burgers"), { target: { value: "Thursday" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Aussie Burgers to Thursday as main" }));

    expect(onAddToDay).toHaveBeenCalledWith(burger, "Thursday", "main");
    expect(screen.getByText("Added to Thursday as main.")).toBeInTheDocument();
  });

  it("adds a result as a side, starting on Monday", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([burger]);
    const { onAddToDay } = setup();
    search("burgers");
    await screen.findByText("Aussie Burgers");

    fireEvent.click(screen.getByRole("button", { name: "Add Aussie Burgers to Monday as side" }));

    expect(onAddToDay).toHaveBeenCalledWith(burger, "Monday", "side");
    expect(screen.getByText("Added to Monday as side.")).toBeInTheDocument();
  });
});

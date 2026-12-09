import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Recipe } from "../types";
import { RecipeDetails } from "./RecipeDetails";
import { RecipeMeta } from "./RecipeMeta";

const BASE: Recipe = { id: "x", name: "Soup", category: "Soup", ingredients: [{ name: "leek", measure: "1" }], instructions: "Boil." };

const IMPORTED: Recipe = {
  ...BASE,
  brand: "gousto",
  description: "A warming bowl.",
  prepMinutes: 10,
  cookMinutes: 35,
  totalMinutes: 45,
  difficulty: "Easy",
  nutrition: { kcal: 561, fat: 33.4, salt: 2.48 },
  allergens: ["Milk", "Egg"],
  utensils: ["Saucepan"],
  import: { url: "https://www.gousto.co.uk/cookbook/recipes/soup", importedAt: Date.UTC(2026, 11, 6), original: BASE },
};

describe("RecipeDetails", () => {
  it("shows description, times, nutrition, allergens and where it came from", () => {
    render(<RecipeDetails recipe={IMPORTED} scale={1} />);
    expect(screen.getByText("A warming bowl.")).toBeInTheDocument();

    const times = screen.getByLabelText("Time and difficulty");
    expect(within(times).getByText("Prep").nextSibling).toHaveTextContent("10 min");
    expect(within(times).getByText("Cook").nextSibling).toHaveTextContent("35 min");
    expect(within(times).getByText("Total").nextSibling).toHaveTextContent("45 min");
    expect(within(times).getByText("Easy")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Nutrition per serving" })).toBeInTheDocument();
    expect(screen.getByText("Calories").nextSibling).toHaveTextContent("561 kcal");
    expect(screen.getByText("Salt").nextSibling).toHaveTextContent("2.48 g");
    expect(screen.queryByText("Sugars")).not.toBeInTheDocument();
    expect(screen.getByText("Milk, Egg")).toBeInTheDocument();
    expect(screen.getByText("Saucepan")).toBeInTheDocument();
    expect(screen.getByText("Imported from Gousto on 06/12/2026.")).toBeInTheDocument();
  });

  it("says when an import has been edited", () => {
    render(<RecipeDetails recipe={{ ...IMPORTED, editedAt: 1 }} scale={1} />);
    expect(screen.getByText(/then edited\./)).toBeInTheDocument();
  });

  it("adds nothing for a recipe without the extra facts", () => {
    const { container } = render(<RecipeDetails recipe={BASE} scale={1} />);
    expect(container.querySelector(".recipe-facts, .recipe-extras, .recipe-provenance")).toBeNull();
  });
});

describe("RecipeMeta", () => {
  it("shows the time and, with no photo, the source flag", () => {
    render(<RecipeMeta recipe={IMPORTED} />);
    expect(screen.getByTitle("Total time")).toHaveTextContent("45 min");
    expect(screen.getByText("Gousto")).toHaveAttribute("data-brand", "gousto");
  });

  it("leaves the flag to the photo when there is one", () => {
    render(<RecipeMeta recipe={{ ...IMPORTED, thumbnail: "/recipe-images/a.jpg" }} />);
    expect(screen.queryByText("Gousto")).not.toBeInTheDocument();
    expect(screen.getByTitle("Total time")).toBeInTheDocument();
  });

  it("shows only the category line for a plain recipe", () => {
    render(<RecipeMeta recipe={{ ...BASE, servings: 4 }} />);
    expect(screen.getByText("Soup · serves 4")).toBeInTheDocument();
    expect(screen.queryByTitle("Total time")).not.toBeInTheDocument();
  });
});

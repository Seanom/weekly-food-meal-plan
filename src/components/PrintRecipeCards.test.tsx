import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { addToDay, emptyWeek } from "../thisWeek";
import type { Recipe } from "../types";
import { PrintRecipeCards } from "./PrintRecipeCards";

const stew: Recipe = {
  id: "1",
  name: "Beef Stew",
  category: "Beef",
  thumbnail: "https://example.com/stew.jpg",
  ingredients: [{ name: "Beef", measure: "500g" }],
  instructions: "Simmer it.",
};

const slaw: Recipe = { ...stew, id: "2", name: "Coleslaw", thumbnail: undefined, instructions: "Mix it." };

describe("PrintRecipeCards", () => {
  it("puts the photo to the left of the ingredients, with the method underneath", () => {
    const week = addToDay(emptyWeek(), "Monday", stew, "main");
    render(<PrintRecipeCards week={week} scale={1} people={5} />);

    const card = screen.getByRole("article");
    const body = card.querySelector(".print-card-body") as HTMLElement;
    const [photo, ingredients] = Array.from(body.children);
    const image = photo.querySelector("img");
    expect(photo).toHaveClass("print-card-image");
    expect(image).toHaveAttribute("src", "https://example.com/stew.jpg");
    expect(image).toHaveAttribute("loading", "eager");
    expect(within(ingredients as HTMLElement).getByRole("heading", { name: "Ingredients" })).toBeInTheDocument();

    // The method comes after the photo and ingredients, outside that row.
    const instructions = within(card).getByRole("heading", { name: "Instructions" });
    expect(body.contains(instructions)).toBe(false);
    expect(body.compareDocumentPosition(instructions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows just the ingredients when a recipe has no photo", () => {
    const week = addToDay(emptyWeek(), "Tuesday", slaw, "side");
    render(<PrintRecipeCards week={week} scale={1} people={1} />);

    const body = screen.getByRole("article").querySelector(".print-card-body") as HTMLElement;
    expect(body.querySelector("img")).toBeNull();
    expect(body.children).toHaveLength(1);
    expect(screen.getByText(/Tuesday · Side · quantities for 1 person$/)).toBeInTheDocument();
  });

  it("renders nothing for an empty week", () => {
    render(<PrintRecipeCards week={emptyWeek()} scale={1} people={5} />);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });
});

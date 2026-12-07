import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { recipeBadge } from "../brand";
import { MealImage } from "./MealImage";

describe("MealImage", () => {
  it("flags where a recipe came from", () => {
    render(<MealImage src="/recipe-images/a.jpg" alt="" className="meal-image" badge={recipeBadge({ brand: "hellofresh" })} />);
    const flag = screen.getByText("HelloFresh");
    expect(flag).toHaveAttribute("data-brand", "hellofresh");
    expect(flag).toHaveAttribute("title", "Recipe from HelloFresh");
    expect(screen.queryByText("Stock photo")).not.toBeInTheDocument();
  });

  it("shows no flag without a badge", () => {
    render(<MealImage src="/recipe-images/a.jpg" alt="" className="meal-image" />);
    expect(screen.queryByText("HelloFresh")).not.toBeInTheDocument();
  });

  it("keeps the stock-photo note, and shows both when both apply", () => {
    const stock = "https://www.themealdb.com/images/media/meals/abc/1760000000.jpg";
    render(<MealImage src={stock} alt="" className="meal-image" badge={recipeBadge({ brand: "gousto" })} />);
    expect(screen.getByText("Stock photo")).toBeInTheDocument();
    expect(screen.getByText("Gousto")).toBeInTheDocument();
  });
});

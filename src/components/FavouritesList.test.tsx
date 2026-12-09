import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Favourite } from "../favourites";
import { FavouritesList } from "./FavouritesList";

const favourite = (id: string, name: string): Favourite => ({
  savedAt: Date.UTC(2026, 11, 1),
  recipe: { id, name, category: "Beef", ingredients: [{ name: "Beef", measure: "500g" }] },
});

function setup(favourites: Favourite[]) {
  const onRemove = vi.fn();
  const onAddToDay = vi.fn();
  render(
    <FavouritesList
      favourites={favourites}
      scale={1}
      onRemove={onRemove}
      onAddToDay={onAddToDay}
    />,
  );
  return { onRemove, onAddToDay };
}

describe("FavouritesList", () => {
  it("tells you when there are no favourites", () => {
    setup([]);
    expect(screen.getByText(/No favourites yet/)).toBeInTheDocument();
  });

  it("adds a favourite to a chosen day as a main", () => {
    const stew = favourite("1", "Beef Stew");
    const { onAddToDay } = setup([stew, favourite("2", "Fish Pie")]);

    fireEvent.change(screen.getByLabelText("Day for Beef Stew"), { target: { value: "Saturday" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Beef Stew to Saturday as main" }));

    expect(onAddToDay).toHaveBeenCalledWith(stew.recipe, "Saturday", "main");
    expect(screen.getByText("Added to Saturday as main.")).toBeInTheDocument();
  });

  it("adds a favourite as a side, and each card keeps its own day", () => {
    const slaw = favourite("3", "Coleslaw");
    const { onAddToDay } = setup([favourite("1", "Beef Stew"), slaw]);

    fireEvent.change(screen.getByLabelText("Day for Beef Stew"), { target: { value: "Tuesday" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Coleslaw to Monday as side" }));

    expect(onAddToDay).toHaveBeenCalledWith(slaw.recipe, "Monday", "side");
    expect(screen.getByLabelText("Day for Beef Stew")).toHaveValue("Tuesday");
  });

  it("still removes a favourite", () => {
    const stew = favourite("1", "Beef Stew");
    const { onRemove } = setup([stew]);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledWith(stew.recipe);
  });
});

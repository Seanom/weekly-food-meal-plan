import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DAYS, type Recipe, type SidePlan, type WeekPlan } from "../types";
import { WeekGrid } from "./WeekGrid";

const recipe = (id: string, name: string, category = "Beef"): Recipe => ({
  id,
  name,
  category,
  thumbnail: `https://example.com/${id}.jpg`,
  ingredients: [{ name: "Salt", measure: "1 tsp" }],
});

function setup(sidePlan: SidePlan) {
  const plan = Object.fromEntries(
    DAYS.map((day) => [day, { dinner: recipe(`m-${day}`, `Main ${day}`) }]),
  ) as WeekPlan;
  const onSwap = vi.fn();
  const onToggleFavourite = vi.fn();
  render(
    <WeekGrid
      plan={plan}
      sidePlan={sidePlan}
      onSwap={onSwap}
      favouriteIds={new Set()}
      onToggleFavourite={onToggleFavourite}
    />,
  );
  return { onSwap, onToggleFavourite };
}

describe("WeekGrid", () => {
  it("notes a stock photo in the corner of the image", () => {
    const plan = Object.fromEntries(
      DAYS.map((day) => [day, { dinner: recipe(`m-${day}`, `Main ${day}`) }]),
    ) as WeekPlan;
    plan.Monday.dinner = {
      ...recipe("53099", "Aussie Burgers"),
      thumbnail: "https://www.themealdb.com/images/media/meals/44bzep1761848278.jpg",
    };
    render(
      <WeekGrid plan={plan} sidePlan={{}} onSwap={vi.fn()} favouriteIds={new Set()} onToggleFavourite={vi.fn()} />,
    );
    const photo = screen.getByAltText("Aussie Burgers").parentElement;
    expect(photo).toHaveTextContent("Stock photo");
  });

  it("shows the side with its image on the card", () => {
    setup({ Monday: recipe("s1", "Garlic Potatoes", "Side") });
    expect(screen.getByText("Garlic Potatoes")).toBeInTheDocument();
    expect(screen.getByAltText("Garlic Potatoes")).toHaveAttribute(
      "src",
      "https://example.com/s1.jpg",
    );
  });

  it("offers separate swaps for the main, the side and both", () => {
    const { onSwap } = setup({ Monday: recipe("s1", "Garlic Potatoes", "Side") });
    fireEvent.click(screen.getByRole("button", { name: "Swap main on Monday" }));
    fireEvent.click(screen.getByRole("button", { name: "Swap side on Monday" }));
    fireEvent.click(screen.getByRole("button", { name: "Swap both on Monday" }));
    expect(onSwap.mock.calls).toEqual([
      ["Monday", "dinner", "main"],
      ["Monday", "dinner", "side"],
      ["Monday", "dinner", "both"],
    ]);
  });

  it("only offers swapping the main on days without a side", () => {
    setup({});
    expect(screen.getAllByRole("button", { name: /Swap main on/ })).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /Swap side on/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Swap both on/ })).not.toBeInTheDocument();
  });

  it("lets you save the side as well as the main", () => {
    const side = recipe("s1", "Garlic Potatoes", "Side");
    const { onToggleFavourite } = setup({ Monday: side });
    fireEvent.click(screen.getByRole("button", { name: "Save Garlic Potatoes to favourites" }));
    expect(onToggleFavourite).toHaveBeenCalledWith(side);
  });
});

describe("recipe about section", () => {
  it("shows cuisine, tags and links from TheMealDB", () => {
    const withInfo: Recipe = {
      ...recipe("m1", "Teriyaki Chicken Casserole", "Chicken"),
      area: "Japanese",
      tags: ["Meat", "Casserole"],
      youtube: "https://www.youtube.com/watch?v=abc",
      source: "https://example.com/teriyaki",
    };
    const plan = Object.fromEntries(
      DAYS.map((day) => [day, { dinner: day === "Monday" ? withInfo : recipe(`m-${day}`, `Main ${day}`) }]),
    ) as WeekPlan;
    render(
      <WeekGrid
        plan={plan}
        sidePlan={{}}
        onSwap={vi.fn()}
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    expect(screen.getByText("Chicken · Japanese")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Tags" })).toHaveTextContent("Meat");
    expect(screen.getByText("Casserole")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Watch on YouTube" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=abc",
    );
    expect(screen.getByRole("link", { name: "Original source" })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
  });

  it("shows category, cuisine and tags on the card, not only in the recipe", () => {
    const tagged: Recipe = {
      ...recipe("t1", "Vegan Lasagna", "Vegan"),
      area: "Italian",
      tags: ["Pasta", "Baking"],
    };
    render(
      <WeekGrid
        plan={Object.fromEntries(DAYS.map((d) => [d, { dinner: tagged }])) as WeekPlan}
        sidePlan={{}}
        onSwap={vi.fn()}
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    expect(screen.getAllByText("Vegan · Italian")[0]).toBeVisible();
    expect(screen.getAllByText("Baking")[0]).toBeVisible();
  });
});

describe("empty week mode", () => {
  const emptyPlan = Object.fromEntries(DAYS.map((day) => [day, {}])) as WeekPlan;

  function setupEmpty(plan: WeekPlan, sidePlan: SidePlan = {}) {
    const onRemove = vi.fn();
    render(
      <WeekGrid
        plan={plan}
        sidePlan={sidePlan}
        showEmpty
        onRemove={onRemove}
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    return { onRemove };
  }

  it("shows every day with empty main and side slots", () => {
    setupEmpty(emptyPlan);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(7);
    expect(screen.getAllByText("Nothing planned yet")).toHaveLength(7);
    expect(screen.getAllByText("No side yet")).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /Swap/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
  });

  it("shows what is planned and keeps the other slot empty", () => {
    setupEmpty({ ...emptyPlan, Monday: { dinner: recipe("m1", "Beef Stew") } });
    expect(screen.getByText("Beef Stew")).toBeInTheDocument();
    expect(screen.getAllByText("Nothing planned yet")).toHaveLength(6);
    expect(screen.getAllByText("No side yet")).toHaveLength(7);
  });

  it("shows a side on a day that has no main yet", () => {
    setupEmpty(emptyPlan, { Tuesday: recipe("s1", "Coleslaw", "Side") });
    expect(screen.getByText("Coleslaw")).toBeInTheDocument();
    expect(screen.getAllByText("Nothing planned yet")).toHaveLength(7);
    expect(screen.getAllByText("No side yet")).toHaveLength(6);
  });

  it("removes a main or a side", () => {
    const { onRemove } = setupEmpty(
      { ...emptyPlan, Monday: { dinner: recipe("m1", "Beef Stew") } },
      { Monday: recipe("s1", "Coleslaw", "Side") },
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove main from Monday" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove side from Monday" }));
    expect(onRemove.mock.calls).toEqual([
      ["Monday", "main"],
      ["Monday", "side"],
    ]);
  });
});

describe("dragging dishes between days", () => {
  const emptyPlan = Object.fromEntries(DAYS.map((day) => [day, {}])) as WeekPlan;
  const dataTransfer = () => ({ setData: vi.fn(), effectAllowed: "", dropEffect: "" });

  function setupDrag() {
    const onMove = vi.fn();
    render(
      <WeekGrid
        plan={{ ...emptyPlan, Monday: { dinner: recipe("m1", "Beef Stew") } }}
        sidePlan={{ Monday: recipe("s1", "Coleslaw", "Side") }}
        showEmpty
        onMove={onMove}
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    return { onMove };
  }

  it("only lets planned dishes be dragged", () => {
    setupDrag();
    expect(screen.getByRole("group", { name: "Monday main" })).toHaveAttribute("draggable", "true");
    expect(screen.getByRole("group", { name: "Monday side" })).toHaveAttribute("draggable", "true");
    expect(screen.getByRole("group", { name: "Tuesday main" })).toHaveAttribute("draggable", "false");
  });

  it("moves a main onto another day's main slot", () => {
    const { onMove } = setupDrag();
    fireEvent.dragStart(screen.getByRole("group", { name: "Monday main" }), {
      dataTransfer: dataTransfer(),
    });
    const target = screen.getByRole("group", { name: "Wednesday main" });
    // Dropping is allowed, so dragover is cancelled and the slot is highlighted.
    expect(fireEvent.dragOver(target, { dataTransfer: dataTransfer() })).toBe(false);
    expect(target).toHaveClass("drop-over");
    fireEvent.drop(target, { dataTransfer: dataTransfer() });

    expect(onMove).toHaveBeenCalledWith(
      { day: "Monday", slot: "main" },
      { day: "Wednesday", slot: "main" },
    );
    expect(target).not.toHaveClass("drop-over");
  });

  it("moves a side onto another day's side slot", () => {
    const { onMove } = setupDrag();
    fireEvent.dragStart(screen.getByRole("group", { name: "Monday side" }), {
      dataTransfer: dataTransfer(),
    });
    fireEvent.drop(screen.getByRole("group", { name: "Friday side" }), {
      dataTransfer: dataTransfer(),
    });
    expect(onMove).toHaveBeenCalledWith(
      { day: "Monday", slot: "side" },
      { day: "Friday", slot: "side" },
    );
  });

  it("does not allow a main to be dropped on a side slot or back on its own day", () => {
    const { onMove } = setupDrag();
    fireEvent.dragStart(screen.getByRole("group", { name: "Monday main" }), {
      dataTransfer: dataTransfer(),
    });
    const sideSlot = screen.getByRole("group", { name: "Tuesday side" });
    expect(fireEvent.dragOver(sideSlot, { dataTransfer: dataTransfer() })).toBe(true);
    fireEvent.drop(sideSlot, { dataTransfer: dataTransfer() });
    fireEvent.drop(screen.getByRole("group", { name: "Monday main" }), {
      dataTransfer: dataTransfer(),
    });
    expect(onMove).not.toHaveBeenCalled();
  });

  it("stops accepting drops once the drag ends", () => {
    const { onMove } = setupDrag();
    const source = screen.getByRole("group", { name: "Monday main" });
    fireEvent.dragStart(source, { dataTransfer: dataTransfer() });
    fireEvent.dragEnd(source);
    fireEvent.drop(screen.getByRole("group", { name: "Tuesday main" }), {
      dataTransfer: dataTransfer(),
    });
    expect(onMove).not.toHaveBeenCalled();
  });

  it("is not draggable when moving is not offered", () => {
    render(
      <WeekGrid
        plan={{ ...emptyPlan, Monday: { dinner: recipe("m1", "Beef Stew") } }}
        sidePlan={{}}
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    expect(screen.getByRole("group", { name: "Monday main" })).not.toHaveAttribute("draggable");
  });
});

describe("move or copy with the day picker", () => {
  /** The controls stay hidden until the Options button for that dish is pressed. */
  const openOptions = (slot: "main" | "side", name: string, day = "Monday") =>
    fireEvent.click(screen.getByRole("button", { name: `Options for ${slot} ${name} on ${day}` }));

  const emptyPlan = Object.fromEntries(DAYS.map((day) => [day, {}])) as WeekPlan;

  function setupPicker(withCopy = true) {
    const onMove = vi.fn();
    const onCopy = vi.fn();
    render(
      <WeekGrid
        plan={{ ...emptyPlan, Monday: { dinner: recipe("m1", "Beef Stew") } }}
        sidePlan={{ Monday: recipe("s1", "Coleslaw", "Side") }}
        showEmpty
        onMove={onMove}
        onCopy={withCopy ? onCopy : undefined}
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    return { onMove, onCopy };
  }

  it("moves a main to the chosen day", () => {
    const { onMove } = setupPicker();
    openOptions("main", "Beef Stew");
    fireEvent.change(screen.getByLabelText("Move or copy main Beef Stew on Monday to"), {
      target: { value: "Thursday" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Move main Beef Stew from Monday to Thursday" }));
    expect(onMove).toHaveBeenCalledWith(
      { day: "Monday", slot: "main" },
      { day: "Thursday", slot: "main" },
    );
  });

  it("copies a side to the chosen day and confirms it", () => {
    const { onCopy, onMove } = setupPicker();
    openOptions("side", "Coleslaw");
    // The first day offered is the first one that is not the current day.
    fireEvent.click(screen.getByRole("button", { name: "Copy side Coleslaw from Monday to Tuesday" }));
    expect(onCopy).toHaveBeenCalledWith(
      { day: "Monday", slot: "side" },
      { day: "Tuesday", slot: "side" },
    );
    expect(onMove).not.toHaveBeenCalled();
    expect(screen.getByText("Copied side to Tuesday.")).toBeInTheDocument();
  });

  it("does not offer the dish's own day", () => {
    setupPicker();
    openOptions("main", "Beef Stew");
    const select = screen.getByLabelText("Move or copy main Beef Stew on Monday to");
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(options).not.toContain("Monday");
    expect(options).toHaveLength(6);
  });

  it("offers only Move when copying is not enabled, and nothing on empty slots", () => {
    setupPicker(false);
    openOptions("main", "Beef Stew");
    openOptions("side", "Coleslaw");
    expect(screen.getByRole("button", { name: /^Move main Beef Stew/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Copy/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Move / })).toHaveLength(2);
  });

  it("names the main or side in every label so the two sets of controls can be told apart", () => {
    setupPicker();
    openOptions("main", "Beef Stew");
    openOptions("side", "Coleslaw");
    const mainControls = within(screen.getByRole("group", { name: "Move or copy main on Monday" }));
    const sideControls = within(screen.getByRole("group", { name: "Move or copy side on Monday" }));

    expect(mainControls.getByRole("button", { name: /^Move main Beef Stew/ })).toHaveTextContent("Move main");
    expect(mainControls.getByRole("button", { name: /^Copy main Beef Stew/ })).toHaveTextContent("Copy main");
    expect(sideControls.getByRole("button", { name: /^Move side Coleslaw/ })).toHaveTextContent("Move side");
    // The day picker sits on its own line above the group of buttons.
    expect(screen.getByLabelText("Move or copy side Coleslaw on Monday to")).toBeInTheDocument();
    expect(sideControls.queryByLabelText(/Coleslaw on Monday to/)).not.toBeInTheDocument();
    expect(mainControls.queryByLabelText(/Coleslaw/)).not.toBeInTheDocument();
  });

  it("announces the copy confirmation politely", () => {
    setupPicker();
    openOptions("main", "Beef Stew");
    fireEvent.click(screen.getByRole("button", { name: "Copy main Beef Stew from Monday to Tuesday" }));
    expect(screen.getByText("Copied main to Tuesday.")).toHaveAttribute("aria-live", "polite");
  });

  it("puts Move, Copy and Remove in one group on one row", () => {
    const onRemove = vi.fn();
    render(
      <WeekGrid
        plan={{ ...emptyPlan, Monday: { dinner: recipe("m1", "Beef Stew") } }}
        sidePlan={{ Monday: recipe("s1", "Coleslaw", "Side") }}
        showEmpty
        onMove={vi.fn()}
        onCopy={vi.fn()}
        onRemove={onRemove}
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Options for main Beef Stew on Monday" }));
    fireEvent.click(screen.getByRole("button", { name: "Options for side Coleslaw on Monday" }));
    const main = within(screen.getByRole("group", { name: "Move, copy or remove main on Monday" }));
    const side = within(screen.getByRole("group", { name: "Move, copy or remove side on Monday" }));

    expect(main.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Move main",
      "Copy main",
      "Remove main",
    ]);
    expect(side.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Move side",
      "Copy side",
      "Remove side",
    ]);

    fireEvent.click(main.getByRole("button", { name: "Remove main from Monday" }));
    fireEvent.click(side.getByRole("button", { name: "Remove side from Monday" }));
    expect(onRemove.mock.calls).toEqual([
      ["Monday", "main"],
      ["Monday", "side"],
    ]);
    // Remove is not repeated as a separate row.
    expect(screen.getAllByRole("button", { name: /^Remove / })).toHaveLength(2);
  });

  it("hides the controls until Options is pressed, and hides them again on a second press", () => {
    setupPicker();
    const toggle = screen.getByRole("button", { name: "Options for main Beef Stew on Monday" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: /^Move main/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Move or copy main on Monday" })).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls");
    expect(screen.getByRole("button", { name: /^Move main/ })).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: /^Move main/ })).not.toBeInTheDocument();
  });

  it("has one Options button for each planned dish, and none for empty slots", () => {
    setupPicker();
    expect(screen.getAllByRole("button", { name: /^Options for / })).toHaveLength(2);
  });
});


describe("recipe headings", () => {
  const emptyPlan = Object.fromEntries(DAYS.map((day) => [day, {}])) as WeekPlan;

  it("names the main as well as the side in View recipe, so a printed recipe says what it is", () => {
    render(
      <WeekGrid
        plan={{ ...emptyPlan, Monday: { dinner: recipe("m1", "Beef Stew") } }}
        sidePlan={{ Monday: recipe("s1", "Coleslaw", "Side") }}
        showEmpty
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { name: "Main: Beef Stew" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Side: Coleslaw" })).toBeInTheDocument();
  });

  it("names the main even when there is no side", () => {
    render(
      <WeekGrid
        plan={{ ...emptyPlan, Monday: { dinner: recipe("m1", "Beef Stew") } }}
        sidePlan={{}}
        showEmpty
        favouriteIds={new Set()}
        onToggleFavourite={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { name: "Main: Beef Stew" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^Side:/ })).not.toBeInTheDocument();
  });
});

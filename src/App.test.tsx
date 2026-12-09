import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Recipe } from "./types";

vi.mock("./api/mealdb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/mealdb")>()),
  fetchRecipePools: vi.fn(),
  fetchPlannerPool: vi.fn(),
  searchRecipes: vi.fn(),
  browseKind: vi.fn(),
}));
import { fetchPlannerPool, fetchRecipePools, searchRecipes } from "./api/mealdb";

const dish = (id: string, name: string, category = "Chicken"): Recipe => ({
  id,
  name,
  category,
  ingredients: [{ name: "Chicken breast", measure: "300g" }],
});

const mains = Array.from({ length: 10 }, (_, i) => dish(`m${i}`, `Main dish ${i}`));
const stew = dish("s1", "Beef Stew", "Beef");
const slaw = dish("s2", "Coleslaw", "Side");

/** Renders the app and lets the recipe load finish, so state updates land inside act. */
async function renderApp() {
  const result = render(<App />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return result;
}

function weekRegion() {
  return within(screen.getByRole("region", { name: "Weekly meal plan" }));
}

function tab(name: RegExp | string) {
  return within(screen.getByRole("navigation", { name: "View" })).getByRole("button", { name });
}

async function openSearchAndAdd(label: string, day: string, as: "main" | "side", term: string) {
  fireEvent.click(tab("Search"));
  fireEvent.change(screen.getByLabelText("Search recipes"), { target: { value: term } });
  const form = screen.getByLabelText("Search recipes").closest("form") as HTMLFormElement;
  fireEvent.click(within(form).getByRole("button", { name: "Search" }));
  await screen.findByLabelText(`Day for ${label}`);
  fireEvent.change(screen.getByLabelText(`Day for ${label}`), { target: { value: day } });
  fireEvent.click(screen.getByRole("button", { name: `Add ${label} to ${day} as ${as}` }));
}

describe("App: Recipe box tab", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(fetchRecipePools).mockReset();
    vi.mocked(fetchRecipePools).mockResolvedValue({ mains, sides: [] });
    vi.mocked(searchRecipes).mockReset();
    vi.mocked(searchRecipes).mockResolvedValue([]);
  });

  it("has its own tab, separate from Search", async () => {
    await renderApp();
    fireEvent.click(tab("Search"));
    expect(screen.getByRole("searchbox", { name: "Search recipes" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Recipe box" })).not.toBeInTheDocument();

    fireEvent.click(tab("Recipe box"));
    expect(tab("Recipe box")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: "Recipe box" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pork cheeseburger rice bowl" })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Search recipes" })).not.toBeInTheDocument();
  });
});

describe("App: Suggested and This week", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(fetchRecipePools).mockReset();
    vi.mocked(fetchRecipePools).mockResolvedValue({ mains, sides: [] });
    vi.mocked(fetchPlannerPool).mockReset();
    vi.mocked(fetchPlannerPool).mockResolvedValue({ mains, sides: [] });
    vi.mocked(searchRecipes).mockReset();
    vi.mocked(searchRecipes).mockResolvedValue([stew, slaw]);
  });

  it("opens on Suggested when nothing is planned, and This week starts empty", async () => {
    await renderApp();
    expect(tab("Suggested")).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("button", { name: "Swap main on Monday" })).toBeInTheDocument();

    fireEvent.click(tab("This week"));
    expect(screen.getAllByText("Nothing planned yet")).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /Swap/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Shopping list" })).not.toBeInTheDocument();
  });

  it("adds dishes from Search to chosen days", async () => {
    await renderApp();
    await screen.findByRole("button", { name: "Swap main on Monday" });

    await openSearchAndAdd("Beef Stew", "Wednesday", "main", "beef");
    expect(screen.getByText("Added to Wednesday as main.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add Coleslaw to Monday as side" }));

    fireEvent.click(tab("This week"));
    expect(weekRegion().getByText("Beef Stew")).toBeInTheDocument();
    expect(weekRegion().getByText("Coleslaw")).toBeInTheDocument();
    expect(screen.getAllByText("Nothing planned yet")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Options for main Beef Stew on Wednesday" }));
    expect(screen.getByRole("button", { name: "Remove main from Wednesday" })).toBeInTheDocument();
  });

  it("removes a dish and clears the week", async () => {
    await renderApp();
    await openSearchAndAdd("Beef Stew", "Friday", "main", "beef");
    fireEvent.click(tab("This week"));

    fireEvent.click(screen.getByRole("button", { name: "Options for main Beef Stew on Friday" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove main from Friday" }));
    expect(screen.getAllByText("Nothing planned yet")).toHaveLength(7);

    expect(screen.getByRole("button", { name: "Clear week" })).toBeDisabled();
    fireEvent.click(tab("Search"));
    fireEvent.click(screen.getByRole("button", { name: "Add Beef Stew to Friday as main" }));
    fireEvent.click(tab("This week"));
    expect(screen.getByRole("button", { name: "Clear week" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Clear week" }));
    // Nothing is cleared until the user confirms.
    expect(weekRegion().getByText("Beef Stew")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(weekRegion().getByText("Beef Stew")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear week" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm clear" }));
    expect(screen.getAllByText("Nothing planned yet")).toHaveLength(7);
  });

  it("remembers the week after a reload and opens on it", async () => {
    const first = await renderApp();
    await openSearchAndAdd("Beef Stew", "Tuesday", "main", "beef");
    first.unmount();

    await renderApp();
    expect(tab("This week")).toHaveAttribute("aria-pressed", "true");
    expect(weekRegion().getByText("Beef Stew")).toBeInTheDocument();
  });

  it("fills only the empty days from the Planner and keeps your dishes", async () => {
    await renderApp();
    await openSearchAndAdd("Beef Stew", "Thursday", "main", "beef");

    fireEvent.click(tab("Planner"));
    const generate = await screen.findByRole("button", { name: "Generate menu" });
    await waitFor(() => expect(generate).toBeEnabled());
    fireEvent.click(generate);
    fireEvent.click(await screen.findByRole("button", { name: "Fill this week" }));

    expect(tab("This week")).toHaveAttribute("aria-pressed", "true");
    expect(weekRegion().getByText("Beef Stew")).toBeInTheDocument();
    expect(screen.queryAllByText("Nothing planned yet")).toHaveLength(0);
    expect(screen.getAllByRole("button", { name: /^Options for main/ })).toHaveLength(7);
  });
});

/** The name of the first main on the Suggested tab. */
function suggestedMainName(): string {
  const label = screen
    .getAllByRole("button", { name: /^Add .* as main$/ })
    .map((b) => b.getAttribute("aria-label") ?? "")
    .find((l) => l.includes(" to "))!;
  return label.replace(/^Add (.*) to .* as main$/, "$1");
}

describe("App: shuffle, suggestions and printing", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(fetchRecipePools).mockReset();
    vi.mocked(fetchRecipePools).mockResolvedValue({ mains, sides: [] });
  });

  it("shuffles a random week into the empty days and keeps dishes already chosen", async () => {
    await renderApp();
    fireEvent.click(tab("This week"));
    expect(screen.getByRole("button", { name: "Shuffle empty days" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Shuffle empty days" }));
    expect(screen.queryAllByText("Nothing planned yet")).toHaveLength(0);
    expect(screen.getAllByRole("button", { name: /^Options for main/ })).toHaveLength(7);
    // The test pool has no side dishes, so only the seven mains are filled.
    expect(screen.getByText("7 of 14 slots planned.")).toBeInTheDocument();
  });

  it("keeps a dish you chose when shuffling the rest", async () => {
    await renderApp();
    fireEvent.click(tab("Suggested"));
    const name = suggestedMainName();
    fireEvent.change(screen.getByLabelText(`Day for main ${name}`), { target: { value: "Friday" } });
    fireEvent.click(screen.getByRole("button", { name: `Add ${name} to Friday as main` }));

    fireEvent.click(tab("This week"));
    fireEvent.click(screen.getByRole("button", { name: "Shuffle empty days" }));
    // The shuffle may pick the same dish for another day, so check Friday itself.
    const friday = weekRegion().getByRole("heading", { name: "Friday" }).closest("article")!;
    expect(within(friday).getByText(name)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Options for main/ })).toHaveLength(7);
  });

  it("adds a suggestion to a different day from the Suggested tab", async () => {
    await renderApp();
    fireEvent.click(tab("Suggested"));
    const name = suggestedMainName();

    fireEvent.change(screen.getByLabelText(`Day for main ${name}`), { target: { value: "Sunday" } });
    fireEvent.click(screen.getByRole("button", { name: `Add ${name} to Sunday as main` }));
    expect(screen.getByText("Added to Sunday as main.")).toBeInTheDocument();

    fireEvent.click(tab("This week"));
    expect(weekRegion().getByText(name)).toBeInTheDocument();
  });

  it("prints the shopping list, then a recipe card for each main and side", async () => {
    await renderApp();
    fireEvent.click(tab("This week"));
    fireEvent.click(screen.getByRole("button", { name: "Shuffle empty days" }));

    // The printed cards are always in the page but only displayed when printing.
    const cards = screen.getByRole("region", { name: "Recipe cards for printing" });
    expect(within(cards).getAllByRole("article")).toHaveLength(7);
    expect(within(cards).getAllByRole("heading", { level: 2, name: /^Main: / })).toHaveLength(7);
    expect(within(cards).getAllByRole("heading", { name: "Ingredients" })).toHaveLength(7);
    expect(screen.getByRole("button", { name: "Print list and recipes" })).toBeEnabled();
    expect(screen.queryByRole("region", { name: "Printed menu" })).not.toBeInTheDocument();
  });

  it("includes sides on their own cards, after the main for that day", async () => {
    vi.mocked(searchRecipes).mockResolvedValue([stew, slaw]);
    await renderApp();
    await openSearchAndAdd("Beef Stew", "Tuesday", "main", "beef");
    fireEvent.change(screen.getByLabelText("Day for Coleslaw"), { target: { value: "Tuesday" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Coleslaw to Tuesday as side" }));
    fireEvent.click(tab("This week"));

    const cards = within(screen.getByRole("region", { name: "Recipe cards for printing" }));
    const headings = cards.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Main: Beef Stew", "Side: Coleslaw"]);
    expect(cards.getByText(/Tuesday · Side · quantities for 5 people/)).toBeInTheDocument();
  });
});

describe("App: Favourites to This week", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(fetchRecipePools).mockReset();
    vi.mocked(fetchRecipePools).mockResolvedValue({ mains, sides: [] });
  });

  it("adds a favourite to a day on This week", async () => {
    localStorage.setItem(
      "meal-plan:favourites",
      JSON.stringify([{ recipe: dish("f1", "Kids Fish Fingers", "Seafood"), savedAt: 1 }]),
    );
    await renderApp();

    fireEvent.click(tab(/Favourites/));
    fireEvent.change(screen.getByLabelText("Day for Kids Fish Fingers"), {
      target: { value: "Thursday" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Kids Fish Fingers to Thursday as main" }));

    fireEvent.click(tab("This week"));
    const thursday = weekRegion().getByRole("heading", { name: "Thursday" }).closest("article")!;
    expect(within(thursday).getByText("Kids Fish Fingers")).toBeInTheDocument();
  });
});

describe("App: dragging dishes between days", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(fetchRecipePools).mockReset();
    vi.mocked(fetchRecipePools).mockResolvedValue({ mains, sides: [] });
    vi.mocked(searchRecipes).mockReset();
    vi.mocked(searchRecipes).mockResolvedValue([stew, slaw]);
  });

  it("moves a main and a side to other days and keeps them after a reload", async () => {
    const first = await renderApp();
    await openSearchAndAdd("Beef Stew", "Monday", "main", "beef");
    fireEvent.click(screen.getByRole("button", { name: "Add Coleslaw to Monday as side" }));
    fireEvent.click(tab("This week"));

    const dt = { setData: vi.fn(), effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(screen.getByRole("group", { name: "Monday main" }), { dataTransfer: dt });
    fireEvent.drop(screen.getByRole("group", { name: "Thursday main" }), { dataTransfer: dt });
    fireEvent.dragStart(screen.getByRole("group", { name: "Monday side" }), { dataTransfer: dt });
    fireEvent.drop(screen.getByRole("group", { name: "Saturday side" }), { dataTransfer: dt });

    const inDay = (day: string) =>
      within(weekRegion().getByRole("heading", { name: day }).closest("article")!);
    expect(inDay("Thursday").getByText("Beef Stew")).toBeInTheDocument();
    expect(inDay("Saturday").getByText("Coleslaw")).toBeInTheDocument();
    expect(inDay("Monday").queryByText("Beef Stew")).not.toBeInTheDocument();
    expect(inDay("Monday").queryByText("Coleslaw")).not.toBeInTheDocument();

    first.unmount();
    await renderApp();
    expect(inDay("Thursday").getByText("Beef Stew")).toBeInTheDocument();
  });
});

describe("App: move and copy with the day picker", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(fetchRecipePools).mockReset();
    vi.mocked(fetchRecipePools).mockResolvedValue({ mains, sides: [] });
    vi.mocked(searchRecipes).mockReset();
    vi.mocked(searchRecipes).mockResolvedValue([stew, slaw]);
  });

  const inDay = (day: string) =>
    within(weekRegion().getByRole("heading", { name: day }).closest("article")!);

  it("copies a dish to another day, then moves the copy again", async () => {
    await renderApp();
    await openSearchAndAdd("Beef Stew", "Monday", "main", "beef");
    fireEvent.click(tab("This week"));

    fireEvent.click(screen.getByRole("button", { name: "Options for main Beef Stew on Monday" }));
    fireEvent.change(screen.getByLabelText("Move or copy main Beef Stew on Monday to"), {
      target: { value: "Wednesday" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy main Beef Stew from Monday to Wednesday" }));
    expect(inDay("Monday").getByText("Beef Stew")).toBeInTheDocument();
    expect(inDay("Wednesday").getByText("Beef Stew")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Options for main Beef Stew on Wednesday" }));
    fireEvent.change(screen.getByLabelText("Move or copy main Beef Stew on Wednesday to"), {
      target: { value: "Sunday" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Move main Beef Stew from Wednesday to Sunday" }));
    expect(inDay("Wednesday").queryByText("Beef Stew")).not.toBeInTheDocument();
    expect(inDay("Sunday").getByText("Beef Stew")).toBeInTheDocument();
    expect(inDay("Monday").getByText("Beef Stew")).toBeInTheDocument();
  });
});

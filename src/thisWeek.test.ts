import { beforeEach, describe, expect, it } from "vitest";
import { DAYS, type Recipe, type SidePlan, type WeekPlan } from "./types";
import {
  addToDay,
  copyInWeek,
  countFilled,
  emptyWeek,
  fillEmptySlots,
  loadThisWeek,
  moveInWeek,
  removeFromDay,
  saveThisWeek,
} from "./thisWeek";

const recipe = (id: string): Recipe => ({
  id,
  name: `Recipe ${id}`,
  category: "Test",
  ingredients: [{ name: "Salt", measure: "1 tsp" }],
});

describe("thisWeek", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts with every day empty", () => {
    const week = emptyWeek();
    expect(DAYS.every((day) => week.plan[day].dinner === undefined)).toBe(true);
    expect(week.sides).toEqual({});
    expect(countFilled(week)).toBe(0);
  });

  it("adds a main and a side to a day without touching other days or the input", () => {
    const start = emptyWeek();
    const next = addToDay(addToDay(start, "Tuesday", recipe("m"), "main"), "Tuesday", recipe("s"), "side");
    expect(next.plan.Tuesday.dinner?.id).toBe("m");
    expect(next.sides.Tuesday?.id).toBe("s");
    expect(next.plan.Monday.dinner).toBeUndefined();
    expect(start.plan.Tuesday.dinner).toBeUndefined();
    expect(countFilled(next)).toBe(2);
  });

  it("replaces what is already in a slot", () => {
    const first = addToDay(emptyWeek(), "Monday", recipe("a"), "main");
    const second = addToDay(first, "Monday", recipe("b"), "main");
    expect(second.plan.Monday.dinner?.id).toBe("b");
  });

  it("removes a main or a side", () => {
    const full = addToDay(addToDay(emptyWeek(), "Monday", recipe("m"), "main"), "Monday", recipe("s"), "side");
    const noMain = removeFromDay(full, "Monday", "main");
    expect(noMain.plan.Monday.dinner).toBeUndefined();
    expect(noMain.sides.Monday?.id).toBe("s");
    const noSide = removeFromDay(full, "Monday", "side");
    expect(noSide.sides.Monday).toBeUndefined();
    expect(noSide.plan.Monday.dinner?.id).toBe("m");
  });

  it("fills only the empty slots from a menu and keeps what you chose", () => {
    const menu = Object.fromEntries(
      DAYS.map((day) => [day, { dinner: recipe(`menu-${day}`) }]),
    ) as WeekPlan;
    const menuSides: SidePlan = Object.fromEntries(
      DAYS.map((day) => [day, recipe(`side-${day}`)]),
    );
    const mine = addToDay(emptyWeek(), "Wednesday", recipe("mine"), "main");

    const filled = fillEmptySlots(mine, menu, menuSides);

    expect(filled.plan.Wednesday.dinner?.id).toBe("mine");
    expect(filled.plan.Monday.dinner?.id).toBe("menu-Monday");
    expect(filled.sides.Wednesday?.id).toBe("side-Wednesday");
    expect(countFilled(filled)).toBe(14);
  });

  it("saves and loads the week", () => {
    const week = addToDay(emptyWeek(), "Friday", recipe("f"), "main");
    saveThisWeek(week);
    expect(loadThisWeek().plan.Friday.dinner?.id).toBe("f");
  });

  it("gives an empty week when saved data is missing or invalid", () => {
    expect(countFilled(loadThisWeek())).toBe(0);
    localStorage.setItem("meal-plan:this-week", "not json");
    expect(countFilled(loadThisWeek())).toBe(0);
    localStorage.setItem(
      "meal-plan:this-week",
      JSON.stringify({ plan: { Monday: { dinner: { nope: true } } }, sides: { Monday: 5 } }),
    );
    expect(countFilled(loadThisWeek())).toBe(0);
  });

  describe("moveInWeek", () => {
    const planned = () =>
      addToDay(
        addToDay(
          addToDay(emptyWeek(), "Monday", recipe("mon"), "main"),
          "Tuesday",
          recipe("tue"),
          "main",
        ),
        "Monday",
        recipe("slaw"),
        "side",
      );

    it("moves a main to an empty day", () => {
      const moved = moveInWeek(planned(), { day: "Monday", slot: "main" }, { day: "Friday", slot: "main" });
      expect(moved.plan.Friday.dinner?.id).toBe("mon");
      expect(moved.plan.Monday.dinner).toBeUndefined();
      expect(moved.sides.Monday?.id).toBe("slaw");
    });

    it("moves a side to another day without touching the main", () => {
      const moved = moveInWeek(planned(), { day: "Monday", slot: "side" }, { day: "Tuesday", slot: "side" });
      expect(moved.sides.Tuesday?.id).toBe("slaw");
      expect(moved.sides.Monday).toBeUndefined();
      expect(moved.plan.Monday.dinner?.id).toBe("mon");
    });

    it("swaps with a dish that is already there", () => {
      const moved = moveInWeek(planned(), { day: "Monday", slot: "main" }, { day: "Tuesday", slot: "main" });
      expect(moved.plan.Tuesday.dinner?.id).toBe("mon");
      expect(moved.plan.Monday.dinner?.id).toBe("tue");
    });

    it("does nothing for the same day, mixed kinds or an empty source", () => {
      const week = planned();
      expect(moveInWeek(week, { day: "Monday", slot: "main" }, { day: "Monday", slot: "main" })).toBe(week);
      expect(moveInWeek(week, { day: "Monday", slot: "main" }, { day: "Friday", slot: "side" })).toBe(week);
      expect(moveInWeek(week, { day: "Friday", slot: "main" }, { day: "Monday", slot: "main" })).toBe(week);
    });

    it("does not change the week it was given", () => {
      const week = planned();
      moveInWeek(week, { day: "Monday", slot: "main" }, { day: "Friday", slot: "main" });
      expect(week.plan.Monday.dinner?.id).toBe("mon");
      expect(week.plan.Friday.dinner).toBeUndefined();
    });
  });

  describe("copyInWeek", () => {
    const planned = () =>
      addToDay(
        addToDay(
          addToDay(emptyWeek(), "Monday", recipe("mon"), "main"),
          "Tuesday",
          recipe("tue"),
          "main",
        ),
        "Monday",
        recipe("slaw"),
        "side",
      );

    it("copies a main to another day and keeps the original", () => {
      const copied = copyInWeek(planned(), { day: "Monday", slot: "main" }, { day: "Friday", slot: "main" });
      expect(copied.plan.Friday.dinner?.id).toBe("mon");
      expect(copied.plan.Monday.dinner?.id).toBe("mon");
    });

    it("copies a side to another day", () => {
      const copied = copyInWeek(planned(), { day: "Monday", slot: "side" }, { day: "Sunday", slot: "side" });
      expect(copied.sides.Sunday?.id).toBe("slaw");
      expect(copied.sides.Monday?.id).toBe("slaw");
    });

    it("replaces what is already in the target", () => {
      const copied = copyInWeek(planned(), { day: "Monday", slot: "main" }, { day: "Tuesday", slot: "main" });
      expect(copied.plan.Tuesday.dinner?.id).toBe("mon");
      expect(copied.plan.Monday.dinner?.id).toBe("mon");
    });

    it("does nothing for the same day, mixed kinds or an empty source", () => {
      const week = planned();
      expect(copyInWeek(week, { day: "Monday", slot: "main" }, { day: "Monday", slot: "main" })).toBe(week);
      expect(copyInWeek(week, { day: "Monday", slot: "main" }, { day: "Friday", slot: "side" })).toBe(week);
      expect(copyInWeek(week, { day: "Friday", slot: "main" }, { day: "Monday", slot: "main" })).toBe(week);
    });
  });
});

import { describe, expect, it } from "vitest";
import {
  formatMeasure,
  formatQuantity,
  measureScale,
  scaleMeasure,
  toMetricMeasure,
  toMetricText,
} from "./scale";

describe("scaleMeasure", () => {
  it("returns the original text when the factor is 1", () => {
    expect(scaleMeasure("1 1/4 cup", 1)).toBe("1 1/4 cup");
  });

  it("scales whole numbers, fractions and mixed numbers", () => {
    expect(scaleMeasure("2 lbs", 2)).toBe("4 lbs");
    expect(scaleMeasure("3/4 cup", 2)).toBe("1 1/2 cups");
    expect(scaleMeasure("1 1/4 cup", 2)).toBe("2 1/2 cups");
    expect(scaleMeasure("2 cups", 0.5)).toBe("1 cup");
    expect(scaleMeasure("1 cup", 2)).toBe("2 cups");
    expect(scaleMeasure("1 clove", 3)).toBe("3 cloves");
    expect(scaleMeasure("1 1/2 tsp", 0.5)).toBe("3/4 tsp");
  });

  it("scales decimals and quantities attached to a unit", () => {
    expect(scaleMeasure("200g", 1.5)).toBe("300g");
    expect(scaleMeasure("0.5 tsp", 2)).toBe("1 tsp");
  });

  it("scales unicode fractions", () => {
    expect(scaleMeasure("½ cup", 2)).toBe("1 cup");
    expect(scaleMeasure("1½ cups", 2)).toBe("3 cups");
  });

  it("scales both ends of a range", () => {
    expect(scaleMeasure("1-2 cloves", 2)).toBe("2-4 cloves");
    expect(scaleMeasure("2 to 3 tbsp", 2)).toBe("4 to 6 tbsp");
  });

  it("keeps paired metric/imperial quantities in step", () => {
    expect(scaleMeasure("175g/6oz", 2)).toBe("350g/12oz");
    expect(scaleMeasure("2 cups/500ml", 0.5)).toBe("1 cup/250ml");
  });

  it("leaves measures without a leading number alone", () => {
    expect(scaleMeasure("Pinch", 3)).toBe("Pinch");
    expect(scaleMeasure("to taste", 3)).toBe("to taste");
    expect(scaleMeasure("", 3)).toBe("");
  });

  it("does not scale numbers inside a description", () => {
    expect(scaleMeasure("1 can (400g)", 2)).toBe("2 cans (400g)");
  });

  it("does not treat words starting with 'to' as a range", () => {
    expect(scaleMeasure("2 tomatoes", 2)).toBe("4 tomatoes");
  });
});

describe("formatQuantity", () => {
  it("uses cook-friendly fractions", () => {
    expect(formatQuantity(0.5)).toBe("1/2");
    expect(formatQuantity(1 / 3)).toBe("1/3");
    expect(formatQuantity(2.75)).toBe("2 3/4");
    expect(formatQuantity(3)).toBe("3");
  });

  it("rounds larger values", () => {
    expect(formatQuantity(12.04)).toBe("12");
    expect(formatQuantity(12.5)).toBe("12.5");
  });
});

describe("toMetricMeasure", () => {
  it("converts ounces and pounds to grams", () => {
    expect(toMetricMeasure("6oz")).toBe("170g");
    expect(toMetricMeasure("1 (12 oz.)")).toBe("1 (340g)");
    expect(toMetricMeasure("2 lbs")).toBe("910g");
  });

  it("drops the imperial half of a gram/ounce pair", () => {
    expect(toMetricMeasure("175g/6oz")).toBe("175g");
  });

  it("adds ml in brackets after cups and keeps the cup amount", () => {
    expect(toMetricMeasure("1 cup")).toBe("1 cup (240ml)");
    expect(toMetricMeasure("3/4 cup")).toBe("3/4 cup (180ml)");
    expect(toMetricMeasure("1 1/4 cup")).toBe("1 1/4 cup (300ml)");
    expect(toMetricMeasure("½ cup")).toBe("½ cup (120ml)");
  });

  it("leaves teaspoons, tablespoons, counts and metric text alone", () => {
    expect(toMetricMeasure("2 tsp")).toBe("2 tsp");
    expect(toMetricMeasure("1 tbs")).toBe("1 tbs");
    expect(toMetricMeasure("2 large")).toBe("2 large");
    expect(toMetricMeasure("200ml")).toBe("200ml");
    expect(toMetricMeasure("2 cups/500ml")).toBe("2 cups/500ml");
    expect(toMetricMeasure("1 cup (240ml)")).toBe("1 cup (240ml)");
  });

  it("is safe to run twice", () => {
    const once = toMetricMeasure("1 cup");
    expect(toMetricMeasure(once)).toBe(once);
  });
});

describe("toMetricText", () => {
  it("converts Fahrenheit oven temperatures to Celsius", () => {
    expect(toMetricText("Bake at 350° F for 45 min")).toBe("Bake at 175°C for 45 min");
    expect(toMetricText("Heat to 400 degrees F")).toBe("Heat to 205°C");
  });

  it("leaves Celsius text alone", () => {
    expect(toMetricText("Bake at 180 degrees for 45 min")).toBe("Bake at 180 degrees for 45 min");
    expect(toMetricText("Bake at 180°C")).toBe("Bake at 180°C");
  });
});

describe("measureScale", () => {
  it("leaves a standard recipe on the people scale", () => {
    expect(measureScale(1)).toBe(1);
    expect(measureScale(2, 5)).toBe(2);
  });

  it("rescales a 2-person card against the 5-person people control", () => {
    expect(measureScale(1, 2)).toBe(2.5);
    expect(measureScale(2 / 5, 2)).toBe(1);
  });
});

describe("formatMeasure", () => {
  it("scales first, then converts, so the bracket is not scaled", () => {
    expect(formatMeasure("1 cup", 2)).toBe("2 cups (480ml)");
    expect(formatMeasure("6oz", 2)).toBe("340g");
  });
});


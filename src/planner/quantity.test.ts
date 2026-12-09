import { describe, expect, it } from "vitest";
import { amountInUnit, parseMeasure } from "./quantity";

describe("parseMeasure", () => {
  it("reads weights in grams and converts imperial", () => {
    expect(parseMeasure("200g")).toEqual({ amount: 200, unit: "g" });
    expect(parseMeasure("1 kg")).toEqual({ amount: 1000, unit: "g" });
    expect(parseMeasure("175g/6oz")).toEqual({ amount: 175, unit: "g" });
    expect(parseMeasure("2 oz")).toEqual({ amount: 2 * 28.3495, unit: "g" });
  });

  it("reads volumes in millilitres, using the same cup size as the recipes", () => {
    expect(parseMeasure("250ml")).toEqual({ amount: 250, unit: "ml" });
    expect(parseMeasure("2 tbsp")).toEqual({ amount: 30, unit: "ml" });
    expect(parseMeasure("1 tsp")).toEqual({ amount: 5, unit: "ml" });
    expect(parseMeasure("1 1/2 cups")).toEqual({ amount: 360, unit: "ml" });
    expect(parseMeasure("3 fl oz")?.unit).toBe("ml");
  });

  it("reads counts, including sizes and ranges", () => {
    expect(parseMeasure("2")).toEqual({ amount: 2, unit: "each" });
    expect(parseMeasure("1 large")).toEqual({ amount: 1, unit: "each" });
    expect(parseMeasure("2 cloves")).toEqual({ amount: 2, unit: "each" });
    expect(parseMeasure("1-2 cloves")).toEqual({ amount: 2, unit: "each" });
  });

  it("uses the weight in brackets for tins and sized items", () => {
    expect(parseMeasure("2 cans (400g)")).toEqual({ amount: 800, unit: "g" });
    expect(parseMeasure("1 (400g) can")).toEqual({ amount: 400, unit: "g" });
    expect(parseMeasure("1 large (200g)")).toEqual({ amount: 200, unit: "g" });
    expect(parseMeasure("1 can")).toEqual({ amount: 1, unit: "each" });
  });

  it("handles multipliers such as 2 x 400g", () => {
    expect(parseMeasure("2 x 400g tins")).toEqual({ amount: 800, unit: "g" });
  });

  it("reads common shorthand and prepared items as counts", () => {
    expect(parseMeasure("1 tbs")).toEqual({ amount: 15, unit: "ml" });
    expect(parseMeasure("1 tblsp")).toEqual({ amount: 15, unit: "ml" });
    expect(parseMeasure("1 chopped")).toEqual({ amount: 1, unit: "each" });
    expect(parseMeasure("2 finely chopped")).toEqual({ amount: 2, unit: "each" });
    expect(parseMeasure("Bunch")).toEqual({ amount: 1, unit: "each" });
    expect(parseMeasure("A bunch")).toEqual({ amount: 1, unit: "each" });
  });

  it("returns null when there is no usable amount", () => {
    expect(parseMeasure("A pinch")).toBeNull();
    expect(parseMeasure("Pinch")).toBeNull();
    expect(parseMeasure("To taste")).toBeNull();
    expect(parseMeasure("Juice of 1")).toBeNull();
    expect(parseMeasure("")).toBeNull();
    expect(parseMeasure("2 handfuls")).toBeNull();
  });
});

describe("amountInUnit", () => {
  it("treats grams and millilitres as the same", () => {
    expect(amountInUnit({ amount: 300, unit: "ml" }, { unit: "g" })).toBe(300);
  });

  it("uses the item weight to turn counts into grams and back", () => {
    expect(amountInUnit({ amount: 3, unit: "each" }, { unit: "g", eachWeight: 80 })).toBe(240);
    expect(amountInUnit({ amount: 240, unit: "g" }, { unit: "each", eachWeight: 80 })).toBe(3);
  });

  it("returns null when the conversion is not known", () => {
    expect(amountInUnit({ amount: 2, unit: "each" }, { unit: "g" })).toBeNull();
  });
});

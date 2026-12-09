import { describe, expect, it } from "vitest";
import { localiseText } from "./locale";

describe("localiseText (en-GB)", () => {
  it("uses British ingredient names", () => {
    expect(localiseText("Cilantro")).toBe("Coriander");
    expect(localiseText("2 Eggplants")).toBe("2 Aubergines");
    expect(localiseText("zucchini")).toBe("courgette");
    expect(localiseText("Green onions")).toBe("Spring onions");
    expect(localiseText("Shrimp")).toBe("Prawn");
    expect(localiseText("Arugula")).toBe("Rocket");
  });

  it("keeps the meat in minced phrases", () => {
    expect(localiseText("Ground beef")).toBe("Beef mince");
    expect(localiseText("ground lamb")).toBe("lamb mince");
  });

  it("converts baking and dairy terms", () => {
    expect(localiseText("All-purpose flour")).toBe("Plain flour");
    expect(localiseText("Baking soda")).toBe("Bicarbonate of soda");
    expect(localiseText("Heavy cream")).toBe("Double cream");
    expect(localiseText("Cornstarch")).toBe("Cornflour");
  });

  it("converts measures such as cans", () => {
    expect(localiseText("1 can (400g)")).toBe("1 tin (400g)");
    expect(localiseText("2 cans")).toBe("2 tins");
  });

  it("leaves words that only contain a term alone", () => {
    expect(localiseText("Canola oil")).toBe("Canola oil");
    expect(localiseText("Eggs")).toBe("Eggs");
    expect(localiseText("Sweet potato")).toBe("Sweet potato");
  });

  it("returns en-US text unchanged", () => {
    expect(localiseText("Cilantro", "en-US")).toBe("Cilantro");
  });
});

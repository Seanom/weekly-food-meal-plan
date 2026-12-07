import { describe, expect, it } from "vitest";
import { brandFromUrl, recipeBadge, siteNameFromUrl } from "./brand";

describe("brandFromUrl", () => {
  it("recognises the supported sites", () => {
    expect(brandFromUrl("https://www.hellofresh.co.uk/recipes/x-5de12aa462605922485296a0")).toBe("hellofresh");
    expect(brandFromUrl("https://www.hellofresh.com/recipes/x")).toBe("hellofresh");
    expect(brandFromUrl("https://www.gousto.co.uk/cookbook/recipes/x")).toBe("gousto");
    expect(brandFromUrl("https://realfood.tesco.com/recipes/x.html")).toBe("tesco");
    expect(brandFromUrl("https://www.tesco.com/groceries/en-GB/recipes/x")).toBe("tesco");
    expect(brandFromUrl("https://groceries.morrisons.com/recipes/tabbouleh/33885")).toBe("morrisons");
  });

  it("calls anything else other, and does not match look-alike domains", () => {
    expect(brandFromUrl("https://www.bbcgoodfood.com/recipes/x")).toBe("other");
    expect(brandFromUrl("https://goustoo.co.uk.evil.example/x")).toBe("other");
    expect(brandFromUrl("https://nottesco.com/x")).toBe("other");
    expect(brandFromUrl("not a url")).toBe("other");
  });
});

describe("siteNameFromUrl", () => {
  it("drops www", () => {
    expect(siteNameFromUrl("https://www.bbcgoodfood.com/recipes/x")).toBe("bbcgoodfood.com");
    expect(siteNameFromUrl("nope")).toBeUndefined();
  });
});

describe("recipeBadge", () => {
  it("labels known brands", () => {
    expect(recipeBadge({ brand: "hellofresh" })).toEqual({ brand: "hellofresh", label: "HelloFresh" });
    expect(recipeBadge({ brand: "morrisons" })).toEqual({ brand: "morrisons", label: "Morrisons" });
  });

  it("uses the site name for other sources, and nothing without one", () => {
    expect(recipeBadge({ brand: "other", sourceName: "bbcgoodfood.com" })).toEqual({
      brand: "other",
      label: "bbcgoodfood.com",
    });
    expect(recipeBadge({ brand: "other" })).toBeUndefined();
    expect(recipeBadge({})).toBeUndefined();
  });
});

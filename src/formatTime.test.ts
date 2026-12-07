import { describe, expect, it } from "vitest";
import { formatMinutes } from "./formatTime";

describe("formatMinutes", () => {
  it("shows short times in minutes and long times in hours", () => {
    expect(formatMinutes(15)).toBe("15 min");
    expect(formatMinutes(60)).toBe("1 h");
    expect(formatMinutes(75)).toBe("1 h 15 min");
    expect(formatMinutes(495)).toBe("8 h 15 min");
  });
});

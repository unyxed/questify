import { describe, expect, it } from "vitest";
import { MAX_WEEKS, MIN_WEEKS, formatDay, weekStartFor, weeksThatFit } from "./heatmap-layout";

describe("weeksThatFit", () => {
  it("fits as many 12 px cells with 3 px gaps as the width allows", () => {
    expect(weeksThatFit(303)).toBe(20); // 20 columns need 20*12 + 19*3 = 297 px
    expect(weeksThatFit(297)).toBe(20);
    expect(weeksThatFit(296)).toBe(19);
  });

  it("stays between 8 weeks and one year", () => {
    expect(weeksThatFit(40)).toBe(MIN_WEEKS);
    expect(weeksThatFit(5000)).toBe(MAX_WEEKS);
  });

  it("uses the 26-week default until the element has a width", () => {
    expect(weeksThatFit(0)).toBe(26);
    expect(weeksThatFit(Number.NaN)).toBe(26);
  });

  it("never decreases as the window gets wider", () => {
    let previous = 0;
    for (let width = 1; width <= 1200; width += 7) {
      const weeks = weeksThatFit(width);
      expect(weeks).toBeGreaterThanOrEqual(previous);
      previous = weeks;
    }
  });
});

describe("weekStartFor", () => {
  it("starts on Sunday where the locale does (US) and on Monday elsewhere", () => {
    expect(weekStartFor("en-US")).toBe(0);
    expect(weekStartFor("de-DE")).toBe(1);
    expect(weekStartFor("en-GB")).toBe(1);
  });

  it("falls back to Monday for a locale it cannot read", () => {
    expect(weekStartFor("not a locale")).toBe(1);
  });
});

describe("formatDay", () => {
  it("names the day, month and year without shifting by time zone", () => {
    const text = formatDay("2026-11-13");
    expect(text).toContain("2026");
    expect(text).toContain("13");
  });
});

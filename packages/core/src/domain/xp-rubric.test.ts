import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { xpBand } from "./xp-rubric";

const band = (difficulty: number, minutes: number, kind = "code") =>
  xpBand({ difficulty, minutes, kind });

describe("xpBand: the table in spec/lesson-format.md at 10 minutes", () => {
  const table: [number, number, number][] = [
    [1, 8, 15],
    [2, 15, 25],
    [3, 25, 40],
    [4, 40, 60],
    [5, 60, 90],
  ];
  for (const [difficulty, low, high] of table) {
    it(`difficulty ${String(difficulty)} allows ${String(low)}-${String(high)}`, () => {
      expect(band(difficulty, 10)).toEqual({ low, high });
    });
  }
});

describe("xpBand: scaling and rounding", () => {
  it("scales with estimated minutes and rounds each end", () => {
    expect(band(2, 30)).toEqual({ low: 45, high: 75 });
    expect(band(2, 7)).toEqual({ low: 11, high: 18 }); // 10.5 -> 11 (half rounds up), 17.5 -> 18
    expect(band(3, 25)).toEqual({ low: 63, high: 100 }); // 62.5 -> 63
  });

  it("never allows 0 XP, even for a very short easy lesson", () => {
    expect(band(1, 1)).toEqual({ low: 1, high: 2 }); // 0.8 -> 1 (clamped up from 1), 1.5 -> 2
    expect(band(1, 1).low).toBeGreaterThanOrEqual(1);
    expect(band(1, 1, "quiz")).toEqual({ low: 1, high: 1 }); // 0.4 and 0.75 both clamp or round to 1
  });
});

describe("xpBand: kinds", () => {
  it("code and chapter use the plain band", () => {
    expect(band(2, 10, "chapter")).toEqual(band(2, 10, "code"));
  });

  it("quiz uses half the band", () => {
    expect(band(2, 10, "quiz")).toEqual({ low: 8, high: 13 }); // 7.5 -> 8, 12.5 -> 13
    expect(band(4, 20, "quiz")).toEqual({ low: 40, high: 60 });
  });

  it("project may go up to 1.5x the top of the band; the bottom is unchanged", () => {
    expect(band(3, 10, "project")).toEqual({ low: 25, high: 60 });
    expect(band(5, 20, "project")).toEqual({ low: 120, high: 270 });
  });
});

describe("xpBand: input checks", () => {
  it("rejects a difficulty outside 1-5 and minutes below 1", () => {
    expect(() => band(0, 10)).toThrow(RangeError);
    expect(() => band(6, 10)).toThrow(RangeError);
    expect(() => band(2.5, 10)).toThrow(RangeError);
    expect(() => band(2, 0)).toThrow(RangeError);
  });

  it("rejects an unknown kind instead of guessing", () => {
    expect(() => band(2, 10, "teach_back")).toThrow(RangeError);
  });
});

describe("xpBand: properties", () => {
  const kinds = ["code", "chapter", "quiz", "project"];
  it("low and high are positive whole numbers with low <= high", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 1, max: 600 }),
        fc.constantFrom(...kinds),
        (difficulty, minutes, kind) => {
          const { low, high } = band(difficulty, minutes, kind);
          expect(Number.isInteger(low) && Number.isInteger(high)).toBe(true);
          expect(low).toBeGreaterThanOrEqual(1);
          expect(high).toBeGreaterThanOrEqual(low);
        },
      ),
    );
  });

  it("a harder lesson never pays less, and a longer one never pays less", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 1, max: 599 }),
        fc.constantFrom(...kinds),
        (difficulty, minutes, kind) => {
          const base = band(difficulty, minutes, kind);
          expect(band(difficulty + 1, minutes, kind).low).toBeGreaterThanOrEqual(base.low);
          expect(band(difficulty + 1, minutes, kind).high).toBeGreaterThanOrEqual(base.high);
          expect(band(difficulty, minutes + 1, kind).low).toBeGreaterThanOrEqual(base.low);
          expect(band(difficulty, minutes + 1, kind).high).toBeGreaterThanOrEqual(base.high);
        },
      ),
    );
  });
});

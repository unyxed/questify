import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  AWARD_FLOOR,
  DAILY_HINT_PENALTY_CAP,
  computeAward,
  hintPenalty,
  levelAt,
  levelThreshold,
} from "./progression";

describe("levels", () => {
  it("matches the table in spec/progression.md", () => {
    const table: [number, number][] = [
      [1, 0],
      [2, 100],
      [3, 300],
      [4, 600],
      [5, 1000],
      [6, 1500],
      [7, 2100],
      [8, 2800],
      [10, 4500],
    ];
    for (const [level, xp] of table) expect(levelThreshold(level)).toBe(xp);
  });

  it("the level is the highest L whose threshold is reached", () => {
    expect(levelAt(0)).toBe(1);
    expect(levelAt(99)).toBe(1);
    expect(levelAt(100)).toBe(2);
    expect(levelAt(299)).toBe(2);
    expect(levelAt(300)).toBe(3);
    expect(levelAt(4500)).toBe(10);
  });

  it("is consistent with the thresholds for every xp (no float drift)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5_000_000 }), (xp) => {
        const level = levelAt(xp);
        expect(levelThreshold(level)).toBeLessThanOrEqual(xp);
        expect(levelThreshold(level + 1)).toBeGreaterThan(xp);
      }),
    );
  });

  it("is non-decreasing in xp", () => {
    fc.assert(
      fc.property(fc.nat(100_000), fc.nat(1000), (xp, more) => {
        expect(levelAt(xp + more)).toBeGreaterThanOrEqual(levelAt(xp));
      }),
    );
  });

  it("treats negative xp as the first level", () => {
    expect(levelAt(-50)).toBe(1);
  });
});

describe("computeAward", () => {
  const clean = { failedSubmits: 0, hintsUsed: 0, revealed: false };

  it("a clean first pass earns base plus the 20% no-hint bonus", () => {
    expect(computeAward({ base: 100, ...clean })).toBe(120);
  });

  it("a hint removes the bonus but not the base", () => {
    expect(computeAward({ base: 100, ...clean, hintsUsed: 1 })).toBe(100);
  });

  it("the first two failed submits are free; each further one costs 10%", () => {
    const a = (failedSubmits: number) =>
      computeAward({ base: 100, ...clean, failedSubmits, hintsUsed: 1 });
    expect(a(2)).toBe(100);
    expect(a(3)).toBe(90);
    expect(a(4)).toBe(80);
  });

  it("never drops below half the base", () => {
    expect(computeAward({ base: 100, ...clean, failedSubmits: 50, hintsUsed: 1 })).toBe(50);
  });

  it("a revealed solution earns nothing, whatever else is true", () => {
    expect(computeAward({ base: 100, ...clean, revealed: true })).toBe(0);
  });

  it("stays between the floor and base plus bonus, as a whole number", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        fc.nat(200),
        fc.nat(5),
        fc.boolean(),
        (base, failedSubmits, hintsUsed, revealed) => {
          const award = computeAward({ base, failedSubmits, hintsUsed, revealed });
          expect(Number.isInteger(award)).toBe(true);
          if (revealed) {
            expect(award).toBe(0);
          } else {
            expect(award).toBeGreaterThanOrEqual(Math.round(base * AWARD_FLOOR));
            expect(award).toBeLessThanOrEqual(Math.round(base * 1.2));
          }
        },
      ),
    );
  });
});

describe("hintPenalty", () => {
  it("charges the full price when there is room above the level floor", () => {
    expect(hintPenalty({ cost: 15, xp: 250, spentToday: 0 })).toBe(15);
  });

  it("never takes xp below the current level's floor", () => {
    // level 2 floor is 100; 110 xp leaves 10 of room
    expect(hintPenalty({ cost: 15, xp: 110, spentToday: 0 })).toBe(10);
    expect(hintPenalty({ cost: 15, xp: 100, spentToday: 0 })).toBe(0);
    expect(hintPenalty({ cost: 15, xp: 0, spentToday: 0 })).toBe(0);
  });

  it("stops at the daily cap", () => {
    expect(hintPenalty({ cost: 40, xp: 5000, spentToday: DAILY_HINT_PENALTY_CAP - 10 })).toBe(10);
    expect(hintPenalty({ cost: 40, xp: 5000, spentToday: DAILY_HINT_PENALTY_CAP })).toBe(0);
  });

  it("is never negative and never more than the price", () => {
    fc.assert(
      fc.property(fc.nat(500), fc.nat(100_000), fc.nat(500), (cost, xp, spentToday) => {
        const p = hintPenalty({ cost, xp, spentToday });
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(cost);
        expect(xp - p).toBeGreaterThanOrEqual(levelThreshold(levelAt(xp)));
      }),
    );
  });
});

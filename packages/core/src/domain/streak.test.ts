import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { dayFromNumber, dayNumber } from "./days";
import { summarizeStreak } from "./streak";

const d = (n: number) => dayFromNumber(20_000 + n);

describe("summarizeStreak", () => {
  it("is zero with no activity", () => {
    expect(summarizeStreak([], d(0))).toEqual({ current: 0, longest: 0, lastActiveDay: null });
  });

  it("counts consecutive days ending today", () => {
    expect(summarizeStreak([d(0), d(1), d(2)], d(2))).toMatchObject({ current: 3, longest: 3 });
  });

  it("still counts when today has no activity yet (the run ends yesterday)", () => {
    expect(summarizeStreak([d(0), d(1), d(2)], d(3))).toMatchObject({ current: 3 });
  });

  it("is broken by a missed day", () => {
    expect(summarizeStreak([d(0), d(1), d(2)], d(4))).toMatchObject({ current: 0, longest: 3 });
  });

  it("a gap splits runs and the longest is remembered", () => {
    const s = summarizeStreak([d(0), d(1), d(2), d(3), d(5), d(6)], d(6));
    expect(s).toMatchObject({ current: 2, longest: 4, lastActiveDay: d(6) });
  });

  it("ignores duplicates and input order", () => {
    expect(summarizeStreak([d(2), d(0), d(1), d(1), d(2)], d(2))).toMatchObject({ current: 3 });
  });

  it("is consecutive across a month and a year boundary", () => {
    const days = ["2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02"];
    expect(summarizeStreak(days, "2026-01-02").current).toBe(4);
  });

  it("never goes negative and longest is never below current", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 400 }), { maxLength: 200 }),
        fc.integer({ min: 0, max: 450 }),
        (offsets, todayOffset) => {
          const days = offsets.map(d);
          const s = summarizeStreak(days, d(todayOffset));
          expect(s.current).toBeGreaterThanOrEqual(0);
          expect(s.longest).toBeGreaterThanOrEqual(s.current);
          expect(s.longest).toBeLessThanOrEqual(new Set(days).size);
        },
      ),
    );
  });

  it("current is the run that ends at the latest active day when that day is today or yesterday", () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.integer({ min: 0, max: 60 }), { minLength: 1 }), (offsets) => {
        const last = Math.max(...offsets);
        const s = summarizeStreak(offsets.map(d), d(last));
        let run = 0;
        const have = new Set(offsets);
        for (let n = last; have.has(n); n--) run++;
        expect(s.current).toBe(run);
        expect(dayNumber(s.lastActiveDay ?? d(0))).toBe(dayNumber(d(last)));
      }),
    );
  });
});

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { dayFromNumber, dayNumber } from "./days";
import { DEFAULT_FREEZE_RULES, summarizeStreak } from "./streak";

const d = (n: number) => dayFromNumber(20_000 + n);
const NO_FREEZES = { freezes: 0, windowDays: 30 };

describe("summarizeStreak without freezes", () => {
  it("is zero with no activity", () => {
    expect(summarizeStreak([], d(0), NO_FREEZES)).toEqual({
      current: 0,
      longest: 0,
      lastActiveDay: null,
      restDays: [],
      freezesLeft: 0,
    });
  });

  it("counts consecutive days ending today or yesterday", () => {
    expect(summarizeStreak([d(0), d(1), d(2)], d(2), NO_FREEZES)).toMatchObject({
      current: 3,
      longest: 3,
    });
    expect(summarizeStreak([d(0), d(1), d(2)], d(3), NO_FREEZES).current).toBe(3);
  });

  it("is broken by a missed day, and a gap splits runs while the longest is remembered", () => {
    expect(summarizeStreak([d(0), d(1), d(2)], d(4), NO_FREEZES)).toMatchObject({
      current: 0,
      longest: 3,
    });
    expect(summarizeStreak([d(0), d(1), d(2), d(3), d(5), d(6)], d(6), NO_FREEZES)).toMatchObject({
      current: 2,
      longest: 4,
      lastActiveDay: d(6),
    });
  });
});

describe("summarizeStreak: rest days (up to 2 freezes per rolling 30 days)", () => {
  it("a single missed day between two active days keeps the streak and shows as a rest day", () => {
    const s = summarizeStreak([d(0), d(1), d(3), d(4)], d(4));
    expect(s).toMatchObject({ current: 4, longest: 4 }); // the rest day does not add to the count
    expect(s.restDays).toEqual([d(2)]);
    expect(s.freezesLeft).toBe(1);
  });

  it("two or more missed days in a row always break it, freezes or not", () => {
    const s = summarizeStreak([d(0), d(1), d(4), d(5)], d(5));
    expect(s).toMatchObject({ current: 2, longest: 2 });
    expect(s.restDays).toEqual([]);
    expect(s.freezesLeft).toBe(2);
  });

  it("allows two freezes in a window and breaks on the third", () => {
    // active every other day: gaps at 1, 3 and 5
    const s = summarizeStreak([d(0), d(2), d(4), d(6)], d(6));
    expect(s.restDays).toEqual([d(1), d(3)]);
    expect(s.current).toBe(1); // the third gap (day 5) had no freeze left, so the run restarts at 6
    expect(s.longest).toBe(3); // days 0, 2, 4 with two bridges
    expect(s.freezesLeft).toBe(0);
  });

  it("a freeze comes back once its day leaves the rolling 30 days", () => {
    // rest days at 1 and 3; a gap at 30 still sees both in its window [1..29], so it breaks...
    const broken = summarizeStreak([d(0), d(2), d(4), d(29), d(31)], d(31));
    expect(broken.restDays).toEqual([d(1), d(3)]);
    expect(broken.current).toBe(1);
    // ...but a gap at 31 only sees the rest day at 3 (day 1 has expired), so it is bridged
    const bridged = summarizeStreak([d(0), d(2), d(4), d(30), d(32)], d(32));
    expect(bridged.restDays).toEqual([d(1), d(3), d(31)]);
    expect(bridged.current).toBe(2); // days 30 and 32, with 31 bridged
  });

  it("yesterday missed with today still open keeps the streak alive while a freeze is available", () => {
    const s = summarizeStreak([d(0), d(1), d(2)], d(4));
    expect(s.current).toBe(3);
    expect(s.restDays).toEqual([d(3)]); // pending: confirmed once today has activity
    expect(s.freezesLeft).toBe(1);
  });

  it("and breaks once a second day passes, or when no freeze is left", () => {
    expect(summarizeStreak([d(0), d(1), d(2)], d(5))).toMatchObject({ current: 0, longest: 3 });
    expect(summarizeStreak([d(0), d(1), d(2)], d(4), NO_FREEZES).current).toBe(0);
  });

  it("never bridges the gap before the first active day or after the last (only between)", () => {
    expect(summarizeStreak([d(5)], d(5)).restDays).toEqual([]);
    expect(summarizeStreak([d(5)], d(7)).restDays).toEqual([d(6)]); // pending, today still open
    expect(summarizeStreak([d(5)], d(8)).restDays).toEqual([]);
  });

  it("ignores duplicates and input order, across month and year boundaries", () => {
    expect(summarizeStreak([d(2), d(0), d(1), d(1), d(2)], d(2)).current).toBe(3);
    const days = ["2025-12-30", "2025-12-31", "2026-01-02", "2026-01-03"]; // Jan 1 missed
    const s = summarizeStreak(days, "2026-01-03");
    expect(s.current).toBe(4);
    expect(s.restDays).toEqual(["2026-01-01"]);
  });
});

describe("summarizeStreak: properties", () => {
  const offsets = fc.array(fc.integer({ min: 0, max: 400 }), { maxLength: 200 });

  it("never goes negative and longest is never below current", () => {
    fc.assert(
      fc.property(offsets, fc.integer({ min: 0, max: 450 }), (list, todayOffset) => {
        const s = summarizeStreak(list.map(d), d(todayOffset));
        expect(s.current).toBeGreaterThanOrEqual(0);
        expect(s.longest).toBeGreaterThanOrEqual(s.current);
        expect(s.longest).toBeLessThanOrEqual(new Set(list).size);
      }),
    );
  });

  it("rest days are never active days, and no 30-day window holds more than 2", () => {
    fc.assert(
      fc.property(offsets, fc.integer({ min: 0, max: 450 }), (list, todayOffset) => {
        const active = new Set(list.map((n) => dayNumber(d(n))));
        const s = summarizeStreak(list.map(d), d(todayOffset));
        const rest = s.restDays.map(dayNumber);
        for (const r of rest) expect(active.has(r)).toBe(false);
        for (const r of rest) {
          const inWindow = rest.filter((x) => x > r - DEFAULT_FREEZE_RULES.windowDays && x <= r);
          expect(inWindow.length).toBeLessThanOrEqual(DEFAULT_FREEZE_RULES.freezes);
        }
        expect(s.freezesLeft).toBeGreaterThanOrEqual(0);
        expect(s.freezesLeft).toBeLessThanOrEqual(DEFAULT_FREEZE_RULES.freezes);
      }),
    );
  });

  it("freezes can only help: the streak is never shorter than without them", () => {
    fc.assert(
      fc.property(offsets, fc.integer({ min: 0, max: 450 }), (list, todayOffset) => {
        const days = list.map(d);
        const withFreezes = summarizeStreak(days, d(todayOffset));
        const without = summarizeStreak(days, d(todayOffset), NO_FREEZES);
        expect(withFreezes.current).toBeGreaterThanOrEqual(without.current);
        expect(withFreezes.longest).toBeGreaterThanOrEqual(without.longest);
      }),
    );
  });

  it("current is the run that ends at the latest active day when that day is today or yesterday", () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.integer({ min: 0, max: 60 }), { minLength: 1 }), (list) => {
        const last = Math.max(...list);
        const s = summarizeStreak(list.map(d), d(last), NO_FREEZES);
        let run = 0;
        const have = new Set(list);
        for (let n = last; have.has(n); n--) run++;
        expect(s.current).toBe(run);
        expect(dayNumber(s.lastActiveDay ?? d(0))).toBe(dayNumber(d(last)));
      }),
    );
  });
});

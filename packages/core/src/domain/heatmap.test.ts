import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { dayFromNumber, dayNumber } from "./days";
import { HEATMAP_MAX_WEEKS, buildHeatmap, intensityOf } from "./heatmap";

describe("intensityOf (docs/spec/progression.md)", () => {
  it("maps counts to five levels: 0, 1, 2, 3-4, 5+", () => {
    const table: [number, number][] = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 3],
      [5, 4],
      [9, 4],
    ];
    for (const [count, level] of table) expect(intensityOf(count)).toBe(level);
  });

  it("never returns a level outside 0-4 and never decreases with the count", () => {
    fc.assert(
      fc.property(fc.integer({ min: -5, max: 500 }), (n) => {
        expect(intensityOf(n)).toBeGreaterThanOrEqual(0);
        expect(intensityOf(n)).toBeLessThanOrEqual(4);
        expect(intensityOf(n + 1)).toBeGreaterThanOrEqual(intensityOf(n));
      }),
    );
  });
});

// 2026-11-13 is a Friday.
const TODAY = "2026-11-13";
const activity = new Map([
  ["2026-11-13", 1],
  ["2026-11-12", 3],
  ["2026-11-10", 5],
  ["2026-11-02", 2],
  ["2026-10-31", 4], // a Saturday
]);

describe("buildHeatmap: layout", () => {
  it("lays weeks out as columns starting on Monday and ends with the week of today", () => {
    const model = buildHeatmap({ activity, today: TODAY, weeks: 3, weekStart: 1 });
    expect(model.weeks).toHaveLength(3);
    // the last column is Mon 9 to Sun 15; the weekend is the future and stays empty
    const last = model.weeks[2]?.map((d) => d?.day ?? null);
    expect(last).toEqual([
      "2026-11-09",
      "2026-11-10",
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
      null,
      null,
    ]);
    expect(model.weeks[0]?.[0]?.day).toBe("2026-10-26"); // a Monday two weeks earlier
    expect(model.firstDay).toBe("2026-10-26");
    expect(model.lastDay).toBe(TODAY);
  });

  it("can start weeks on Sunday", () => {
    const model = buildHeatmap({ activity, today: TODAY, weeks: 2, weekStart: 0 });
    expect(model.weeks[1]?.[0]?.day).toBe("2026-11-08"); // a Sunday
    expect(model.weeks[1]?.[5]?.day).toBe("2026-11-13");
    expect(model.weeks[1]?.[6]).toBeNull();
  });

  it("carries count, intensity and the today flag for each day", () => {
    const model = buildHeatmap({ activity, today: TODAY, weeks: 2, weekStart: 1 });
    const byDay = new Map(model.weeks.flat().flatMap((d) => (d === null ? [] : [[d.day, d]])));
    expect(byDay.get("2026-11-10")).toMatchObject({ count: 5, intensity: 4, isToday: false });
    expect(byDay.get("2026-11-12")).toMatchObject({ count: 3, intensity: 3 });
    expect(byDay.get("2026-11-13")).toMatchObject({ count: 1, intensity: 1, isToday: true });
    expect(byDay.get("2026-11-11")).toMatchObject({ count: 0, intensity: 0 });
  });

  it("totals only what is inside the shown range", () => {
    // one week back from the 9th: 2026-11-02 and 2026-10-31 fall outside a 1-week window
    const one = buildHeatmap({ activity, today: TODAY, weeks: 1, weekStart: 1 });
    expect(one.total).toBe(5 + 3 + 1);
    expect(one.activeDays).toBe(3);
    const two = buildHeatmap({ activity, today: TODAY, weeks: 2, weekStart: 1 });
    expect(two.total).toBe(5 + 3 + 1 + 2);
    expect(two.activeDays).toBe(4);
  });

  it("marks rest days when they are provided (streak freezes, M4.3)", () => {
    const model = buildHeatmap({
      activity,
      today: TODAY,
      weeks: 1,
      weekStart: 1,
      restDays: new Set(["2026-11-11"]),
    });
    const rest = model.weeks.flat().filter((d) => d?.isRest === true);
    expect(rest.map((d) => d?.day)).toEqual(["2026-11-11"]);
  });

  it("defaults to 26 weeks and clamps the width to at least 1 and at most 520", () => {
    expect(buildHeatmap({ activity, today: TODAY }).weeks).toHaveLength(26);
    expect(buildHeatmap({ activity, today: TODAY, weeks: 0 }).weeks).toHaveLength(1);
    expect(buildHeatmap({ activity, today: TODAY, weeks: 9999 }).weeks).toHaveLength(
      HEATMAP_MAX_WEEKS,
    );
  });

  it("works on the first and last day of a week and across a year boundary", () => {
    const monday = buildHeatmap({ activity: new Map(), today: "2026-11-09", weeks: 1 });
    expect(monday.weeks[0]?.filter((d) => d !== null)).toHaveLength(1);
    const sunday = buildHeatmap({ activity: new Map(), today: "2026-11-15", weeks: 1 });
    expect(sunday.weeks[0]?.filter((d) => d !== null)).toHaveLength(7);
    const newYear = buildHeatmap({ activity: new Map(), today: "2026-01-02", weeks: 3 });
    expect(newYear.firstDay).toBe("2025-12-15");
  });
});

describe("buildHeatmap: properties", () => {
  it("is a rectangle of consecutive days that ends today, for any date, width and week start", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 10_000, max: 30_000 }),
        fc.integer({ min: 1, max: 60 }),
        fc.constantFrom(0, 1),
        (todayNo, weeks, weekStart) => {
          const today = dayFromNumber(todayNo);
          const model = buildHeatmap({ activity: new Map(), today, weeks, weekStart });
          expect(model.weeks).toHaveLength(weeks);
          for (const column of model.weeks) expect(column).toHaveLength(7);
          const days = model.weeks.flat().filter((d) => d !== null);
          // consecutive, ending today, all numbers distinct
          days.forEach((d, i) => {
            expect(dayNumber(d.day)).toBe(dayNumber(days[0]?.day ?? today) + i);
          });
          expect(days[days.length - 1]?.day).toBe(today);
          expect(days[days.length - 1]?.isToday).toBe(true);
          // the first slot of every column is on the chosen week start
          for (const column of model.weeks) {
            const first = column[0];
            expect(first).not.toBeNull();
            const weekday = (((dayNumber(first?.day ?? today) + 4) % 7) + 7) % 7;
            expect(weekday).toBe(weekStart);
          }
        },
      ),
    );
  });

  it("the total equals the counts of the days shown", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(fc.integer({ min: 20_000, max: 20_400 }), fc.integer({ min: 1, max: 9 })),
        ),
        (entries) => {
          const map = new Map(entries.map(([n, c]) => [dayFromNumber(n), c]));
          const model = buildHeatmap({ activity: map, today: dayFromNumber(20_400), weeks: 20 });
          const shown = model.weeks.flat().reduce((sum, d) => sum + (d?.count ?? 0), 0);
          expect(model.total).toBe(shown);
        },
      ),
    );
  });
});

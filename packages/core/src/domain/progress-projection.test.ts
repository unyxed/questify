import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { completed, hint, opened, ran, revealed, submitted } from "../testing/progress-events";
import { makeDayOf } from "./days";
import type { ProgressEvent } from "./progress-events";
import { lessonStatus, projectProgress } from "./progress-projection";
import { levelAt, levelThreshold } from "./progression";

const dayOf = makeDayOf(() => 0, 4);
const NOW = "2026-11-20T12:00:00.000Z";
const project = (events: readonly ProgressEvent[], now = NOW) =>
  projectProgress(events, { dayOf, now });

describe("projectProgress: golden log", () => {
  const log: ProgressEvent[] = [
    opened("2026-11-10T09:00:00.000Z", "a"),
    ran("2026-11-10T09:05:00.000Z", "a"),
    submitted("2026-11-10T09:10:00.000Z", "a", "passed"),
    completed("2026-11-10T09:10:00.001Z", "a", 120),
    opened("2026-11-11T09:00:00.000Z", "b"),
    hint("2026-11-11T09:02:00.000Z", "b", 10),
    submitted("2026-11-11T09:09:00.000Z", "b", "failed"),
    submitted("2026-11-11T09:12:00.000Z", "b", "passed"),
    completed("2026-11-11T09:12:00.001Z", "b", 100),
    opened("2026-11-12T09:00:00.000Z", "c"),
    revealed("2026-11-12T09:10:00.000Z", "c"),
    completed("2026-11-12T09:10:00.001Z", "c", 0),
    opened("2026-11-14T09:00:00.000Z", "d"),
  ];

  it("sums awards, subtracts the hint, and derives the level", () => {
    const p = project(log, "2026-11-12T20:00:00.000Z");
    expect(p.xp).toBe(120 + 100 - 10 + 0);
    expect(p.level).toBe(2); // 210 xp: level 2 starts at 100, level 3 at 300
    expect(p.levelFloorXp).toBe(100);
    expect(p.nextLevelXp).toBe(300);
  });

  it("reports the streak at different 'now' moments", () => {
    expect(project(log, "2026-11-12T20:00:00.000Z").streak).toMatchObject({
      current: 3,
      longest: 3,
    });
    expect(project(log, "2026-11-13T20:00:00.000Z").streak.current).toBe(3); // run ended yesterday
    expect(project(log, "2026-11-14T20:00:00.000Z").streak).toMatchObject({
      current: 0,
      longest: 3,
    });
  });

  it("tracks every lesson", () => {
    const p = project(log, "2026-11-15T00:00:00.000Z");
    expect(lessonStatus(p, "c", "a")).toEqual({
      status: "completed",
      attempts: 1,
      failedSubmits: 0,
      xpAwarded: 120,
      hintsUsed: 0,
      revealed: false,
    });
    expect(lessonStatus(p, "c", "b")).toMatchObject({
      status: "completed",
      attempts: 2,
      failedSubmits: 1,
      hintsUsed: 1,
    });
    expect(lessonStatus(p, "c", "c")).toMatchObject({ status: "completed", revealed: true });
    expect(lessonStatus(p, "c", "d")).toMatchObject({ status: "in_progress", attempts: 0 });
    expect(lessonStatus(p, "c", "never-seen").status).toBe("new");
  });
});

describe("projectProgress: rules", () => {
  it("re-completing a lesson gives no more xp", () => {
    const p = project([
      completed("2026-11-10T10:00:00.000Z", "a", 100),
      completed("2026-11-11T10:00:00.000Z", "a", 100),
    ]);
    expect(p.xp).toBe(100);
  });

  it("the same lesson id in two courses is two lessons", () => {
    const p = project([
      completed("2026-11-10T10:00:00.000Z", "a", 40, "one"),
      completed("2026-11-10T11:00:00.000Z", "a", 60, "two"),
    ]);
    expect(p.xp).toBe(100);
  });

  it("a hint can never lower the level: the penalty stops at the floor", () => {
    const p = project([
      completed("2026-11-10T10:00:00.000Z", "a", 105),
      hint("2026-11-10T10:05:00.000Z", "a", 30),
      hint("2026-11-10T10:06:00.000Z", "a", 30),
    ]);
    expect(p.xp).toBe(100);
    expect(p.level).toBe(2);
  });

  it("hint penalties stop at the daily cap, and a new day has a new cap", () => {
    const p = project([
      completed("2026-11-10T10:00:00.000Z", "a", 2000),
      hint("2026-11-11T10:00:00.000Z", "a", 60),
      hint("2026-11-11T10:01:00.000Z", "a", 60),
      hint("2026-11-12T10:00:00.000Z", "a", 60),
    ]);
    expect(p.xp).toBe(2000 - 60 - 40 - 60);
  });

  it("a late-night session counts for the evening before (rollover at 04:00)", () => {
    const p = project(
      [
        completed("2026-11-10T22:00:00.000Z", "a", 10),
        completed("2026-11-11T02:30:00.000Z", "b", 10), // still the 10th
        completed("2026-11-12T10:00:00.000Z", "c", 10),
      ],
      "2026-11-12T12:00:00.000Z",
    );
    expect(p.streak).toMatchObject({ current: 1, longest: 1 }); // the 10th, then a gap on the 11th
  });

  it("ignores events dated after now, and reports how many", () => {
    const p = project(
      [
        completed("2026-11-10T10:00:00.000Z", "a", 100),
        completed("2027-01-01T10:00:00.000Z", "b", 500),
      ],
      "2026-11-10T12:00:00.000Z",
    );
    expect(p.xp).toBe(100);
    expect(p.ignored).toEqual({ future: 1, invalidTime: 0 });
    expect(lessonStatus(p, "c", "b").status).toBe("new");
  });

  it("ignores an event whose time cannot be read", () => {
    const p = project([
      completed("not a time", "a", 100),
      completed("2026-11-10T10:00:00.000Z", "b", 5),
    ]);
    expect(p.xp).toBe(5);
    expect(p.ignored.invalidTime).toBe(1);
  });

  it("ignores event types that carry no progress (HintDelivered)", () => {
    const delivered: ProgressEvent = {
      type: "HintDelivered",
      at: "2026-11-10T10:00:00.000Z",
      payload: { courseId: "c", lessonId: "a" },
    };
    expect(project([delivered]).xp).toBe(0);
  });

  it("an empty log is level 1 with nothing", () => {
    const p = project([]);
    expect([p.xp, p.level, p.streak.current, p.streak.longest]).toEqual([0, 1, 0, 0]);
  });
});

/** Random logs: lesson events in time order with realistic payloads. */
const arbEvents = fc
  .array(
    fc.record({
      kind: fc.constantFrom("open", "run", "pass", "fail", "complete", "hint", "reveal"),
      lesson: fc.constantFrom("a", "b", "c", "d"),
      dayOffset: fc.integer({ min: 0, max: 60 }),
      amount: fc.integer({ min: 0, max: 200 }),
    }),
    { maxLength: 80 },
  )
  .map((rows) =>
    [...rows]
      .sort((x, y) => x.dayOffset - y.dayOffset)
      .map((r, i): ProgressEvent => {
        const at = new Date(Date.UTC(2026, 0, 1 + r.dayOffset, 10, 0, 0, i)).toISOString();
        switch (r.kind) {
          case "open":
            return opened(at, r.lesson);
          case "run":
            return ran(at, r.lesson);
          case "pass":
            return submitted(at, r.lesson, "passed");
          case "fail":
            return submitted(at, r.lesson, "failed");
          case "complete":
            return completed(at, r.lesson, r.amount);
          case "hint":
            return hint(at, r.lesson, r.amount);
          default:
            return revealed(at, r.lesson);
        }
      }),
  );

const LATE = "2026-12-31T00:00:00.000Z";

describe("projectProgress: properties", () => {
  it("without penalties xp never decreases as the log grows", () => {
    fc.assert(
      fc.property(arbEvents, (events) => {
        const noHints = events.filter((e) => e.type !== "HintRequested");
        let previous = 0;
        for (let n = 0; n <= noHints.length; n++) {
          const xp = project(noHints.slice(0, n), LATE).xp;
          expect(xp).toBeGreaterThanOrEqual(previous);
          previous = xp;
        }
      }),
      { numRuns: 40 },
    );
  });

  it("with penalties the level never decreases and xp never falls below its level floor", () => {
    fc.assert(
      fc.property(arbEvents, (events) => {
        let previousLevel = 1;
        for (let n = 0; n <= events.length; n++) {
          const p = project(events.slice(0, n), LATE);
          expect(p.level).toBeGreaterThanOrEqual(previousLevel);
          expect(p.xp).toBeGreaterThanOrEqual(levelThreshold(p.level));
          expect(p.level).toBe(levelAt(p.xp));
          previousLevel = p.level;
        }
      }),
      { numRuns: 40 },
    );
  });

  it("the streak is never negative and longest is never below current", () => {
    fc.assert(
      fc.property(arbEvents, (events) => {
        const { streak } = project(events, LATE);
        expect(streak.current).toBeGreaterThanOrEqual(0);
        expect(streak.longest).toBeGreaterThanOrEqual(streak.current);
      }),
    );
  });

  it("is a pure function: the same log always gives the same projection", () => {
    fc.assert(
      fc.property(arbEvents, (events) => {
        const a = project(events, LATE);
        const b = project(events, LATE);
        expect(b.xp).toBe(a.xp);
        expect(b.streak).toEqual(a.streak);
        expect([...b.lessons]).toEqual([...a.lessons]);
      }),
    );
  });
});

describe("projectProgress: preconditions", () => {
  it("refuses a 'now' that is not a time, instead of returning garbage", () => {
    expect(() => project([], "later")).toThrow(RangeError);
  });
});

describe("projectProgress: activity per day (feeds the heatmap)", () => {
  it("counts completed lessons per learner day, and its keys are the active days", () => {
    const p = project([
      completed("2026-11-10T10:00:00.000Z", "a", 10),
      completed("2026-11-10T11:00:00.000Z", "b", 10),
      completed("2026-11-12T10:00:00.000Z", "c", 10),
      opened("2026-11-13T10:00:00.000Z", "d"), // opening is not activity
    ]);
    expect([...p.activity]).toEqual([
      ["2026-11-10", 2],
      ["2026-11-12", 1],
    ]);
  });

  it("a late-night completion belongs to the evening before (rollover at 04:00)", () => {
    const p = project([completed("2026-11-11T02:30:00.000Z", "a", 10)]);
    expect([...p.activity]).toEqual([["2026-11-10", 1]]);
  });
});

describe("projectProgress: per-lesson counters stay meaningful after completion", () => {
  it("counts failed submits only up to the first pass, and remembers the first award", () => {
    const p = project([
      submitted("2026-11-10T10:00:00.000Z", "a", "failed"),
      submitted("2026-11-10T10:05:00.000Z", "a", "passed"),
      completed("2026-11-10T10:05:00.001Z", "a", 40),
      submitted("2026-11-11T10:00:00.000Z", "a", "failed"), // a later re-run that fails
      completed("2026-11-12T10:00:00.000Z", "a", 99), // a stray second completion
    ]);
    expect(lessonStatus(p, "c", "a")).toMatchObject({
      status: "completed",
      attempts: 3,
      failedSubmits: 1,
      xpAwarded: 40,
    });
    expect(p.xp).toBe(40);
  });
});

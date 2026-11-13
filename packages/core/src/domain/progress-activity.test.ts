import { describe, expect, it } from "vitest";
import { completed, opened, submitted } from "../testing/progress-events";
import { makeDayOf } from "./days";
import type { ProgressEvent } from "./progress-events";
import { lessonStatus, projectProgress } from "./progress-projection";

const dayOf = makeDayOf(() => 0);
const NOW = "2026-11-20T12:00:00.000Z";
const project = (events: readonly ProgressEvent[], now = NOW) =>
  projectProgress(events, { dayOf, now });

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

describe("projectProgress: counters stop at completion", () => {
  it("a repeated completion adds no XP and no activity, and later hints or reveals are not counted", () => {
    const p = project([
      completed("2026-11-10T10:00:00.000Z", "a", 40),
      completed("2026-11-12T10:00:00.000Z", "a", 99), // a stray second completion
      {
        type: "HintRequested",
        at: "2026-11-12T11:00:00.000Z",
        payload: { courseId: "c", lessonId: "a", costXp: 5 },
      },
      {
        type: "SolutionRevealed",
        at: "2026-11-12T11:05:00.000Z",
        payload: { courseId: "c", lessonId: "a" },
      },
    ]);
    expect([...p.activity]).toEqual([["2026-11-10", 1]]);
    expect(lessonStatus(p, "c", "a")).toMatchObject({
      hintsUsed: 0,
      revealed: false,
      xpAwarded: 40,
    });
    // the second award is ignored; the hint still cost its 5 XP
    expect(p.xp).toBe(35);
  });
});

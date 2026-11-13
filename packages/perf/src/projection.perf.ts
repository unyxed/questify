import { domain } from "@questify/core";
import { describe, expect, it } from "vitest";
import { medianMs, report } from "./budget";

const DAYS = 400;

/** A long realistic history: opens, runs, submits, hints and completions across a year. */
function history(n: number): domain.ProgressEvent[] {
  const events: domain.ProgressEvent[] = [];
  for (let i = 0; i < n; i++) {
    const day = Math.floor((i * DAYS) / n);
    const at = new Date(Date.UTC(2025, 0, 1 + day, 10, 0, 0, i % 1000)).toISOString();
    const lesson = { courseId: `c${String(i % 7)}`, lessonId: `l${String(i % 400)}` };
    switch (i % 5) {
      case 0:
        events.push({ type: "LessonOpened", at, payload: lesson });
        break;
      case 1:
        events.push({
          type: "TestRunFinished",
          at,
          payload: { ...lesson, kind: "run", outcome: "failed" },
        });
        break;
      case 2:
        events.push({ type: "HintRequested", at, payload: { ...lesson, costXp: 10 } });
        break;
      case 3:
        events.push({
          type: "TestRunFinished",
          at,
          payload: { ...lesson, kind: "submit", outcome: "passed" },
        });
        break;
      default:
        events.push({ type: "LessonCompleted", at, payload: { ...lesson, awardXp: 40 } });
    }
  }
  return events;
}

const context = {
  dayOf: domain.makeDayOf(() => 210),
  now: "2027-01-01T00:00:00.000Z",
};

describe("progress projection at scale", () => {
  it("folds 100k events into the whole snapshot", () => {
    const events = history(100_000);
    let xp = 0;
    const ms = (() => {
      const samples: number[] = [];
      for (let run = 0; run < 5; run++) {
        const t0 = performance.now();
        xp = domain.projectProgress(events, context).xp;
        samples.push(performance.now() - t0);
      }
      samples.sort((a, b) => a - b);
      return samples[2] ?? 0;
    })();
    expect(xp).toBeGreaterThan(0);
    expect(ms).toBeLessThan(report("project 100k events", ms, 200));
  });

  it("scales roughly linearly (10x events costs well under 30x time)", async () => {
    const small = history(10_000);
    const large = history(100_000);
    const a = await medianMs(() => domain.projectProgress(small, context), 5);
    const b = await medianMs(() => domain.projectProgress(large, context), 5);
    const ratio = b / Math.max(a, 0.5);
    process.stdout.write(`[perf] projection scaling 10k -> 100k events: x${ratio.toFixed(1)}\n`);
    expect(ratio).toBeLessThan(30);
  });
});

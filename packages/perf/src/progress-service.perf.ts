import { app, domain, testing } from "@questify/core";
import { describe, expect, it } from "vitest";
import { medianMs, report } from "./budget";

/**
 * Submitting a lesson records two events and re-projects the whole log after each (the service
 * keeps no incremental state on purpose: one pure projection, one source of truth). That must stay
 * unnoticeable even after years of use, so it is measured on a 100k-event history.
 */
describe("progress service at scale", () => {
  it("a passing submit stays fast on a 100k-event history", async () => {
    const store = testing.createInMemoryEventStore();
    const clock = testing.createFixedClock("2026-11-13T10:00:00.000Z");
    const logger = testing.createRecordingLogger();
    for (let i = 0; i < 100_000; i++) {
      await store.append({
        at: "2025-06-01T10:00:00.000Z",
        type: "TestRunFinished",
        schemaVersion: 1,
        payload: {
          courseId: "c",
          lessonId: `l${String(i % 400)}`,
          kind: "run",
          outcome: "failed",
          failedCount: 1,
        },
      });
    }
    const progress = new app.Progress({
      log: new app.EventLog({ store, clock, logger }),
      clock,
      dayOf: domain.makeDayOf(() => 0),
      logger,
    });
    await progress.load();
    const pass: domain.TestReport = {
      status: "passed",
      tests: [],
      stdoutTail: "",
      stderrTail: "",
      durationMs: 1,
      truncated: false,
    };

    let n = 0;
    const ms = await medianMs(async () => {
      n++;
      const outcome = await progress.recordRun(
        { courseId: "c", lessonId: `new-${String(n)}`, courseVersion: "1", baseXp: 20 },
        "submit",
        pass,
      );
      expect(outcome.completed).toBe(true);
    }, 5);
    expect(ms).toBeLessThan(report("record a passing submit (100k history)", ms, 250));
  });
});

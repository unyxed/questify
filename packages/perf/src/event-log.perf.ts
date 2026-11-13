import { app, domain, testing, type formats } from "@questify/core";
import { describe, expect, it } from "vitest";
import { medianMs, report } from "./budget";

/** A store that already holds `n` events (bulk-built, so the test measures reading, not setup). */
function filledStore(n: number) {
  const store = testing.createInMemoryEventStore();
  const rows = Array.from({ length: n }, (_, i) =>
    store.append({
      at: "2026-11-13T08:00:00.000Z",
      type: i % 10 === 9 ? "LessonCompleted" : "TestRunFinished",
      schemaVersion: 1,
      payload:
        i % 10 === 9
          ? { courseId: "c", lessonId: `l${String(i % 50)}`, courseVersion: "1", awardXp: 10 }
          : {
              courseId: "c",
              lessonId: `l${String(i % 50)}`,
              kind: "submit",
              outcome: "failed",
              failedCount: 1,
            },
    }),
  );
  return { store, ready: Promise.all(rows) };
}

/**
 * Loading and folding a long history is the cost of every app start (M3.4 Home). `core` parses
 * and validates each event with zod, so this is the pure-TypeScript part of "open + replay".
 */
describe("event log at scale", () => {
  it("loads (parses and validates) 100k events and folds them to XP", async () => {
    const { store, ready } = filledStore(100_000);
    await ready;
    const log = new app.EventLog({
      store,
      clock: testing.createFixedClock(),
      logger: testing.createRecordingLogger(),
    });
    const xp = (sum: number, e: formats.KnownEvent) =>
      e.type === "LessonCompleted" ? sum + e.payload.awardXp : sum;
    let total = 0;
    const ms = await medianMs(async () => {
      const { events, skipped } = await log.load();
      expect(skipped).toBe(0);
      total = domain.replay(events, 0, xp);
    }, 3);
    expect(total).toBe(10 * 10_000);
    expect(ms).toBeLessThan(report("load + fold 100k events (core)", ms, 300));
  });

  it("scales roughly linearly (10x events costs well under 30x time)", async () => {
    const time = async (n: number) => {
      const { store, ready } = filledStore(n);
      await ready;
      const log = new app.EventLog({
        store,
        clock: testing.createFixedClock(),
        logger: testing.createRecordingLogger(),
      });
      return medianMs(() => log.load(), 3);
    };
    const small = await time(10_000);
    const large = await time(100_000);
    const ratio = large / Math.max(small, 0.5);
    process.stdout.write(`[perf] load scaling 10k -> 100k events: x${ratio.toFixed(1)}\n`);
    expect(ratio).toBeLessThan(30);
  });
});

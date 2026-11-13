import { describe, expect, it } from "vitest";
import type { TestReport } from "../domain/test-report";
import { lessonStatus } from "../domain/progress-projection";
import { computeAward } from "../domain/progression";
import { makeDayOf } from "../domain/days";
import { ProgressUnavailableError } from "../domain/errors";
import {
  createFixedClock,
  createInMemoryEventStore,
  createRecordingLogger,
} from "../testing/index";
import { EventLog } from "./event-log";
import { Progress, type LessonProgressRef } from "./progress";

const GROW: LessonProgressRef = {
  courseId: "demo",
  lessonId: "grow",
  courseVersion: "0.1.0",
  baseXp: 100,
};
const SHRINK: LessonProgressRef = {
  courseId: "demo",
  lessonId: "shrink",
  courseVersion: "0.1.0",
  baseXp: 60,
};

const report = (status: TestReport["status"], failed = 0): TestReport => ({
  status,
  tests: Array.from({ length: failed }, (_, i) => ({
    id: String(i),
    name: `t${String(i)}`,
    outcome: "failed" as const,
    message: "",
    durationMs: 1,
    visibility: "visible" as const,
  })),
  stdoutTail: "",
  stderrTail: "",
  durationMs: 5,
  truncated: false,
});
const PASS = report("passed");
const FAIL = report("failed", 2);

function setup(start = "2026-11-13T10:00:00.000Z") {
  const store = createInMemoryEventStore();
  const clock = createFixedClock(start);
  const logger = createRecordingLogger();
  const make = () =>
    new Progress({
      log: new EventLog({ store, clock, logger }),
      clock,
      dayOf: makeDayOf(() => 0),
      logger,
    });
  return { store, clock, logger, make, progress: make() };
}

describe("Progress", () => {
  it("starts empty: level 1, no xp, no streak", () => {
    const { progress } = setup();
    expect(progress.snapshot).toMatchObject({ xp: 0, level: 1 });
    expect(progress.snapshot.streak.current).toBe(0);
  });

  it("a run never completes a lesson, even when every test passes", async () => {
    const { progress } = setup();
    const outcome = await progress.recordRun(GROW, "run", PASS);
    expect(outcome).toMatchObject({ passed: true, completed: false, award: null });
    expect(progress.snapshot.xp).toBe(0);
    expect(lessonStatus(progress.snapshot, "demo", "grow").status).toBe("in_progress");
  });

  it("a failing submit records the attempt and awards nothing", async () => {
    const { progress } = setup();
    const outcome = await progress.recordRun(GROW, "submit", FAIL);
    expect(outcome).toMatchObject({ passed: false, completed: false, award: null });
    expect(lessonStatus(progress.snapshot, "demo", "grow")).toMatchObject({
      attempts: 1,
      failedSubmits: 1,
    });
  });

  it("the first passing submit completes the lesson with the clean award (base + 20%)", async () => {
    const { progress } = setup();
    const outcome = await progress.recordRun(GROW, "submit", PASS);
    expect(outcome.completed).toBe(true);
    expect(outcome.award).toMatchObject({ base: 100, awarded: 120 });
    expect(progress.snapshot.xp).toBe(120);
    expect(progress.snapshot.level).toBe(2);
    expect(outcome.levelUp).toBe(true);
    expect(outcome.levelBefore).toBe(1);
    expect(lessonStatus(progress.snapshot, "demo", "grow").status).toBe("completed");
  });

  it("failed submits before the pass reduce the award the way computeAward says", async () => {
    const { progress } = setup();
    for (let i = 0; i < 4; i++) await progress.recordRun(GROW, "submit", FAIL);
    const outcome = await progress.recordRun(GROW, "submit", PASS);
    const expected = computeAward({ base: 100, failedSubmits: 4, hintsUsed: 0, revealed: false });
    expect(outcome.award?.awarded).toBe(expected);
    expect(expected).toBeLessThan(120);
  });

  it("a crash or timeout counts as a failed submit, not a pass", async () => {
    const { progress } = setup();
    const crashed = await progress.recordRun(GROW, "submit", report("crashed"));
    expect(crashed).toMatchObject({ passed: false, completed: false });
    expect(lessonStatus(progress.snapshot, "demo", "grow").failedSubmits).toBe(1);
  });

  it("passing again after completion gives no more xp", async () => {
    const { progress } = setup();
    await progress.recordRun(GROW, "submit", PASS);
    const again = await progress.recordRun(GROW, "submit", PASS);
    expect(again).toMatchObject({
      passed: true,
      completed: false,
      alreadyCompleted: true,
      award: null,
    });
    expect(progress.snapshot.xp).toBe(120);
  });

  it("two submits at the same moment complete the lesson only once", async () => {
    const { progress } = setup();
    const [a, b] = await Promise.all([
      progress.recordRun(GROW, "submit", PASS),
      progress.recordRun(GROW, "submit", PASS),
    ]);
    expect([a.completed, b.completed].filter(Boolean)).toHaveLength(1);
    expect(progress.snapshot.xp).toBe(120);
  });

  it("opening a lesson is recorded once", async () => {
    const { progress, store } = setup();
    await progress.lessonOpened(GROW);
    await progress.lessonOpened(GROW);
    const opens = (await store.read()).filter((e) => e.type === "LessonOpened");
    expect(opens).toHaveLength(1);
  });

  it("streak counts consecutive days of completed lessons", async () => {
    const { progress, clock } = setup("2026-11-12T10:00:00.000Z");
    await progress.recordRun(GROW, "submit", PASS);
    clock.set("2026-11-13T10:00:00.000Z");
    await progress.recordRun(SHRINK, "submit", PASS);
    expect(progress.snapshot.streak).toMatchObject({ current: 2, longest: 2 });
  });

  it("after a restart (a new Progress over the same store) the numbers are identical", async () => {
    const { progress, make } = setup();
    await progress.recordRun(GROW, "submit", FAIL);
    await progress.recordRun(GROW, "submit", PASS);
    await progress.recordRun(SHRINK, "submit", PASS);
    const before = progress.snapshot;

    const restarted = make();
    expect(restarted.snapshot.xp).toBe(0); // nothing loaded yet
    await restarted.load();
    expect(restarted.snapshot.xp).toBe(before.xp);
    expect(restarted.snapshot.level).toBe(before.level);
    expect(restarted.snapshot.streak).toEqual(before.streak);
    expect([...restarted.snapshot.lessons]).toEqual([...before.lessons]);
  });

  it("notifies subscribers when the snapshot changes", async () => {
    const { progress } = setup();
    let calls = 0;
    const off = progress.subscribe(() => calls++);
    await progress.recordRun(GROW, "submit", PASS);
    expect(calls).toBeGreaterThan(0);
    const seen = calls;
    off();
    await progress.recordRun(SHRINK, "submit", PASS);
    expect(calls).toBe(seen);
  });

  it("a store that refuses an append rejects the call and leaves the numbers as they were", async () => {
    const { store, clock, logger } = setup();
    const broken = {
      read: (after?: number) => store.read(after),
      append: () => Promise.reject(new Error("event log: disk full")),
    };
    const progress = new Progress({
      log: new EventLog({ store: broken, clock, logger }),
      clock,
      dayOf: makeDayOf(() => 0),
      logger,
    });
    await expect(progress.recordRun(GROW, "submit", PASS)).rejects.toThrow("disk full");
    expect(progress.snapshot.xp).toBe(0);
  });

  it("load skips and logs events from a newer app, keeping the rest", async () => {
    const { store, make, logger } = setup();
    await store.append({
      at: "2026-11-13T09:00:00.000Z",
      type: "FromTheFuture",
      schemaVersion: 9,
      payload: {},
    });
    const progress = make();
    await progress.recordRun(GROW, "submit", PASS);
    const restarted = make();
    await restarted.load();
    expect(restarted.snapshot.xp).toBe(120);
    expect(logger.entries.some((e) => e.level === "warn")).toBe(true);
  });
});

describe("Progress: an unreadable log", () => {
  function flaky(failReads: number) {
    const store = createInMemoryEventStore();
    let failures = failReads;
    const wrapped = {
      append: (e: Parameters<typeof store.append>[0]) => store.append(e),
      read: (after?: number) =>
        failures-- > 0 ? Promise.reject(new Error("event log: locked")) : store.read(after),
    };
    return { store, wrapped };
  }
  const deps = (wrapped: ReturnType<typeof flaky>["wrapped"]) => {
    const clock = createFixedClock("2026-11-13T10:00:00.000Z");
    const logger = createRecordingLogger();
    return new Progress({
      log: new EventLog({ store: wrapped, clock, logger }),
      clock,
      dayOf: makeDayOf(() => 0),
      logger,
    });
  };

  it("refuses to record while the history has never been read, and writes nothing", async () => {
    const { store, wrapped } = flaky(99);
    const progress = deps(wrapped);
    await expect(progress.load()).rejects.toThrow("locked");
    await expect(progress.recordRun(GROW, "submit", PASS)).rejects.toBeInstanceOf(
      ProgressUnavailableError,
    );
    expect(await store.read()).toEqual([]);
  });

  it("does not award a lesson twice when the first read failed but the log has history", async () => {
    const { store, wrapped } = flaky(1);
    // The learner already completed GROW in an earlier session.
    const earlier = deps(store);
    await earlier.recordRun(GROW, "submit", PASS);
    const progress = deps(wrapped);
    await expect(progress.load()).rejects.toThrow("locked"); // start-up read fails once
    const outcome = await progress.recordRun(GROW, "submit", PASS); // retries the read first
    expect(outcome).toMatchObject({ completed: false, alreadyCompleted: true, award: null });
    expect(progress.snapshot.xp).toBe(120);
  });
});

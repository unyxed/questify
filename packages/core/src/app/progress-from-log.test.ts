import { describe, expect, it } from "vitest";
import { lessonStatus, makeDayOf, projectProgress } from "../domain/index";
import {
  createFixedClock,
  createInMemoryEventStore,
  createRecordingLogger,
} from "../testing/index";
import { EventLog } from "./event-log";

/** The real chain: record through EventLog (validated, clock-stamped), load, project. */
describe("progress from the event log", () => {
  it("recorded events project to xp, level, streak and lesson status", async () => {
    const clock = createFixedClock("2026-11-10T10:00:00.000Z");
    const log = new EventLog({
      store: createInMemoryEventStore(),
      clock,
      logger: createRecordingLogger(),
    });
    const lesson = { courseId: "demo", lessonId: "grow" };

    await log.record({ type: "LessonOpened", payload: lesson });
    clock.advance(60_000);
    await log.record({
      type: "TestRunFinished",
      payload: { ...lesson, kind: "submit", outcome: "passed", failedCount: 0 },
    });
    await log.record({
      type: "LessonCompleted",
      payload: { ...lesson, courseVersion: "0.1.0", awardXp: 120 },
    });
    clock.set("2026-11-11T10:00:00.000Z");
    await log.record({ type: "HintRequested", payload: { ...lesson, tier: 1, costXp: 10 } });
    await log.record({
      type: "LessonCompleted",
      payload: { courseId: "demo", lessonId: "shrink", courseVersion: "0.1.0", awardXp: 60 },
    });

    const { events } = await log.load();
    const p = projectProgress(events, {
      dayOf: makeDayOf(() => 0),
      now: clock.now().toISOString(),
    });

    expect(p.xp).toBe(120 + 60 - 10);
    expect(p.level).toBe(2);
    expect(p.streak).toMatchObject({ current: 2, longest: 2 });
    expect(lessonStatus(p, "demo", "grow")).toMatchObject({ status: "completed", attempts: 1 });
    expect(lessonStatus(p, "demo", "shrink").status).toBe("completed");
  });
});

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { replay } from "../domain/replay";
import { InvalidEventError } from "../domain/errors";
import type { DomainEvent } from "../formats/events";
import {
  createFixedClock,
  createInMemoryEventStore,
  createRecordingLogger,
} from "../testing/index";
import { EventLog } from "./event-log";

function setup() {
  const store = createInMemoryEventStore();
  const clock = createFixedClock("2026-11-13T08:00:00.000Z");
  const logger = createRecordingLogger();
  return { store, clock, logger, log: new EventLog({ store, clock, logger }) };
}

const opened = (lessonId: string): DomainEvent => ({
  type: "LessonOpened",
  payload: { courseId: "c", lessonId },
});

describe("EventLog", () => {
  it("stamps the injected clock time and returns the stored event", async () => {
    const { log, clock } = setup();
    clock.set("2026-11-14T01:02:03.000Z");
    const e = await log.record(opened("a"));
    expect(e).toMatchObject({ id: 1, at: "2026-11-14T01:02:03.000Z", type: "LessonOpened" });
  });

  it("refuses a payload that does not fit, and stores nothing", async () => {
    const { log, store } = setup();
    const bad = { type: "LessonCompleted", payload: { courseId: "c" } } as unknown as DomainEvent;
    await expect(log.record(bad)).rejects.toBeInstanceOf(InvalidEventError);
    expect(await store.read()).toEqual([]);
  });

  it("refuses an unknown type", async () => {
    const { log } = setup();
    const bad = { type: "Nope", payload: {} } as unknown as DomainEvent;
    await expect(log.record(bad)).rejects.toBeInstanceOf(InvalidEventError);
  });

  it("loads events written earlier (a restart: a new EventLog over the same store)", async () => {
    const { store, clock, logger, log } = setup();
    await log.record(opened("a"));
    await log.record(opened("b"));
    const reopened = new EventLog({ store, clock, logger });
    const { events, skipped } = await reopened.load();
    expect(events.map((e) => e.payload)).toEqual([
      { courseId: "c", lessonId: "a" },
      { courseId: "c", lessonId: "b" },
    ]);
    expect(skipped).toBe(0);
  });

  it("skips and logs events from a newer app instead of crashing", async () => {
    const { log, store, logger } = setup();
    await log.record(opened("a"));
    await store.append({
      at: "2026-11-13T09:00:00.000Z",
      type: "FromTheFuture",
      schemaVersion: 5,
      payload: {},
    });
    await log.record(opened("b"));
    const { events, skipped } = await log.load();
    expect(events).toHaveLength(2);
    expect(skipped).toBe(1);
    expect(logger.entries.some((e) => e.level === "warn")).toBe(true);
  });

  it("loads only events after an id", async () => {
    const { log } = setup();
    await log.record(opened("a"));
    await log.record(opened("b"));
    expect((await log.load(1)).events.map((e) => e.id)).toEqual([2]);
  });
});

describe("replay", () => {
  it("folds the log into a state, and replaying the same log twice gives the same state", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.string({ minLength: 1, maxLength: 8 }), { maxLength: 30 }),
        async (ids) => {
          const { log } = setup();
          for (const id of ids) await log.record(opened(id));
          const { events } = await log.load();
          const opens = (s: ReadonlyMap<string, number>, e: (typeof events)[number]) =>
            e.type === "LessonOpened"
              ? new Map(s).set(e.payload.lessonId, (s.get(e.payload.lessonId) ?? 0) + 1)
              : s;
          const first = replay(events, new Map<string, number>(), opens);
          const second = replay((await log.load()).events, new Map<string, number>(), opens);
          expect([...second]).toEqual([...first]);
          expect([...first.values()].reduce((a, b) => a + b, 0)).toBe(ids.length);
        },
      ),
      { numRuns: 25 },
    );
  });

  it("is a no-op for an empty log", () => {
    expect(replay([], 42, (s: number) => s + 1)).toBe(42);
  });
});

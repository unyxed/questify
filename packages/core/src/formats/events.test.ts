import { describe, expect, it } from "vitest";
import { EVENT_SCHEMA_VERSION, parseStoredEvent, type RawStoredEvent } from "./events";

const stored = (over: Partial<RawStoredEvent>): RawStoredEvent => ({
  id: 7,
  at: "2026-11-13T08:00:00.000Z",
  type: "LessonOpened",
  schemaVersion: EVENT_SCHEMA_VERSION,
  payload: { courseId: "c", lessonId: "l" },
  ...over,
});

describe("parseStoredEvent", () => {
  it("accepts a known event and keeps id and time", () => {
    const r = parseStoredEvent(stored({}));
    expect(r).toEqual({
      ok: true,
      event: {
        id: 7,
        at: "2026-11-13T08:00:00.000Z",
        type: "LessonOpened",
        payload: { courseId: "c", lessonId: "l" },
      },
    });
  });

  it("ignores extra fields, so a newer app adding a field never breaks an older reader", () => {
    const r = parseStoredEvent(stored({ payload: { courseId: "c", lessonId: "l", extra: 1 } }));
    expect(r.ok).toBe(true);
  });

  it("reports (does not throw on) an unknown type", () => {
    const r = parseStoredEvent(stored({ type: "FromTheFuture" }));
    expect(r).toMatchObject({ ok: false, id: 7, reason: "unknown event type" });
  });

  it("reports an event written by a newer schema version", () => {
    const r = parseStoredEvent(stored({ schemaVersion: EVENT_SCHEMA_VERSION + 1 }));
    expect(r).toMatchObject({ ok: false, reason: "written by a newer app version" });
  });

  it("names the field when a payload does not fit", () => {
    const r = parseStoredEvent(
      stored({
        type: "LessonCompleted",
        payload: { courseId: "c", lessonId: "l", courseVersion: "1", awardXp: -5 },
      }),
    );
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.reason).toContain("awardXp");
  });

  it("does not treat inherited names like constructor as event types", () => {
    expect(parseStoredEvent(stored({ type: "constructor" }))).toMatchObject({ ok: false });
    expect(parseStoredEvent(stored({ type: "__proto__" }))).toMatchObject({ ok: false });
  });
});

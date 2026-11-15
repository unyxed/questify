import { z } from "zod";
import { nonEmpty } from "./common";

/** Version of the event payload shapes below. Add optional fields freely; anything else bumps it. */
export const EVENT_SCHEMA_VERSION = 1;

/** An event as read from the store (the same shape as the `StoredEvent` port type). */
export interface RawStoredEvent {
  readonly id: number;
  readonly at: string;
  readonly type: string;
  readonly schemaVersion: number;
  readonly payload: unknown;
}

const lesson = { courseId: nonEmpty, lessonId: nonEmpty };
const count = z.number().int().nonnegative();
const tier = z.number().int().min(1).max(3);

/**
 * Payload of every event type this app version understands (docs/spec/progression.md). Fields are
 * added, never reinterpreted: old events stay valid forever, so unknown extra fields are ignored.
 */
export const EVENT_PAYLOADS = {
  LessonOpened: z.object({ ...lesson }),
  TestRunFinished: z.object({
    ...lesson,
    kind: z.enum(["run", "submit"]),
    outcome: z.enum(["passed", "failed", "error"]),
    failedCount: count,
  }),
  LessonCompleted: z.object({ ...lesson, courseVersion: nonEmpty, awardXp: count }),
  HintRequested: z.object({ ...lesson, tier, costXp: count, question: z.string().optional() }),
  HintDelivered: z.object({
    ...lesson,
    tier,
    source: z.enum(["authored", "ai", "fallback"]),
    text: z.string().optional(),
    question: z.string().optional(),
    leak_rejected: z.boolean().optional(),
    provider: z.string().optional(),
  }),
  SolutionRevealed: z.object({ ...lesson }),
} as const;

export type EventType = keyof typeof EVENT_PAYLOADS;

type PayloadOf<T extends EventType> = z.infer<(typeof EVENT_PAYLOADS)[T]>;

/** An event of a known type with a validated payload, as stored. */
export type KnownEvent = {
  [T in EventType]: {
    readonly id: number;
    readonly at: string;
    readonly type: T;
    readonly payload: Readonly<PayloadOf<T>>;
  };
}[EventType];

/** What to record: a type and its payload; the id and time are added by the log. */
export type DomainEvent = {
  [T in EventType]: { readonly type: T; readonly payload: PayloadOf<T> };
}[EventType];

export type ParsedEvent =
  | { readonly ok: true; readonly event: KnownEvent }
  | { readonly ok: false; readonly id: number; readonly type: string; readonly reason: string };

export function isEventType(type: string): type is EventType {
  return Object.hasOwn(EVENT_PAYLOADS, type);
}

/**
 * Reads a stored event. An event this version does not understand (unknown type, newer schema, or
 * a payload that does not fit) is reported, never thrown: the log keeps it, and an older app must
 * not crash on data written by a newer one.
 */
export function parseStoredEvent(stored: RawStoredEvent): ParsedEvent {
  const fail = (reason: string): ParsedEvent => ({
    ok: false,
    id: stored.id,
    type: stored.type,
    reason,
  });
  if (!isEventType(stored.type)) return fail("unknown event type");
  if (stored.schemaVersion > EVENT_SCHEMA_VERSION) return fail("written by a newer app version");
  const parsed = EVENT_PAYLOADS[stored.type].safeParse(stored.payload);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first && first.path.length > 0 ? first.path.map(String).join(".") : "payload";
    return fail(`invalid ${where}: ${first?.message ?? "does not match"}`);
  }
  return {
    ok: true,
    // The payload was validated against this very type's schema just above.
    event: { id: stored.id, at: stored.at, type: stored.type, payload: parsed.data } as KnownEvent,
  };
}

import { InvalidEventError } from "../domain/errors";
import {
  EVENT_PAYLOADS,
  EVENT_SCHEMA_VERSION,
  isEventType,
  parseStoredEvent,
  type DomainEvent,
  type KnownEvent,
} from "../formats/events";
import type { Clock } from "../ports/clock";
import type { EventStore } from "../ports/event-store";
import type { Logger } from "../ports/logger";

export interface EventLogDeps {
  readonly store: EventStore;
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface LoadedEvents {
  readonly events: readonly KnownEvent[];
  /** Events kept in the log but not understood by this app version. */
  readonly skipped: number;
}

/**
 * The typed front of the event store: validates what is recorded, stamps it with the injected
 * clock, and reads back only events this version understands (ADR 0004).
 */
export class EventLog {
  readonly #store: EventStore;
  readonly #clock: Clock;
  readonly #logger: Logger;

  constructor(deps: EventLogDeps) {
    this.#store = deps.store;
    this.#clock = deps.clock;
    this.#logger = deps.logger;
  }

  /** Validates and appends one event. Throws InvalidEventError for a payload that does not fit. */
  async record(event: DomainEvent): Promise<KnownEvent> {
    // Callers are typed, but the type string can still come from a plugin or a bad cast.
    const type: string = event.type;
    if (!isEventType(type)) throw new InvalidEventError(type, "unknown event type");
    const parsed = EVENT_PAYLOADS[type].safeParse(event.payload);
    if (!parsed.success) {
      throw new InvalidEventError(type, parsed.error.issues[0]?.message ?? "invalid payload");
    }
    const stored = await this.#store.append({
      at: this.#clock.now().toISOString(),
      type,
      schemaVersion: EVENT_SCHEMA_VERSION,
      payload: parsed.data,
    });
    const result = parseStoredEvent(stored);
    if (!result.ok) throw new InvalidEventError(type, result.reason);
    return result.event;
  }

  /** Every understood event after `afterId`, oldest first; the rest are counted and logged once. */
  async load(afterId = 0): Promise<LoadedEvents> {
    const stored = await this.#store.read(afterId);
    const events: KnownEvent[] = [];
    const reasons = new Map<string, number>();
    for (const item of stored) {
      const parsed = parseStoredEvent(item);
      if (parsed.ok) events.push(parsed.event);
      else reasons.set(parsed.reason, (reasons.get(parsed.reason) ?? 0) + 1);
    }
    const skipped = stored.length - events.length;
    if (skipped > 0) {
      this.#logger.warn("event log: skipped events this version does not understand", {
        skipped,
        reasons: [...reasons].map(([r, n]) => `${r} x${String(n)}`).join("; "),
      });
    }
    return { events, skipped };
  }
}

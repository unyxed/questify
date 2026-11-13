/** What `core` hands the store. The store assigns the id and never looks inside `payload`. */
export interface NewEvent {
  /** UTC instant, ISO 8601, from the injected Clock. */
  readonly at: string;
  readonly type: string;
  readonly schemaVersion: number;
  /** Any JSON value; `core` validates it against the event type's schema. */
  readonly payload: unknown;
}

export interface StoredEvent extends NewEvent {
  /** 1, 2, 3, ... never reused, strictly increasing. */
  readonly id: number;
}

/**
 * The append-only event log (ADR 0004). Events are immutable: there is no update and no delete,
 * and the host database enforces that itself.
 */
export interface EventStore {
  /** Appends one event and returns it with its id. Rejects with a readable message if refused. */
  append(event: NewEvent): Promise<StoredEvent>;
  /** Every event with an id greater than `afterId` (default: all), oldest first. */
  read(afterId?: number): Promise<readonly StoredEvent[]>;
}

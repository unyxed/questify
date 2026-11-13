import type { EventStore, NewEvent, StoredEvent } from "../ports/event-store";

/** EventStore in memory, with the same refusals as the host store. Never wired into the app. */
export function createInMemoryEventStore(): EventStore {
  const events: StoredEvent[] = [];
  return {
    append(event: NewEvent): Promise<StoredEvent> {
      if (event.type === "" || event.type.length > 64) {
        return Promise.reject(new Error("event log: event type must be 1 to 64 characters"));
      }
      if (event.at === "" || event.at.length > 40) {
        return Promise.reject(new Error("event log: event time must be an ISO 8601 UTC string"));
      }
      // JSON round trip, like a real store: what you read back is what JSON can represent.
      const payload: unknown = JSON.parse(JSON.stringify(event.payload));
      const stored: StoredEvent = { ...event, payload, id: events.length + 1 };
      events.push(stored);
      return Promise.resolve(stored);
    },
    read(afterId = 0): Promise<readonly StoredEvent[]> {
      return Promise.resolve(events.filter((e) => e.id > afterId));
    },
  };
}

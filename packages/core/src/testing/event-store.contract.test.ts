/** Mirrors src-tauri/src/store/tests.rs (same cases, same names). */
import { describe, expect, it } from "vitest";
import type { EventStore, NewEvent } from "../ports/event-store";
import { createInMemoryEventStore } from "./in-memory-event-store";

const ev = (type: string, payload: unknown = {}): NewEvent => ({
  at: "2026-11-13T08:00:00.000Z",
  type,
  schemaVersion: 1,
  payload,
});

export function eventStoreContract(name: string, make: () => EventStore): void {
  describe(`EventStore contract: ${name}`, () => {
    it("append assigns increasing ids starting at one", async () => {
      const store = make();
      const a = await store.append(ev("A"));
      const b = await store.append(ev("B"));
      expect([a.id, b.id]).toEqual([1, 2]);
    });

    it("read returns events in order with every field intact", async () => {
      const store = make();
      await store.append(ev("A", { n: 1 }));
      await store.append(ev("B", { n: 2 }));
      const all = await store.read();
      expect(all.map((e) => e.type)).toEqual(["A", "B"]);
      expect(all[1]).toEqual({
        id: 2,
        at: "2026-11-13T08:00:00.000Z",
        type: "B",
        schemaVersion: 1,
        payload: { n: 2 },
      });
    });

    it("read after an id returns only later events", async () => {
      const store = make();
      for (let n = 0; n < 4; n++) await store.append(ev("A", { n }));
      expect((await store.read(2)).map((e) => e.id)).toEqual([3, 4]);
    });

    it("a nested payload round trips exactly", async () => {
      const store = make();
      const payload = { a: [1, 2.5, null, true], b: { c: 'é \u{1F600} "q"' } };
      await store.append(ev("A", payload));
      expect((await store.read())[0]?.payload).toEqual(payload);
    });

    it("unknown types are stored as they are", async () => {
      const store = make();
      await store.append({ ...ev("FromTheFuture", { x: 1 }), schemaVersion: 9 });
      const first = (await store.read())[0];
      expect([first?.type, first?.schemaVersion]).toEqual(["FromTheFuture", 9]);
    });

    it("an empty type or time is refused", async () => {
      const store = make();
      await expect(store.append(ev(""))).rejects.toThrow();
      await expect(store.append({ ...ev("A"), at: "" })).rejects.toThrow();
      expect(await store.read()).toEqual([]);
    });
  });
}

eventStoreContract("in-memory", createInMemoryEventStore);

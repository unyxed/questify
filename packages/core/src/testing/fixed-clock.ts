import type { Clock } from "../ports/clock";

/** A Clock that stays where you put it, until `set` or `advance`. For tests and stories. */
export interface FixedClock extends Clock {
  set(iso: string): void;
  advance(ms: number): void;
}

export function createFixedClock(iso = "2026-01-01T12:00:00.000Z"): FixedClock {
  let ms = Date.parse(iso);
  return {
    now: () => new Date(ms),
    set(next) {
      ms = Date.parse(next);
    },
    advance(by) {
      ms += by;
    },
  };
}

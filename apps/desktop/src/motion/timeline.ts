import type { Scheduler } from "./scheduler";
import { type EasingFn, MOTION_EASINGS } from "./tokens";

export type TimelineStep =
  | { readonly kind: "delay"; readonly durationMs: number }
  | { readonly kind: "action"; readonly run: () => void }
  | {
      readonly kind: "tween";
      readonly from: number;
      readonly to: number;
      readonly durationMs: number;
      readonly easing?: EasingFn | undefined;
      readonly onUpdate: (value: number, progress: number) => void;
    }
  | { readonly kind: "sequence"; readonly steps: readonly TimelineStep[] }
  | { readonly kind: "parallel"; readonly steps: readonly TimelineStep[] };

export interface TweenStepOptions {
  readonly from: number;
  readonly to: number;
  readonly durationMs: number;
  readonly easing?: EasingFn | undefined;
  readonly onUpdate: (value: number, progress: number) => void;
}

export const delay = (durationMs: number): TimelineStep => ({
  kind: "delay",
  durationMs: Math.max(0, durationMs),
});

export const action = (run: () => void): TimelineStep => ({
  kind: "action",
  run,
});

export const tween = (opts: TweenStepOptions): TimelineStep => ({
  kind: "tween",
  from: opts.from,
  to: opts.to,
  durationMs: Math.max(0, opts.durationMs),
  ...(opts.easing ? { easing: opts.easing } : {}),
  onUpdate: opts.onUpdate,
});

export const sequence = (...steps: (TimelineStep | readonly TimelineStep[])[]): TimelineStep => ({
  kind: "sequence",
  steps: steps.flat(),
});

export const parallel = (...steps: (TimelineStep | readonly TimelineStep[])[]): TimelineStep => ({
  kind: "parallel",
  steps: steps.flat(),
});

type FlattenedAction = {
  readonly kind: "action";
  readonly startMs: number;
  readonly run: () => void;
  fired: boolean;
};

type FlattenedTween = {
  readonly kind: "tween";
  readonly startMs: number;
  readonly durationMs: number;
  readonly from: number;
  readonly to: number;
  readonly easing: EasingFn;
  readonly onUpdate: (value: number, progress: number) => void;
  hasStarted: boolean;
  hasEnded: boolean;
};

type FlattenedItem = FlattenedAction | FlattenedTween;

function flattenStep(
  step: TimelineStep,
  offsetMs: number,
): { items: FlattenedItem[]; durationMs: number } {
  switch (step.kind) {
    case "delay":
      return { items: [], durationMs: step.durationMs };
    case "action":
      return {
        items: [
          {
            kind: "action",
            startMs: offsetMs,
            run: step.run,
            fired: false,
          },
        ],
        durationMs: 0,
      };
    case "tween":
      return {
        items: [
          {
            kind: "tween",
            startMs: offsetMs,
            durationMs: step.durationMs,
            from: step.from,
            to: step.to,
            easing: step.easing ?? MOTION_EASINGS.easeOut,
            onUpdate: step.onUpdate,
            hasStarted: false,
            hasEnded: false,
          },
        ],
        durationMs: step.durationMs,
      };
    case "sequence": {
      let current = offsetMs;
      const items: FlattenedItem[] = [];
      for (const sub of step.steps) {
        const res = flattenStep(sub, current);
        items.push(...res.items);
        current += res.durationMs;
      }
      return { items, durationMs: current - offsetMs };
    }
    case "parallel": {
      let maxDuration = 0;
      const items: FlattenedItem[] = [];
      for (const sub of step.steps) {
        const res = flattenStep(sub, offsetMs);
        items.push(...res.items);
        maxDuration = Math.max(maxDuration, res.durationMs);
      }
      return { items, durationMs: maxDuration };
    }
  }
}

export interface TimelineOptions {
  readonly steps?: readonly TimelineStep[] | undefined;
  readonly scheduler?: Scheduler | undefined;
  readonly reduceMotion?: boolean | undefined;
  readonly onComplete?: (() => void) | undefined;
}

export interface Timeline {
  readonly durationMs: number;
  readonly elapsedMs: number;
  readonly progress: number;
  readonly isPlaying: boolean;
  readonly isDone: boolean;
  add(step: TimelineStep): this;
  delay(durationMs: number): this;
  action(run: () => void): this;
  tween(opts: TweenStepOptions): this;
  sequence(steps: readonly TimelineStep[]): this;
  parallel(steps: readonly TimelineStep[]): this;
  play(): this;
  pause(): this;
  stop(): this;
  /** Pure deterministic step. Returns true while active, false when completed. */
  step(dtMs: number): boolean;
  seek(timeMs: number): this;
}

export function createTimeline(options: TimelineOptions = {}): Timeline {
  const rootSteps: TimelineStep[] = options.steps ? [...options.steps] : [];
  let compiledItems: FlattenedItem[] | null = null;
  let totalDurationMs = 0;

  let elapsedMs = 0;
  let isPlaying = false;
  let isDone = false;
  let unsubscribe: (() => void) | null = null;

  const compile = (): { items: FlattenedItem[]; durationMs: number } => {
    if (compiledItems !== null) {
      return { items: compiledItems, durationMs: totalDurationMs };
    }
    const res = flattenStep({ kind: "sequence", steps: rootSteps }, 0);
    // Sort items by startMs so actions fire deterministically in chronological order
    res.items.sort((a, b) => a.startMs - b.startMs);
    compiledItems = res.items;
    totalDurationMs = res.durationMs;
    return res;
  };

  const finish = () => {
    if (isDone) return;
    isDone = true;
    isPlaying = false;
    elapsedMs = totalDurationMs;

    const { items } = compile();
    // Ensure all actions fire exactly once
    for (const item of items) {
      if (item.kind === "action" && !item.fired) {
        item.fired = true;
        item.run();
      } else if (item.kind === "tween") {
        item.hasStarted = true;
        item.hasEnded = true;
        item.onUpdate(item.to, 1);
      }
    }

    if (unsubscribe !== null) {
      unsubscribe();
      unsubscribe = null;
    }
    options.onComplete?.();
  };

  const step = (dtMs: number): boolean => {
    if (isDone) return false;
    if (dtMs < 0) return true;

    const { items, durationMs } = compile();

    // If zero duration and reduceMotion or instantly finished
    if (durationMs === 0 && dtMs >= 0) {
      finish();
      return false;
    }

    elapsedMs += dtMs;

    for (const item of items) {
      if (item.kind === "action") {
        if (!item.fired && elapsedMs >= item.startMs) {
          item.fired = true;
          item.run();
        }
      } else {
        if (elapsedMs >= item.startMs + item.durationMs) {
          if (!item.hasEnded) {
            item.hasStarted = true;
            item.hasEnded = true;
            item.onUpdate(item.to, 1);
          }
        } else if (elapsedMs >= item.startMs) {
          item.hasStarted = true;
          const p =
            item.durationMs === 0
              ? 1
              : Math.min(1, Math.max(0, (elapsedMs - item.startMs) / item.durationMs));
          const val = item.from + (item.to - item.from) * item.easing(p);
          item.onUpdate(val, p);
        }
      }
    }

    if (elapsedMs >= durationMs) {
      finish();
      return false;
    }

    return true;
  };

  const play = function (this: Timeline): Timeline {
    if (isDone) return this;
    if (isPlaying) return this;

    // Under reduce-motion: execute everything synchronously and return idle
    if (options.reduceMotion) {
      finish();
      return this;
    }

    const { durationMs } = compile();
    if (durationMs === 0) {
      finish();
      return this;
    }

    isPlaying = true;
    if (options.scheduler !== undefined) {
      unsubscribe = options.scheduler.subscribe((dtMs) => {
        const active = step(dtMs);
        if (!active && unsubscribe !== null) {
          unsubscribe();
          unsubscribe = null;
        }
        return active;
      });
    }

    return this;
  };

  const pause = function (this: Timeline): Timeline {
    isPlaying = false;
    if (unsubscribe !== null) {
      unsubscribe();
      unsubscribe = null;
    }
    return this;
  };

  const stop = function (this: Timeline): Timeline {
    isDone = true;
    isPlaying = false;
    if (unsubscribe !== null) {
      unsubscribe();
      unsubscribe = null;
    }
    return this;
  };

  const seek = function (this: Timeline, targetTimeMs: number): Timeline {
    if (isDone) return this;
    const { items, durationMs } = compile();
    const clamped = Math.min(durationMs, Math.max(0, targetTimeMs));
    elapsedMs = clamped;

    for (const item of items) {
      if (item.kind === "action") {
        if (!item.fired && elapsedMs >= item.startMs) {
          item.fired = true;
          item.run();
        }
      } else {
        if (elapsedMs >= item.startMs + item.durationMs) {
          item.hasStarted = true;
          item.hasEnded = true;
          item.onUpdate(item.to, 1);
        } else if (elapsedMs >= item.startMs) {
          item.hasStarted = true;
          const p = (elapsedMs - item.startMs) / item.durationMs;
          const val = item.from + (item.to - item.from) * item.easing(p);
          item.onUpdate(val, p);
        }
      }
    }

    if (elapsedMs >= durationMs) {
      finish();
    }

    return this;
  };

  const timeline: Timeline = {
    get durationMs() {
      return compile().durationMs;
    },
    get elapsedMs() {
      return elapsedMs;
    },
    get progress() {
      const total = compile().durationMs;
      return total === 0 ? (isDone ? 1 : 0) : Math.min(1, Math.max(0, elapsedMs / total));
    },
    get isPlaying() {
      return isPlaying;
    },
    get isDone() {
      return isDone;
    },
    add(stepItem: TimelineStep) {
      if (isPlaying) throw new Error("Cannot add steps to a playing timeline");
      rootSteps.push(stepItem);
      compiledItems = null;
      return this;
    },
    delay(durationMs: number) {
      return this.add(delay(durationMs));
    },
    action(run: () => void) {
      return this.add(action(run));
    },
    tween(opts: TweenStepOptions) {
      return this.add(tween(opts));
    },
    sequence(steps: readonly TimelineStep[]) {
      return this.add(sequence(...steps));
    },
    parallel(steps: readonly TimelineStep[]) {
      return this.add(parallel(...steps));
    },
    play,
    pause,
    stop,
    step,
    seek,
  };

  return timeline;
}

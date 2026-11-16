import type { AdaptiveDegradation } from "./adaptive-degradation";

/**
 * The shared animation scheduler (docs/spec/motion.md): one frame loop for every animation in the
 * window. It runs only while something is subscribed, so idle means no loop. Time comes from an
 * injected frame source, so tests step animations deterministically.
 */
export interface FrameSource {
  /** Asks for one callback on the next frame; returns a handle for `cancel`. */
  request(callback: (nowMs: number) => void): number;
  cancel(handle: number): void;
}

/** Called once per frame with the time since the last frame. Return `false` to stop. */
export type Tick = (dtMs: number, nowMs: number) => boolean | undefined;

export interface Scheduler {
  /** Starts calling `tick` every frame until it returns false or the result is called. */
  subscribe(tick: Tick): () => void;
  /** How many animations are running. Zero means no frame is requested. */
  readonly active: number;
}

/**
 * The step reported on the first frame of a loop, when there is no previous frame to measure
 * against. Zero would waste a frame (exponential smoothing does not move at dt 0), which is
 * visible when an animation restarts on every keystroke.
 */
export const FIRST_FRAME_MS = 1000 / 60;

/** The longest step reported to a tick, so a backgrounded window does not jump on return. */
const MAX_DT_MS = 64;

export const browserFrames: FrameSource = {
  request: (callback) => window.requestAnimationFrame(callback),
  cancel: (handle) => {
    window.cancelAnimationFrame(handle);
  },
};

export function createScheduler(
  frames: FrameSource = browserFrames,
  degradation?: AdaptiveDegradation,
): Scheduler {
  const ticks = new Set<Tick>();
  let handle: number | null = null;
  let last: number | null = null;
  let accumulatedDt = 0;

  const frame = (now: number) => {
    handle = null;
    const previous = last;
    const dt =
      previous === null ? FIRST_FRAME_MS : Math.min(Math.max(now - previous, 0), MAX_DT_MS);
    last = now;

    // The first step is nominal, not measured, so it must not skew the frame-time monitor.
    if (previous !== null && dt > 0 && degradation) {
      degradation.recordFrame(dt);
    }

    if (degradation?.shouldThrottleFrame(now)) {
      accumulatedDt = Math.min(accumulatedDt + dt, MAX_DT_MS);
      if (ticks.size > 0) handle = frames.request(frame);
      return;
    }

    const tickDt = Math.min(accumulatedDt + dt, MAX_DT_MS);
    accumulatedDt = 0;

    for (const tick of [...ticks]) {
      if (tick(tickDt, now) === false) ticks.delete(tick);
    }
    if (ticks.size > 0) handle = frames.request(frame);
    else {
      last = null;
      accumulatedDt = 0;
    }
  };

  return {
    subscribe(tick) {
      ticks.add(tick);
      handle ??= frames.request(frame);
      return () => {
        ticks.delete(tick);
        if (ticks.size === 0 && handle !== null) {
          frames.cancel(handle);
          handle = null;
          last = null;
          accumulatedDt = 0;
        }
      };
    },
    get active() {
      return ticks.size;
    },
  };
}

/** Moves `current` toward `target` with exponential smoothing; `tauMs` is the time constant. */
export function smoothToward(current: number, target: number, dtMs: number, tauMs: number): number {
  if (tauMs <= 0) return target;
  const k = 1 - Math.exp(-dtMs / tauMs);
  return current + (target - current) * k;
}

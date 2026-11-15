import type { Scheduler } from "./scheduler";
import { type EasingFn, MOTION_EASINGS } from "./tokens";

export interface TweenOptions {
  readonly from: number;
  readonly to: number;
  readonly durationMs: number;
  readonly easing?: EasingFn | undefined;
  readonly reduceMotion?: boolean | undefined;
  readonly onUpdate: (value: number, progress: number) => void;
  readonly onComplete?: (() => void) | undefined;
}

export interface Tween {
  readonly from: number;
  readonly to: number;
  readonly durationMs: number;
  readonly isDone: boolean;
  readonly current: number;
  readonly progress: number;
  /** Steps the animation by dtMs. Returns true while active, false when completed. */
  step(dtMs: number): boolean;
  /** Jumps directly to a given progress [0, 1]. */
  seek(progress: number): void;
  /** Halts animation and cleans up any scheduler subscription. */
  stop(): void;
}

export function createTween(options: TweenOptions, scheduler?: Scheduler): Tween {
  const {
    from,
    to,
    durationMs,
    easing = MOTION_EASINGS.easeOut,
    reduceMotion = false,
    onUpdate,
    onComplete,
  } = options;

  let elapsedMs = 0;
  let isDone = false;
  let current = from;
  let progress = 0;
  let unsubscribe: (() => void) | null = null;

  const finish = () => {
    if (isDone) return;
    isDone = true;
    progress = 1;
    current = to;
    onUpdate(to, 1);
    if (unsubscribe !== null) {
      unsubscribe();
      unsubscribe = null;
    }
    onComplete?.();
  };

  // Instant completion under reduced motion or 0 duration:
  // idle means no loop, so never subscribe to scheduler!
  if (reduceMotion || durationMs <= 0) {
    finish();
    return {
      from,
      to,
      durationMs,
      get isDone() {
        return true;
      },
      get current() {
        return to;
      },
      get progress() {
        return 1;
      },
      step: () => false,
      seek: () => undefined,
      stop: () => undefined,
    };
  }

  // Initial update
  onUpdate(from, 0);

  const step = (dtMs: number): boolean => {
    if (isDone) return false;
    if (dtMs <= 0) return true;

    elapsedMs += dtMs;
    const p = Math.min(1, Math.max(0, elapsedMs / durationMs));
    progress = p;

    if (p >= 1) {
      finish();
      return false;
    }

    const eased = easing(p);
    current = from + (to - from) * eased;
    onUpdate(current, p);
    return true;
  };

  const seek = (targetProgress: number): void => {
    if (isDone) return;
    const clamped = Math.min(1, Math.max(0, targetProgress));
    progress = clamped;
    elapsedMs = clamped * durationMs;

    if (clamped >= 1) {
      finish();
      return;
    }

    const eased = easing(clamped);
    current = from + (to - from) * eased;
    onUpdate(current, clamped);
  };

  const stop = (): void => {
    if (isDone) return;
    isDone = true;
    if (unsubscribe !== null) {
      unsubscribe();
      unsubscribe = null;
    }
  };

  const tween: Tween = {
    from,
    to,
    durationMs,
    get isDone() {
      return isDone;
    },
    get current() {
      return current;
    },
    get progress() {
      return progress;
    },
    step,
    seek,
    stop,
  };

  if (scheduler !== undefined) {
    unsubscribe = scheduler.subscribe((dtMs) => {
      const active = tween.step(dtMs);
      if (!active && unsubscribe !== null) {
        unsubscribe();
        unsubscribe = null;
      }
      return active;
    });
  }

  return tween;
}

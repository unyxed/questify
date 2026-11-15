import { domain } from "@questify/core";
import type { Scheduler } from "./scheduler";
import { MOTION_EASINGS } from "./tokens";

export interface RewardSequenceOptions {
  readonly plan: domain.RewardSequencePlan;
  readonly scheduler: Scheduler;
  readonly reduceMotion?: boolean | undefined;
  readonly density?: number | undefined;
  readonly onUpdate?: ((state: RewardSequenceState) => void) | undefined;
  readonly onLevelUp?: ((level: number) => void) | undefined;
  readonly onComplete?: (() => void) | undefined;
}

export interface RewardSequenceState {
  readonly currentXp: number;
  readonly displayedXp: number;
  readonly xpDelta: number;
  readonly fraction: number;
  readonly level: number;
  readonly isLevelUp: boolean;
  readonly fanfareActive: boolean;
  readonly particles: readonly domain.ConfettiParticle[];
  readonly isDone: boolean;
  readonly isSkipped: boolean;
}

const BASE_SEGMENT_DURATION_MS = 500;
const FANFARE_DURATION_MS = 600;

export class RewardSequence {
  readonly #plan: domain.RewardSequencePlan;
  readonly #scheduler: Scheduler;
  readonly #reduceMotion: boolean;
  readonly #density: number;
  readonly #onUpdate: ((state: RewardSequenceState) => void) | undefined;
  readonly #onLevelUp: ((level: number) => void) | undefined;
  readonly #onComplete: (() => void) | undefined;

  #state: RewardSequenceState;
  #unsubscribe: (() => void) | null = null;
  #currentSegmentIndex = 0;
  #segmentElapsedMs = 0;
  #fanfareElapsedMs = 0;
  #inFanfare = false;

  constructor(options: RewardSequenceOptions) {
    this.#plan = options.plan;
    this.#scheduler = options.scheduler;
    this.#reduceMotion = options.reduceMotion ?? false;
    this.#density = options.density ?? 1.0;
    this.#onUpdate = options.onUpdate;
    this.#onLevelUp = options.onLevelUp;
    this.#onComplete = options.onComplete;

    const initialSegment = this.#plan.segments[0];
    const initialFraction = initialSegment
      ? initialSegment.startFraction
      : domain.levelFractionAt(this.#plan.xpBefore);
    const initialLevel = initialSegment ? initialSegment.level : this.#plan.levelBefore;

    this.#state = {
      currentXp: this.#plan.xpBefore,
      displayedXp: this.#plan.xpBefore,
      xpDelta: 0,
      fraction: initialFraction,
      level: initialLevel,
      isLevelUp: false,
      fanfareActive: false,
      particles: [],
      isDone: false,
      isSkipped: false,
    };
  }

  get state(): RewardSequenceState {
    return this.#state;
  }

  start(): void {
    if (this.#state.isDone) return;

    if (this.#reduceMotion || this.#plan.segments.length === 0) {
      this.skip();
      return;
    }

    this.#onUpdate?.(this.#state);

    this.#unsubscribe = this.#scheduler.subscribe((dtMs) => {
      this.step(dtMs);
      return !this.#state.isDone;
    });
  }

  /**
   * Advances the sequence timeline by dtMs milliseconds.
   */
  step(dtMs: number): void {
    if (this.#state.isDone) return;
    this.#tick(dtMs);
  }

  skip(): void {
    if (this.#state.isDone) return;

    this.#cleanup();
    const finalFraction = domain.levelFractionAt(this.#plan.xpAfter);

    this.#state = {
      currentXp: this.#plan.xpAfter,
      displayedXp: this.#plan.xpAfter,
      xpDelta: this.#plan.xpAfter - this.#plan.xpBefore,
      fraction: finalFraction,
      level: this.#plan.levelAfter,
      isLevelUp: this.#plan.levelUp,
      fanfareActive: false,
      particles: [],
      isDone: true,
      isSkipped: true,
    };

    if (this.#plan.levelUp) {
      this.#onLevelUp?.(this.#plan.levelAfter);
    }
    this.#onUpdate?.(this.#state);
    this.#onComplete?.();
  }

  stop(): void {
    this.#cleanup();
  }

  #cleanup(): void {
    if (this.#unsubscribe) {
      this.#unsubscribe();
      this.#unsubscribe = null;
    }
  }

  #tick(dtMs: number): void {
    const segment = this.#plan.segments[this.#currentSegmentIndex];
    if (!segment) {
      this.#finish();
      return;
    }

    if (this.#inFanfare) {
      this.#fanfareElapsedMs += dtMs;
      const particles = domain.getConfettiParticles(
        this.#fanfareElapsedMs,
        24,
        42 + this.#currentSegmentIndex,
        this.#reduceMotion,
        this.#density,
      );

      if (this.#fanfareElapsedMs >= FANFARE_DURATION_MS) {
        this.#inFanfare = false;
        this.#fanfareElapsedMs = 0;
        this.#currentSegmentIndex++;
        this.#segmentElapsedMs = 0;

        const nextSegment = this.#plan.segments[this.#currentSegmentIndex];
        if (!nextSegment) {
          this.#finish();
          return;
        }

        this.#state = {
          ...this.#state,
          fanfareActive: false,
          particles: [],
          level: nextSegment.level,
          fraction: nextSegment.startFraction,
        };
      } else {
        this.#state = {
          ...this.#state,
          particles,
        };
      }
      this.#onUpdate?.(this.#state);
      return;
    }

    this.#segmentElapsedMs += dtMs;
    const p = Math.min(1, this.#segmentElapsedMs / BASE_SEGMENT_DURATION_MS);
    const eased = MOTION_EASINGS.easeOut(p);

    const currentXp = Math.round(segment.startXp + (segment.targetXp - segment.startXp) * eased);
    const fraction =
      segment.startFraction + (segment.targetFraction - segment.startFraction) * eased;
    const xpDelta = currentXp - this.#plan.xpBefore;

    if (p >= 1) {
      if (segment.isLevelUp) {
        const newLevel = segment.level + 1;
        this.#inFanfare = true;
        this.#fanfareElapsedMs = 0;
        this.#onLevelUp?.(newLevel);
        const particles = domain.getConfettiParticles(
          0,
          24,
          42 + this.#currentSegmentIndex,
          this.#reduceMotion,
          this.#density,
        );

        this.#state = {
          currentXp: segment.targetXp,
          displayedXp: segment.targetXp,
          xpDelta: segment.targetXp - this.#plan.xpBefore,
          fraction: 1.0,
          level: newLevel,
          isLevelUp: true,
          fanfareActive: true,
          particles,
          isDone: false,
          isSkipped: false,
        };
      } else {
        this.#currentSegmentIndex++;
        this.#segmentElapsedMs = 0;
        const nextSegment = this.#plan.segments[this.#currentSegmentIndex];
        if (!nextSegment) {
          this.#finish();
          return;
        }

        this.#state = {
          currentXp: segment.targetXp,
          displayedXp: segment.targetXp,
          xpDelta: segment.targetXp - this.#plan.xpBefore,
          fraction: nextSegment.startFraction,
          level: nextSegment.level,
          isLevelUp: false,
          fanfareActive: false,
          particles: [],
          isDone: false,
          isSkipped: false,
        };
      }
    } else {
      this.#state = {
        ...this.#state,
        currentXp,
        displayedXp: currentXp,
        xpDelta,
        fraction,
      };
    }

    this.#onUpdate?.(this.#state);
  }

  #finish(): void {
    this.#cleanup();
    const finalFraction = domain.levelFractionAt(this.#plan.xpAfter);

    this.#state = {
      currentXp: this.#plan.xpAfter,
      displayedXp: this.#plan.xpAfter,
      xpDelta: this.#plan.xpAfter - this.#plan.xpBefore,
      fraction: finalFraction,
      level: this.#plan.levelAfter,
      isLevelUp: this.#plan.levelUp,
      fanfareActive: false,
      particles: [],
      isDone: true,
      isSkipped: false,
    };

    this.#onUpdate?.(this.#state);
    this.#onComplete?.();
  }
}

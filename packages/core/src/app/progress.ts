import { ProgressUnavailableError } from "../domain/errors";
import type { HintTier } from "../domain/hints";
import { computeAward, hintPenalty, levelAt } from "../domain/progression";
import {
  lessonKey,
  lessonStatus,
  projectProgress,
  type ProgressSnapshot,
} from "../domain/progress-projection";
import type { Day } from "../domain/days";
import type { TestReport } from "../domain/test-report";
import type { KnownEvent } from "../formats/events";
import type { Clock } from "../ports/clock";
import type { Logger } from "../ports/logger";
import type { EventLog } from "./event-log";
import type { RunKind } from "./lesson-session";

export interface ProgressDeps {
  readonly log: EventLog;
  readonly clock: Clock;
  /** Names the learner's day for an instant (see `makeDayOf`); the desktop supplies the time zone. */
  readonly dayOf: (isoUtc: string) => Day;
  readonly logger: Logger;
}

/** Which lesson a run belongs to, plus what the award rule needs from its files. */
export interface LessonProgressRef {
  /** The course id (equal to its folder name, rule C001). */
  readonly courseId: string;
  /** The lesson `id` from lesson.toml. */
  readonly lessonId: string;
  readonly courseVersion: string;
  /** The lesson's base `xp` (already checked against the rubric band by L004). */
  readonly baseXp: number;
}

export interface AwardBreakdown {
  readonly base: number;
  /** What was recorded in `LessonCompleted.awardXp`. */
  readonly awarded: number;
  readonly failedSubmits: number;
  readonly hintsUsed: number;
  readonly revealed: boolean;
}

export interface HintRecordOutcome {
  readonly tier: HintTier;
  readonly nominalCost: number;
  readonly actualPenalty: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly xpAfter: number;
  readonly unlockedTiers: readonly number[];
}

/** What one run changed, for the results display. */
export interface RunOutcome {
  readonly kind: RunKind;
  /** Every test passed. */
  readonly passed: boolean;
  /** This run completed the lesson for the first time. */
  readonly completed: boolean;
  /** The run passed but the lesson had been completed before, so it earned nothing. */
  readonly alreadyCompleted: boolean;
  readonly award: AwardBreakdown | null;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly levelUp: boolean;
}

/**
 * Progress for the whole app: records what happens in lessons as events (ADR 0004) and keeps the
 * current projection (XP, level, streak, lesson status) up to date for the screens. Writes are
 * serialised, so two quick submits can never complete a lesson twice.
 */
export class Progress {
  readonly #deps: ProgressDeps;
  readonly #listeners = new Set<() => void>();
  #events: KnownEvent[] = [];
  #snapshot: ProgressSnapshot;
  #queue: Promise<unknown> = Promise.resolve();
  /** True once the whole log has been read; recording before that could double-award a lesson. */
  #loaded = false;

  constructor(deps: ProgressDeps) {
    this.#deps = deps;
    this.#snapshot = this.#project();
  }

  get snapshot(): ProgressSnapshot {
    return this.#snapshot;
  }

  get events(): readonly KnownEvent[] {
    return this.#events;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** Reads the whole log (app start). Events this version does not understand are skipped and logged. */
  load(): Promise<void> {
    return this.#enqueue(() => this.#read());
  }

  async #read(): Promise<void> {
    const { events } = await this.#deps.log.load();
    this.#events = [...events];
    this.#loaded = true;
    this.#reproject();
    const { future, invalidTime } = this.#snapshot.ignored;
    if (future + invalidTime > 0) {
      this.#deps.logger.warn("progress: skipped events with a bad or future time", {
        future,
        invalidTime,
      });
    }
  }

  /** Reads the log now if the start-up read failed. Throws ProgressUnavailableError if it still fails. */
  async #ensureLoaded(): Promise<void> {
    if (this.#loaded) return;
    try {
      await this.#read();
    } catch (error) {
      throw new ProgressUnavailableError(error instanceof Error ? error.message : "unknown error", {
        cause: error,
      });
    }
  }

  /** The learner's current day (rollover hour and time zone applied). */
  today(): Day {
    return this.#deps.dayOf(this.#deps.clock.now().toISOString());
  }

  /** Recomputes the projection for the current moment (the day may have changed since the last event). */
  refresh(): void {
    this.#reproject();
  }

  /** Records the first time a lesson is opened; later opens add nothing. */
  lessonOpened(ref: LessonProgressRef): Promise<void> {
    return this.#enqueue(async () => {
      await this.#ensureLoaded();
      if (lessonStatus(this.#snapshot, ref.courseId, ref.lessonId).status !== "new") return;
      await this.#record({
        type: "LessonOpened",
        payload: { courseId: ref.courseId, lessonId: ref.lessonId },
      });
    });
  }

  /**
   * Records a finished run. A `submit` that passes for the first time completes the lesson and
   * records the award; anything else only records the attempt. Rejects with
   * ProgressUnavailableError if the log has never been read, or with the store's error if it refuses
   * an event. A pass records two events: if the second is refused the attempt stays recorded but the
   * lesson is not completed, and passing again completes it normally (no XP is lost or doubled).
   */
  recordRun(ref: LessonProgressRef, kind: RunKind, report: TestReport): Promise<RunOutcome> {
    return this.#enqueue(async () => {
      await this.#ensureLoaded();
      this.#reproject();
      const before = this.#snapshot;
      const status = lessonStatus(before, ref.courseId, ref.lessonId);
      const passed = report.status === "passed";
      const failedCount = report.tests.filter(
        (t) => t.outcome === "failed" || t.outcome === "error",
      ).length;
      await this.#record({
        type: "TestRunFinished",
        payload: {
          courseId: ref.courseId,
          lessonId: ref.lessonId,
          kind,
          outcome: passed ? "passed" : report.status === "failed" ? "failed" : "error",
          failedCount,
        },
      });

      let award: AwardBreakdown | null = null;
      const alreadyCompleted = kind === "submit" && passed && status.status === "completed";
      if (kind === "submit" && passed && status.status !== "completed") {
        const awarded = computeAward({
          base: ref.baseXp,
          failedSubmits: status.failedSubmits,
          hintsUsed: status.hintsUsed,
          revealed: status.revealed,
        });
        await this.#record({
          type: "LessonCompleted",
          payload: {
            courseId: ref.courseId,
            lessonId: ref.lessonId,
            courseVersion: ref.courseVersion,
            awardXp: awarded,
          },
        });
        award = {
          base: ref.baseXp,
          awarded,
          failedSubmits: status.failedSubmits,
          hintsUsed: status.hintsUsed,
          revealed: status.revealed,
        };
      }
      const levelAfter = levelAt(this.#snapshot.xp);
      return {
        kind,
        passed,
        completed: award !== null,
        alreadyCompleted,
        award,
        levelBefore: before.level,
        levelAfter,
        levelUp: levelAfter > before.level,
      };
    });
  }

  /**
   * Records that a hint was requested and delivered for a lesson.
   * Emits HintRequested with the tier and nominal price, then HintDelivered with the source and optional text.
   */
  recordHint(
    ref: LessonProgressRef,
    tier: HintTier,
    costXp: number,
    source: "authored" | "ai" | "fallback" = "authored",
    text?: string,
    options?: {
      readonly leakRejected?: boolean | undefined;
      readonly provider?: string | undefined;
      readonly question?: string | undefined;
    },
  ): Promise<HintRecordOutcome> {
    return this.#enqueue(async () => {
      await this.#ensureLoaded();
      this.#reproject();
      const before = this.#snapshot;
      const key = lessonKey(ref.courseId, ref.lessonId);
      const lessonBefore = before.lessons.get(key);
      if (options?.question === undefined && lessonBefore?.unlockedTiers.includes(tier)) {
        return {
          tier,
          nominalCost: 0,
          actualPenalty: 0,
          levelBefore: before.level,
          levelAfter: before.level,
          xpAfter: before.xp,
          unlockedTiers: lessonBefore.unlockedTiers,
        };
      }

      const day = this.today();
      const spentToday = before.hintPenalties.get(day) ?? 0;
      const penalty = hintPenalty({ cost: costXp, xp: before.xp, spentToday });

      await this.#record({
        type: "HintRequested",
        payload: {
          courseId: ref.courseId,
          lessonId: ref.lessonId,
          tier,
          costXp,
          ...(options?.question !== undefined ? { question: options.question } : {}),
        },
      });

      await this.#record({
        type: "HintDelivered",
        payload: {
          courseId: ref.courseId,
          lessonId: ref.lessonId,
          tier,
          source,
          ...(text !== undefined ? { text } : {}),
          ...(options?.question !== undefined ? { question: options.question } : {}),
          ...(options?.leakRejected !== undefined ? { leak_rejected: options.leakRejected } : {}),
          ...(options?.provider !== undefined ? { provider: options.provider } : {}),
        },
      });

      const after = this.#snapshot;
      const lesson = lessonStatus(after, ref.courseId, ref.lessonId);
      return {
        tier,
        nominalCost: costXp,
        actualPenalty: penalty,
        levelBefore: before.level,
        levelAfter: after.level,
        xpAfter: after.xp,
        unlockedTiers: lesson.unlockedTiers,
      };
    });
  }

  /**
   * Records that the reference solution was revealed for a lesson.
   * If the lesson is already completed, it changes nothing.
   */
  recordSolutionRevealed(ref: LessonProgressRef): Promise<void> {
    return this.#enqueue(async () => {
      await this.#ensureLoaded();
      this.#reproject();
      const status = lessonStatus(this.#snapshot, ref.courseId, ref.lessonId);
      if (status.revealed || status.status === "completed") return;
      await this.#record({
        type: "SolutionRevealed",
        payload: {
          courseId: ref.courseId,
          lessonId: ref.lessonId,
        },
      });
    });
  }

  async #record(event: Parameters<EventLog["record"]>[0]): Promise<void> {
    const stored = await this.#deps.log.record(event);
    this.#events.push(stored);
    this.#reproject();
  }

  #project(): ProgressSnapshot {
    return projectProgress(this.#events, {
      dayOf: this.#deps.dayOf,
      now: this.#deps.clock.now().toISOString(),
    });
  }

  #reproject(): void {
    this.#snapshot = this.#project();
    for (const listener of [...this.#listeners]) listener();
  }

  #enqueue<T>(work: () => Promise<T>): Promise<T> {
    const run = this.#queue.then(work);
    this.#queue = run.catch(() => undefined);
    return run;
  }
}

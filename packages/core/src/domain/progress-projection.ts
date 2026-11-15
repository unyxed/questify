import type { Day } from "./days";
import type { ProgressEvent } from "./progress-events";
import { hintPenalty, levelAt, levelThreshold } from "./progression";
import { replay } from "./replay";
import { summarizeStreak, type StreakSummary } from "./streak";

export interface LessonStatus {
  /** `new` (never touched), `in_progress` (opened, run, hinted or revealed), `completed`. */
  readonly status: "new" | "in_progress" | "completed";
  /** Submits so far (passing or not). */
  readonly attempts: number;
  /** Failed submits before the first pass (it stops counting once the lesson is completed). */
  readonly failedSubmits: number;
  /** XP the first completion awarded (0 until completed); hint penalties are not subtracted here. */
  readonly xpAwarded: number;
  /** Hints requested before the lesson was completed (later hints still cost XP but are not counted here). */
  readonly hintsUsed: number;
  /** The solution was revealed before the lesson was completed. */
  readonly revealed: boolean;
  /** Tiers that have been unlocked for this lesson (sorted ascending). */
  readonly unlockedTiers: readonly number[];
  /** Delivered hints for this lesson, preserving delivered text and source. */
  readonly deliveredHints: readonly DeliveredHint[];
}

export interface DeliveredHint {
  readonly tier: number;
  readonly text?: string | undefined;
  readonly question?: string | undefined;
  readonly source?: "authored" | "ai" | "fallback" | undefined;
}

export interface ProjectionContext {
  /** Names the learner's day for an instant (see `makeDayOf`). */
  readonly dayOf: (isoUtc: string) => Day;
  /** The current instant as ISO UTC (ends in `Z`), from the injected Clock. Events after it are ignored. */
  readonly now: string;
}

export interface ProgressSnapshot {
  /** Total XP: first-time awards minus hint penalties. */
  readonly xp: number;
  readonly level: number;
  /** XP at which the current level started (a hint can never take XP below this). */
  readonly levelFloorXp: number;
  /** XP needed for the next level. */
  readonly nextLevelXp: number;
  readonly streak: StreakSummary;
  /** Per lesson, keyed by `lessonKey`; read it with `lessonStatus`. */
  readonly lessons: ReadonlyMap<string, LessonStatus>;
  /** First completions per learner day; its keys are the active days (streak and heatmap read it). */
  readonly activity: ReadonlyMap<Day, number>;
  /** Hint penalties charged per learner day. */
  readonly hintPenalties: ReadonlyMap<Day, number>;
  /** Events skipped, so the caller can log them. */
  readonly ignored: { readonly future: number; readonly invalidTime: number };
}

const NEW_LESSON: LessonStatus = {
  status: "new",
  attempts: 0,
  failedSubmits: 0,
  xpAwarded: 0,
  hintsUsed: 0,
  revealed: false,
  unlockedTiers: [],
  deliveredHints: [],
};

/** Unambiguous map key for a lesson (ids are not guaranteed to avoid any separator). */
export function lessonKey(courseId: string, lessonId: string): string {
  return `${String(courseId.length)}:${courseId}${lessonId}`;
}

/** Status of one lesson; `new` when the log has never mentioned it. */
export function lessonStatus(
  snapshot: ProgressSnapshot,
  courseId: string,
  lessonId: string,
): LessonStatus {
  return snapshot.lessons.get(lessonKey(courseId, lessonId)) ?? NEW_LESSON;
}

/** The working state of one pass over the log. Mutated in place: a local accumulator, never shared. */
interface Accumulator {
  xp: number;
  readonly lessons: Map<string, LessonStatus>;
  readonly activity: Map<Day, number>;
  readonly penaltyByDay: Map<Day, number>;
  future: number;
  invalidTime: number;
}

function touch(acc: Accumulator, key: string, change: Partial<LessonStatus>): void {
  const before = acc.lessons.get(key) ?? NEW_LESSON;
  const status = before.status === "completed" ? "completed" : "in_progress";
  acc.lessons.set(key, { ...before, status, ...change });
}

/**
 * Every progress view in one pass over the event log, oldest first (ADR 0004): XP and level with
 * hint penalties, the streak, and the status of each lesson. Pure: the same events, day function
 * and `now` always give the same snapshot.
 */
export function projectProgress(
  events: Iterable<ProgressEvent>,
  context: ProjectionContext,
): ProgressSnapshot {
  const nowMs = Date.parse(context.now);
  if (Number.isNaN(nowMs)) throw new RangeError(`now is not a time: ${context.now}`);
  const initial: Accumulator = {
    xp: 0,
    lessons: new Map(),
    activity: new Map(),
    penaltyByDay: new Map(),
    future: 0,
    invalidTime: 0,
  };

  const acc = replay(events, initial, (state, event) => {
    const at = Date.parse(event.at);
    if (Number.isNaN(at)) {
      state.invalidTime++;
      return state;
    }
    if (at > nowMs) {
      state.future++;
      return state;
    }
    const key = lessonKey(event.payload.courseId, event.payload.lessonId);
    const before = state.lessons.get(key) ?? NEW_LESSON;
    switch (event.type) {
      case "LessonOpened":
        touch(state, key, {});
        break;
      case "TestRunFinished":
        if (event.payload.kind === "submit") {
          touch(state, key, {
            attempts: before.attempts + 1,
            failedSubmits:
              before.failedSubmits +
              (event.payload.outcome === "passed" || before.status === "completed" ? 0 : 1),
          });
        } else {
          touch(state, key, {});
        }
        break;
      case "LessonCompleted":
        // Only the first completion earns XP; the recorded award is exact (re-rating never rewrites history).
        if (before.status !== "completed") {
          state.xp += event.payload.awardXp;
          const day = context.dayOf(event.at);
          state.activity.set(day, (state.activity.get(day) ?? 0) + 1);
        }
        state.lessons.set(key, {
          ...before,
          status: "completed",
          xpAwarded: before.status === "completed" ? before.xpAwarded : event.payload.awardXp,
        });
        break;
      case "HintRequested": {
        const day = context.dayOf(event.at);
        const spentToday = state.penaltyByDay.get(day) ?? 0;
        const penalty = hintPenalty({ cost: event.payload.costXp, xp: state.xp, spentToday });
        state.xp -= penalty;
        state.penaltyByDay.set(day, spentToday + penalty);
        const isQuestion = event.payload.question !== undefined;
        const tier = event.payload.tier;
        const unlockedTiers =
          !isQuestion && tier !== undefined && !before.unlockedTiers.includes(tier)
            ? [...before.unlockedTiers, tier].sort((a, b) => a - b)
            : before.unlockedTiers;
        // The XP cost above applies at any time; the counter feeds struggle, so it stops at completion.
        const hintsUsed =
          !isQuestion && before.status !== "completed" ? before.hintsUsed + 1 : before.hintsUsed;
        touch(state, key, {
          hintsUsed,
          unlockedTiers,
        });
        break;
      }
      case "HintDelivered": {
        const tier = event.payload.tier;
        const text = event.payload.text;
        const question = event.payload.question;
        const source = event.payload.source;
        if (tier !== undefined) {
          const unlockedTiers =
            question === undefined && !before.unlockedTiers.includes(tier)
              ? [...before.unlockedTiers, tier].sort((a, b) => a - b)
              : before.unlockedTiers;
          const isStandardHintDuplicate =
            question === undefined &&
            before.deliveredHints.some((d) => d.tier === tier && !d.question);
          const deliveredHints = isStandardHintDuplicate
            ? before.deliveredHints
            : [...before.deliveredHints, { tier, text, question, source }];
          touch(state, key, { unlockedTiers, deliveredHints });
        }
        break;
      }
      case "SolutionRevealed":
        touch(state, key, { revealed: before.status === "completed" ? before.revealed : true });
        break;
    }
    return state;
  });

  const level = levelAt(acc.xp);
  return {
    xp: acc.xp,
    level,
    levelFloorXp: levelThreshold(level),
    nextLevelXp: levelThreshold(level + 1),
    streak: summarizeStreak(acc.activity.keys(), context.dayOf(context.now)),
    lessons: acc.lessons,
    activity: acc.activity,
    hintPenalties: acc.penaltyByDay,
    ignored: { future: acc.future, invalidTime: acc.invalidTime },
  };
}

import {
  lessonStatus,
  type LessonStatus,
  type ProgressSnapshot,
} from "../domain/progress-projection";
import type { LoadedCourse } from "./course-library";

/**
 * Numbers for the Stats screen (docs/spec/ui-screens.md), computed from the progress projection and
 * the loaded courses. Pure and deterministic: the same log and library always give the same page.
 */

export interface StatsTotals {
  /** Lessons completed in the whole history (including courses no longer in the library). */
  readonly lessonsCompleted: number;
  /** Lessons opened or attempted but not completed. */
  readonly lessonsInProgress: number;
  /** Lessons in the library right now (from loaded courses; a lesson that failed to load is not counted). */
  readonly lessonsInLibrary: number;
  readonly xp: number;
  readonly level: number;
  readonly activeDays: number;
  /** Submits (passing or not). */
  readonly attempts: number;
  /** Failed submits before the first pass, summed over lessons. */
  readonly failedSubmits: number;
  readonly hintsUsed: number;
  readonly solutionsRevealed: number;
}

export interface CourseProgress {
  /** Course folder (equal to the course id). */
  readonly folder: string;
  readonly title: string;
  readonly total: number;
  readonly completed: number;
  readonly inProgress: number;
  /** completed / total, 0 for an empty course. */
  readonly fraction: number;
  /** XP the completions awarded, before hint penalties. */
  readonly xpEarned: number;
}

export interface WeakLesson {
  readonly courseFolder: string;
  readonly courseTitle: string;
  readonly lessonFolder: string;
  readonly title: string;
  readonly status: LessonStatus["status"];
  readonly failedSubmits: number;
  readonly hintsUsed: number;
  readonly revealed: boolean;
  readonly struggle: number;
}

export interface Stats {
  readonly totals: StatsTotals;
  readonly streak: {
    readonly current: number;
    readonly longest: number;
    /** Rest-day freezes still available in the last 30 days. */
    readonly freezesLeft: number;
  };
  readonly courses: readonly CourseProgress[];
  /** The lessons that cost the most effort, hardest first (only lessons with a struggle above 0). */
  readonly weakest: readonly WeakLesson[];
}

export const WEAKEST_LIMIT = 5;
/** A revealed solution counts as this many struggle points. */
export const REVEAL_STRUGGLE = 2;

/** How hard a lesson was for the learner: failed submits before the first pass, plus hints, plus 2 for a revealed solution. */
export function struggleOf(status: LessonStatus): number {
  return status.failedSubmits + status.hintsUsed + (status.revealed ? REVEAL_STRUGGLE : 0);
}

export function computeStats(
  courses: readonly LoadedCourse[],
  snapshot: ProgressSnapshot,
  weakestLimit: number = WEAKEST_LIMIT,
): Stats {
  let lessonsCompleted = 0;
  let lessonsInProgress = 0;
  let attempts = 0;
  let failedSubmits = 0;
  let hintsUsed = 0;
  let solutionsRevealed = 0;
  for (const s of snapshot.lessons.values()) {
    if (s.status === "completed") lessonsCompleted++;
    else if (s.status === "in_progress") lessonsInProgress++;
    attempts += s.attempts;
    failedSubmits += s.failedSubmits;
    hintsUsed += s.hintsUsed;
    if (s.revealed) solutionsRevealed++;
  }

  let lessonsInLibrary = 0;
  const courseRows: CourseProgress[] = [];
  const weak: WeakLesson[] = [];
  for (const loaded of courses) {
    let total = 0;
    let completed = 0;
    let inProgress = 0;
    let xpEarned = 0;
    for (const entry of loaded.lessons) {
      const meta = entry.lesson;
      if (meta === null) continue;
      total++;
      const status = lessonStatus(snapshot, loaded.folder, meta.id);
      if (status.status === "completed") {
        completed++;
        xpEarned += status.xpAwarded;
      } else if (status.status === "in_progress") {
        inProgress++;
      }
      const struggle = struggleOf(status);
      if (struggle > 0) {
        weak.push({
          courseFolder: loaded.folder,
          courseTitle: loaded.course.title,
          lessonFolder: entry.folder,
          title: meta.title,
          status: status.status,
          failedSubmits: status.failedSubmits,
          hintsUsed: status.hintsUsed,
          revealed: status.revealed,
          struggle,
        });
      }
    }
    lessonsInLibrary += total;
    courseRows.push({
      folder: loaded.folder,
      title: loaded.course.title,
      total,
      completed,
      inProgress,
      fraction: total === 0 ? 0 : completed / total,
      xpEarned,
    });
  }

  weak.sort(
    (a, b) =>
      b.struggle - a.struggle ||
      b.failedSubmits - a.failedSubmits ||
      b.hintsUsed - a.hintsUsed ||
      a.courseFolder.localeCompare(b.courseFolder) ||
      a.lessonFolder.localeCompare(b.lessonFolder),
  );

  return {
    totals: {
      lessonsCompleted,
      lessonsInProgress,
      lessonsInLibrary,
      xp: snapshot.xp,
      level: snapshot.level,
      activeDays: snapshot.activity.size,
      attempts,
      failedSubmits,
      hintsUsed,
      solutionsRevealed,
    },
    streak: {
      current: snapshot.streak.current,
      longest: snapshot.streak.longest,
      freezesLeft: snapshot.streak.freezesLeft,
    },
    courses: courseRows,
    weakest: weak.slice(0, Math.max(0, weakestLimit)),
  };
}

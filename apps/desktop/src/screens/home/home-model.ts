import { domain, type app } from "@questify/core";

export interface HomeNumbers {
  readonly xp: number;
  readonly level: number;
  /** 0 to 1: how far through the current level. */
  readonly levelFraction: number;
  readonly xpToNextLevel: number;
  readonly streak: number;
  readonly longestStreak: number;
  /** Rest-day freezes still available (of the 2 per rolling 30 days). */
  readonly restDaysLeft: number;
}

/** The numbers Home and the dock show, from one progress snapshot. */
export function homeNumbers(snapshot: domain.ProgressSnapshot): HomeNumbers {
  const span = snapshot.nextLevelXp - snapshot.levelFloorXp;
  return {
    xp: snapshot.xp,
    level: snapshot.level,
    levelFraction: span > 0 ? (snapshot.xp - snapshot.levelFloorXp) / span : 0,
    xpToNextLevel: Math.max(0, snapshot.nextLevelXp - snapshot.xp),
    streak: snapshot.streak.current,
    longestStreak: snapshot.streak.longest,
    restDaysLeft: snapshot.streak.freezesLeft,
  };
}

export interface NextQuest {
  /** Course folder (equal to the course id). */
  readonly course: string;
  readonly courseTitle: string;
  /** Lesson folder name, as the Quest screen opens it. */
  readonly lesson: string;
  readonly title: string;
  readonly status: "new" | "in_progress";
}

/**
 * The quest to continue: the first lesson already in progress, else the first one not yet
 * completed, walking courses and lesson folders in order. Null when everything is done (or there
 * is nothing to do). Lessons that failed to load are skipped.
 */
export function nextQuest(
  courses: readonly app.LoadedCourse[],
  snapshot: domain.ProgressSnapshot,
): NextQuest | null {
  let firstOpen: NextQuest | null = null;
  for (const loaded of courses) {
    for (const entry of loaded.lessons) {
      const meta = entry.lesson;
      if (meta === null) continue;
      const status = domain.lessonStatus(snapshot, loaded.folder, meta.id).status;
      if (status === "completed") continue;
      const quest: NextQuest = {
        course: loaded.folder,
        courseTitle: loaded.course.title,
        lesson: entry.folder,
        title: meta.title,
        status,
      };
      if (status === "in_progress") return quest;
      firstOpen ??= quest;
    }
  }
  return firstOpen;
}

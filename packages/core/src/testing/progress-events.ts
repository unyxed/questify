import type { ProgressEvent } from "../domain/progress-events";

/** Short builders so a test log reads like a story. Times are ISO UTC strings. */
const L = (lesson: string, course = "c") => ({ courseId: course, lessonId: lesson });

export const opened = (at: string, lesson: string, course?: string): ProgressEvent => ({
  type: "LessonOpened",
  at,
  payload: L(lesson, course),
});

export const submitted = (
  at: string,
  lesson: string,
  outcome: "passed" | "failed" | "error",
  course?: string,
): ProgressEvent => ({
  type: "TestRunFinished",
  at,
  payload: { ...L(lesson, course), kind: "submit", outcome },
});

export const ran = (at: string, lesson: string, course?: string): ProgressEvent => ({
  type: "TestRunFinished",
  at,
  payload: { ...L(lesson, course), kind: "run", outcome: "failed" },
});

export const completed = (
  at: string,
  lesson: string,
  awardXp: number,
  course?: string,
): ProgressEvent => ({ type: "LessonCompleted", at, payload: { ...L(lesson, course), awardXp } });

export const hint = (
  at: string,
  lesson: string,
  costXp: number,
  course?: string,
  tier: number = 1,
): ProgressEvent => ({
  type: "HintRequested",
  at,
  payload: { ...L(lesson, course), costXp, tier },
});

export const revealed = (at: string, lesson: string, course?: string): ProgressEvent => ({
  type: "SolutionRevealed",
  at,
  payload: L(lesson, course),
});

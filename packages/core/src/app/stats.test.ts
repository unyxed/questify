import { describe, expect, it } from "vitest";
import { makeDayOf } from "../domain/days";
import { projectProgress } from "../domain/progress-projection";
import {
  createInMemoryCourseRepo,
  progressEvents,
  sampleCourseFiles,
  type Files,
} from "../testing/index";
import { CourseLibrary } from "./course-library";
import { WEAKEST_LIMIT, computeStats, struggleOf } from "./stats";

const { completed, hint, opened, revealed, submitted } = progressEvents;

/** The sample course (id and folder "demo", lessons "grow" and "shrink") copied as course "other". */
function files(): Files {
  const out: Files = { ...sampleCourseFiles() };
  for (const [key, text] of Object.entries(sampleCourseFiles())) {
    const moved = key.replace(/^demo\//, "other/");
    out[moved] = key.endsWith("/course.toml")
      ? text.replace('id = "demo"', 'id = "other"').replace('title = "Demo"', 'title = "Other"')
      : text;
  }
  return out;
}

async function loadAll() {
  const library = new CourseLibrary({ repo: createInMemoryCourseRepo(files()) });
  return Promise.all([library.loadCourse("demo"), library.loadCourse("other")]);
}

const dayOf = makeDayOf(() => 0);
const NOW = "2026-11-11T12:00:00.000Z";
const project = (events: Parameters<typeof projectProgress>[0]) =>
  projectProgress(events, { dayOf, now: NOW });

/**
 * A history worked out by hand (comments give the arithmetic):
 *  demo/grow    2 failed submits, 1 hint, then a pass, award 30    -> completed, struggle 2 + 1 = 3
 *  demo/shrink  opened, 1 failed submit, not finished              -> in progress, struggle 1
 *  other/grow   1 pass, award 24                                   -> completed, struggle 0
 *  other/shrink solution revealed, completed for 0 XP              -> completed, struggle 2 (reveal)
 */
const history = [
  opened("2026-11-10T09:00:00.000Z", "grow", "demo"),
  submitted("2026-11-10T09:05:00.000Z", "grow", "failed", "demo"),
  submitted("2026-11-10T09:10:00.000Z", "grow", "failed", "demo"),
  hint("2026-11-10T09:12:00.000Z", "grow", 10, "demo"), // xp is 0 here, so the penalty is 0
  submitted("2026-11-10T09:20:00.000Z", "grow", "passed", "demo"),
  completed("2026-11-10T09:20:00.001Z", "grow", 30, "demo"),
  opened("2026-11-10T10:00:00.000Z", "shrink", "demo"),
  submitted("2026-11-10T10:05:00.000Z", "shrink", "failed", "demo"),
  submitted("2026-11-11T09:00:00.000Z", "grow", "passed", "other"),
  completed("2026-11-11T09:00:00.001Z", "grow", 24, "other"),
  revealed("2026-11-11T10:00:00.000Z", "shrink", "other"),
  completed("2026-11-11T10:01:00.000Z", "shrink", 0, "other"),
];

describe("computeStats: a hand-computed fixture", () => {
  it("totals", async () => {
    const stats = computeStats(await loadAll(), project(history));
    expect(stats.totals).toEqual({
      lessonsCompleted: 3, // demo/grow, other/grow, other/shrink
      lessonsInProgress: 1, // demo/shrink
      lessonsInLibrary: 4,
      xp: 54, // 30 + 24 + 0 (the hint cost nothing: no XP above the level floor yet)
      level: 1, // level 2 needs 100
      activeDays: 2, // Nov 10 and Nov 11
      attempts: 5, // grow 3, shrink 1, other/grow 1, other/shrink 0
      failedSubmits: 3, // 2 + 1
      hintsUsed: 1,
      solutionsRevealed: 1,
    });
  });

  it("streak", async () => {
    const stats = computeStats(await loadAll(), project(history));
    expect(stats.streak).toEqual({ current: 2, longest: 2, freezesLeft: 2 });
  });

  it("per-course progress", async () => {
    const stats = computeStats(await loadAll(), project(history));
    expect(stats.courses).toEqual([
      {
        folder: "demo",
        title: "Demo",
        total: 2,
        completed: 1,
        inProgress: 1,
        fraction: 0.5,
        xpEarned: 30,
      },
      {
        folder: "other",
        title: "Other",
        total: 2,
        completed: 2,
        inProgress: 0,
        fraction: 1,
        xpEarned: 24,
      },
    ]);
  });

  it("weakest lessons, hardest first, never including a lesson with no struggle", async () => {
    const stats = computeStats(await loadAll(), project(history));
    expect(stats.weakest.map((w) => [w.courseFolder, w.lessonFolder, w.struggle])).toEqual([
      ["demo", "01-grow", 3],
      ["other", "02-shrink", 2],
      ["demo", "02-shrink", 1],
    ]);
    expect(stats.weakest[0]).toMatchObject({
      title: "Lesson grow",
      courseTitle: "Demo",
      failedSubmits: 2,
      hintsUsed: 1,
      status: "completed",
    });
  });
});

describe("computeStats: edges", () => {
  it("an empty history gives zeros and every course at 0%", async () => {
    const stats = computeStats(await loadAll(), project([]));
    expect(stats.totals).toMatchObject({
      lessonsCompleted: 0,
      lessonsInProgress: 0,
      lessonsInLibrary: 4,
      xp: 0,
      level: 1,
      activeDays: 0,
    });
    expect(stats.courses.map((c) => c.fraction)).toEqual([0, 0]);
    expect(stats.weakest).toEqual([]);
  });

  it("no courses at all is a valid, empty page", () => {
    const stats = computeStats([], project(history));
    expect(stats.totals.lessonsInLibrary).toBe(0);
    expect(stats.courses).toEqual([]);
    expect(stats.weakest).toEqual([]);
    expect(stats.totals.lessonsCompleted).toBe(3); // history outlives the library
  });

  it("keeps only the requested number of weakest lessons", async () => {
    const stats = computeStats(await loadAll(), project(history), 1);
    expect(stats.weakest).toHaveLength(1);
    expect(computeStats(await loadAll(), project(history), 0).weakest).toEqual([]);
    expect(WEAKEST_LIMIT).toBe(5);
  });

  it("breaks ties by failed submits, then hints, then course and lesson order", async () => {
    const tied = [
      submitted("2026-11-10T09:00:00.000Z", "grow", "failed", "other"), // struggle 1 (fail)
      hint("2026-11-10T09:01:00.000Z", "shrink", 5, "other"), // struggle 1 (hint)
      submitted("2026-11-10T09:02:00.000Z", "grow", "failed", "demo"), // struggle 1 (fail)
    ];
    const stats = computeStats(await loadAll(), project(tied));
    expect(stats.weakest.map((w) => `${w.courseFolder}/${w.lessonFolder}`)).toEqual([
      "demo/01-grow", // failed submits first, then course order
      "other/01-grow",
      "other/02-shrink", // the hint-only lesson last
    ]);
  });

  it("struggleOf is failed submits plus hints plus 2 for a reveal", () => {
    expect(
      struggleOf({
        status: "completed",
        attempts: 9,
        failedSubmits: 3,
        xpAwarded: 10,
        hintsUsed: 2,
        revealed: true,
        unlockedTiers: [],
        deliveredHints: [],
      }),
    ).toBe(7);
  });
});

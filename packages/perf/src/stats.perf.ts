import { app, domain } from "@questify/core";
import { describe, expect, it } from "vitest";
import { medianMs, report } from "./budget";

const COURSES = 7;
const LESSONS = 400;

/** Minimal loaded courses: the stats only read folder, titles and lesson ids. */
function library(): app.LoadedCourse[] {
  return Array.from({ length: COURSES }, (_, c) => {
    const folder = `course-${String(c)}`;
    return {
      folder,
      course: { id: folder, title: `Course ${String(c)}` },
      skills: null,
      problems: [],
      lessons: Array.from({ length: LESSONS }, (_, l) => ({
        folder: `${String(l).padStart(3, "0")}-l${String(l)}`,
        lesson: { id: `l${String(l)}`, title: `Lesson ${String(l)}` },
        problems: [],
      })),
    } as unknown as app.LoadedCourse;
  });
}

/** Most lessons attempted, a third completed, some with hints: a heavy, realistic history. */
function history(): domain.ProgressEvent[] {
  const events: domain.ProgressEvent[] = [];
  for (let c = 0; c < COURSES; c++) {
    for (let l = 0; l < LESSONS; l++) {
      const lesson = { courseId: `course-${String(c)}`, lessonId: `l${String(l)}` };
      const at = new Date(Date.UTC(2025, 0, 1 + ((c * LESSONS + l) % 400), 10)).toISOString();
      events.push({
        type: "TestRunFinished",
        at,
        payload: { ...lesson, kind: "submit", outcome: "failed" },
      });
      if (l % 4 === 0)
        events.push({ type: "HintRequested", at, payload: { ...lesson, costXp: 10 } });
      if (l % 3 === 0) {
        events.push({
          type: "TestRunFinished",
          at,
          payload: { ...lesson, kind: "submit", outcome: "passed" },
        });
        events.push({ type: "LessonCompleted", at, payload: { ...lesson, awardXp: 30 } });
      }
    }
  }
  return events;
}

/**
 * The Stats screen recomputes on every progress change. A big library (2800 lessons) with a long
 * history must stay far below a frame.
 */
describe("stats", () => {
  it("computes totals, per-course progress and the weakest lessons for 2800 lessons", async () => {
    const courses = library();
    const snapshot = domain.projectProgress(history(), {
      dayOf: domain.makeDayOf(() => 0),
      now: "2027-01-01T00:00:00.000Z",
    });
    let weakest = 0;
    const ms = await medianMs(() => {
      weakest = app.computeStats(courses, snapshot).weakest.length;
    }, 15);
    expect(weakest).toBe(5);
    expect(ms).toBeLessThan(report("stats for 2800 lessons", ms, 8));
  });
});

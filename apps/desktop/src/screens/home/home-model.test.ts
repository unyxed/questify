import { app, domain, testing } from "@questify/core";
import { describe, expect, it } from "vitest";
import { homeNumbers, nextQuest } from "./home-model";

async function course() {
  const library = new app.CourseLibrary({
    repo: testing.createInMemoryCourseRepo(testing.sampleCourseFiles()),
  });
  return library.loadCourse(testing.SAMPLE_COURSE);
}

const dayOf = domain.makeDayOf(() => 0);
const snapshotOf = (events: domain.ProgressEvent[]) =>
  domain.projectProgress(events, { dayOf, now: "2026-11-13T12:00:00.000Z" });
const { opened, completed } = testing.progressEvents;

describe("homeNumbers", () => {
  it("is level 1 with an empty ring at the start", () => {
    expect(homeNumbers(snapshotOf([]))).toEqual({
      xp: 0,
      level: 1,
      levelFraction: 0,
      xpToNextLevel: 100,
      streak: 0,
      longestStreak: 0,
      restDaysLeft: 2,
    });
  });

  it("fills the ring by how far through the current level you are", () => {
    // level 2 runs from 100 to 300 xp: 200 xp is halfway
    const n = homeNumbers(snapshotOf([completed("2026-11-13T09:00:00.000Z", "a", 200, "demo")]));
    expect(n).toMatchObject({ xp: 200, level: 2, levelFraction: 0.5, xpToNextLevel: 100 });
    expect(n.streak).toBe(1);
  });
});

describe("nextQuest", () => {
  it("starts at the first lesson when nothing has been done", async () => {
    const quest = nextQuest([await course()], snapshotOf([]));
    expect(quest).toEqual({
      course: "demo",
      courseTitle: "Demo",
      lesson: "01-grow",
      title: "Lesson grow",
      status: "new",
    });
  });

  it("skips completed lessons", async () => {
    const quest = nextQuest(
      [await course()],
      snapshotOf([completed("2026-11-13T09:00:00.000Z", "grow", 24, "demo")]),
    );
    expect(quest).toMatchObject({ lesson: "02-shrink", status: "new" });
  });

  it("prefers a lesson that is already in progress, even a later one", async () => {
    const quest = nextQuest(
      [await course()],
      snapshotOf([opened("2026-11-13T09:00:00.000Z", "shrink", "demo")]),
    );
    expect(quest).toMatchObject({ lesson: "02-shrink", status: "in_progress" });
  });

  it("is null when every lesson is complete, or there are no courses", async () => {
    const all = snapshotOf([
      completed("2026-11-13T09:00:00.000Z", "grow", 24, "demo"),
      completed("2026-11-13T09:05:00.000Z", "shrink", 24, "demo"),
    ]);
    expect(nextQuest([await course()], all)).toBeNull();
    expect(nextQuest([], snapshotOf([]))).toBeNull();
  });
});

import { app, testing } from "@questify/core";
import { describe, expect, it } from "vitest";
import {
  buildRows,
  initialState,
  reduce,
  type Details,
  type LibraryState,
  type Row,
} from "./library-model";

async function sample() {
  const files = testing.sampleCourseFiles();
  const library = new app.CourseLibrary({ repo: testing.createInMemoryCourseRepo(files) });
  const listings = await library.listCourses();
  const loaded = await library.loadCourse("demo");
  return { listings, loaded };
}

const keys = (rows: readonly Row[]) => rows.map((r) => r.key);

describe("buildRows", () => {
  it("shows one collapsed row per course", async () => {
    const { listings } = await sample();
    const rows = buildRows(listings, new Map(), initialState());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "course",
      key: "course:demo",
      title: "Demo",
      expanded: false,
      status: "ready",
      lessonCount: 2,
    });
  });

  it("lists lessons under an expanded course, with kind, difficulty, minutes, xp and target", async () => {
    const { listings, loaded } = await sample();
    const details: Details = new Map([["demo", { state: "loaded", course: loaded }]]);
    const state: LibraryState = { ...initialState(), expanded: new Set(["demo"]) };
    const rows = buildRows(listings, details, state);
    expect(keys(rows)).toEqual(["course:demo", "lesson:demo/01-grow", "lesson:demo/02-shrink"]);
    expect(rows[1]).toMatchObject({
      kind: "lesson",
      title: "Lesson grow",
      status: "ready",
      meta: ["code", "difficulty 2", "10 min", "20 XP", "host"],
    });
  });

  it("shows a loading row while the lessons are being read, and an error row if that failed", async () => {
    const { listings } = await sample();
    const state: LibraryState = { ...initialState(), expanded: new Set(["demo"]) };
    const loading = buildRows(listings, new Map([["demo", { state: "loading" }]]), state);
    expect(loading[1]).toMatchObject({ kind: "message", text: "Reading lessons..." });
    const failed = buildRows(
      listings,
      new Map([["demo", { state: "failed", message: "disk on fire" }]]),
      state,
    );
    expect(failed[1]).toMatchObject({ kind: "message" });
    expect((failed[1] as { text: string }).text).toContain("disk on fire");
  });

  it("marks a broken lesson and a broken course with their problems", async () => {
    const files = testing.sampleCourseFiles();
    files["demo/lessons/02-shrink/lesson.toml"] = (
      files["demo/lessons/02-shrink/lesson.toml"] ?? ""
    ).replace("difficulty = 2", "difficulty = 9");
    files["broken/course.toml"] = "format_version = 1\nid = 'Bad Id'";
    const library = new app.CourseLibrary({ repo: testing.createInMemoryCourseRepo(files) });
    const listings = await library.listCourses();
    const loaded = await library.loadCourse("demo");
    const state: LibraryState = { ...initialState(), expanded: new Set(["demo"]) };
    const rows = buildRows(
      listings,
      new Map([["demo", { state: "loaded", course: loaded }]]),
      state,
    );
    const course = rows.find((r) => r.key === "course:demo");
    expect(course).toMatchObject({ status: "problems", problemCount: 1 });
    const lesson = rows.find((r) => r.key === "lesson:demo/02-shrink");
    expect(lesson).toMatchObject({ status: "problems", title: "02-shrink" });
    expect(lesson?.kind === "lesson" ? lesson.problems[0] : "").toContain("difficulty");
    const broken = rows.find((r) => r.key === "course:broken");
    expect(broken).toMatchObject({ status: "problems", title: "broken" });
  });

  it("uses the course default target for a lesson that names none", async () => {
    const files = testing.sampleCourseFiles();
    files["demo/course.toml"] = (files["demo/course.toml"] ?? "").replace(
      'target = "host"',
      'target = "linux"',
    );
    const library = new app.CourseLibrary({ repo: testing.createInMemoryCourseRepo(files) });
    const loaded = await library.loadCourse("demo");
    const rows = buildRows(
      await library.listCourses(),
      new Map([["demo", { state: "loaded", course: loaded }]]),
      { ...initialState(), expanded: new Set(["demo"]) },
    );
    const second = rows[1];
    expect(second?.kind === "lesson" ? second.meta.at(-1) : "").toBe("linux");
  });
});

describe("reduce (keyboard navigation)", () => {
  async function rows(): Promise<{ rows: Row[]; state: LibraryState }> {
    const { listings, loaded } = await sample();
    const state: LibraryState = { ...initialState(), expanded: new Set(["demo"]) };
    return {
      rows: buildRows(listings, new Map([["demo", { state: "loaded", course: loaded }]]), state),
      state,
    };
  }

  it("selects the first row when nothing is active, then moves down and up, clamped at the ends", async () => {
    const { rows: r, state } = await rows();
    let s = reduce(state, r, { type: "down" });
    expect(s.activeKey).toBe("course:demo");
    s = reduce(s, r, { type: "down" });
    expect(s.activeKey).toBe("lesson:demo/01-grow");
    s = reduce(s, r, { type: "down" });
    s = reduce(s, r, { type: "down" });
    expect(s.activeKey).toBe("lesson:demo/02-shrink");
    s = reduce(s, r, { type: "up" });
    expect(s.activeKey).toBe("lesson:demo/01-grow");
    s = reduce(reduce(s, r, { type: "up" }), r, { type: "up" });
    expect(s.activeKey).toBe("course:demo");
  });

  it("home and end jump to the first and last row", async () => {
    const { rows: r, state } = await rows();
    expect(reduce(state, r, { type: "end" }).activeKey).toBe("lesson:demo/02-shrink");
    expect(
      reduce({ ...state, activeKey: "lesson:demo/02-shrink" }, r, { type: "home" }).activeKey,
    ).toBe("course:demo");
  });

  it("right expands a collapsed course, left collapses it; left on a lesson goes to its course", async () => {
    const { listings } = await sample();
    const collapsed = initialState();
    const r1 = buildRows(listings, new Map(), collapsed);
    const onCourse: LibraryState = { ...collapsed, activeKey: "course:demo" };
    const opened = reduce(onCourse, r1, { type: "right" });
    expect(opened.expanded.has("demo")).toBe(true);
    // The screen rebuilds the rows from the new state before the next key press.
    const closed = reduce(opened, buildRows(listings, new Map(), opened), { type: "left" });
    expect(closed.expanded.has("demo")).toBe(false);

    const { rows: r2 } = await rows();
    const onLesson: LibraryState = {
      expanded: new Set(["demo"]),
      activeKey: "lesson:demo/01-grow",
    };
    const back = reduce(onLesson, r2, { type: "left" });
    expect(back.activeKey).toBe("course:demo");
    expect(back.expanded.has("demo")).toBe(true);
  });

  it("toggle flips a course and ignores lessons; select sets the active row", async () => {
    const { rows: r, state } = await rows();
    const toggled = reduce({ ...state, activeKey: "course:demo" }, r, { type: "toggle" });
    expect(toggled.expanded.has("demo")).toBe(false);
    const same = reduce({ ...state, activeKey: "lesson:demo/01-grow" }, r, { type: "toggle" });
    expect(same.expanded).toEqual(state.expanded);
    expect(reduce(state, r, { type: "select", key: "lesson:demo/02-shrink" }).activeKey).toBe(
      "lesson:demo/02-shrink",
    );
  });

  it("skips message rows and does nothing on an empty list", () => {
    const rows: Row[] = [{ kind: "message", key: "message:x", text: "Reading lessons..." }];
    expect(reduce(initialState(), rows, { type: "down" }).activeKey).toBeNull();
    expect(reduce(initialState(), [], { type: "end" }).activeKey).toBeNull();
  });
});

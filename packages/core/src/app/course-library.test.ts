import { describe, expect, it } from "vitest";
import {
  CourseLoadError,
  CourseNotFoundError,
  LessonLoadError,
  RepoAccessError,
} from "../domain/errors";
import type { CourseRepo } from "../ports/course-repo";
import { createInMemoryCourseRepo } from "../testing/in-memory-course-repo";
import { CourseLibrary } from "./course-library";

const course = `
format_version = 1
id = "demo"
title = "Demo"
version = "0.1.0"

[[chapters]]
id = "basics"
title = "Basics"
lessons = ["01-grow", "02-shrink"]
`;

const lesson = (id: string) => `
format_version = 1
id = "${id}"
title = "Lesson ${id}"
kind = "code"
concept = "One idea"
difficulty = 2
estimated_minutes = 10
xp = 20
xp_rationale = "tiny"

[provenance]
teaching = "human"
practice = "human"

[run]
preset = "python-pytest"
edit = ["a.py"]
`;

const skills = `
format_version = 1
[[skills]]
id = "demo.one"
title = "One"
domain = "demo"
target_xp = 60
`;

const good: Record<string, string> = {
  "demo/course.toml": course,
  "demo/skills.toml": skills,
  "demo/lessons/01-grow/lesson.toml": lesson("grow"),
  "demo/lessons/01-grow/README.md": "# Grow\n",
  "demo/lessons/01-grow/starter/a.py": "x = 1\n",
  "demo/lessons/01-grow/solution/a.py": "x = 2\n",
  "demo/lessons/01-grow/tests/test_a.py": "def test(): pass\n",
  "demo/lessons/01-grow/tests_hidden/test_h.py": "def test(): pass\n",
  "demo/lessons/01-grow/broken/lazy/a.py": "x = 0\n",
  "demo/lessons/01-grow/traceability.toml": "format_version = 1\n",
  "demo/lessons/02-shrink/lesson.toml": lesson("shrink"),
};

const without = (files: Record<string, string>, key: string): Record<string, string> =>
  Object.fromEntries(Object.entries(files).filter(([k]) => k !== key));

const library = (files: Record<string, string>) =>
  new CourseLibrary({ repo: createInMemoryCourseRepo(files) });

describe("CourseLibrary.loadCourse", () => {
  it("loads the course, skills and every lesson with its README and file lists", async () => {
    const loaded = await library(good).loadCourse("demo");
    expect(loaded.problems).toEqual([]);
    expect(loaded.course.id).toBe("demo");
    expect(loaded.skills?.skills.map((s) => s.id)).toEqual(["demo.one"]);
    expect(loaded.lessons.map((l) => l.folder)).toEqual(["01-grow", "02-shrink"]);
    const grow = loaded.lessons[0];
    expect(grow?.lesson?.id).toBe("grow");
    expect(grow?.readme).toBe("# Grow\n");
    expect(grow?.files).toEqual({
      starter: ["a.py"],
      solution: ["a.py"],
      tests: ["test_a.py"],
      testsHidden: ["test_h.py"],
      broken: ["lazy"],
    });
    expect(grow?.hasTraceability).toBe(true);
    const shrink = loaded.lessons[1];
    expect(shrink?.readme).toBeNull();
    expect(shrink?.files.starter).toEqual([]);
    expect(shrink?.hasTraceability).toBe(false);
  });

  it("treats skills.toml as optional", async () => {
    const rest = without(good, "demo/skills.toml");
    const loaded = await library(rest).loadCourse("demo");
    expect(loaded.skills).toBeNull();
    expect(loaded.problems).toEqual([]);
  });

  it("keeps loading when one lesson is malformed and reports file, field and message", async () => {
    const broken = {
      ...good,
      "demo/lessons/02-shrink/lesson.toml": lesson("shrink").replace(
        "difficulty = 2",
        "difficulty = 9",
      ),
    };
    const loaded = await library(broken).loadCourse("demo");
    expect(loaded.lessons).toHaveLength(2);
    expect(loaded.lessons[0]?.lesson?.id).toBe("grow");
    const bad = loaded.lessons[1];
    expect(bad?.lesson).toBeNull();
    expect(bad?.problems).toEqual([
      expect.objectContaining({ file: "lessons/02-shrink/lesson.toml", field: "difficulty" }),
    ]);
    expect(loaded.problems.map((p) => p.file)).toContain("lessons/02-shrink/lesson.toml");
  });

  it("reports a lesson folder with no lesson.toml", async () => {
    const files = { ...good, "demo/lessons/03-empty/README.md": "hi" };
    const loaded = await library(files).loadCourse("demo");
    const empty = loaded.lessons.find((l) => l.folder === "03-empty");
    expect(empty?.lesson).toBeNull();
    expect(empty?.problems[0]).toMatchObject({ file: "lessons/03-empty/lesson.toml", field: null });
    expect(empty?.problems[0]?.message).toMatch(/not found/i);
  });

  it("reports a broken skills.toml as a problem without failing the course", async () => {
    const files = { ...good, "demo/skills.toml": "format_version = 2" };
    const loaded = await library(files).loadCourse("demo");
    expect(loaded.skills).toBeNull();
    expect(loaded.problems).toEqual([
      expect.objectContaining({ file: "skills.toml", field: "format_version" }),
    ]);
  });

  it("throws CourseLoadError naming the file when course.toml is broken or missing", async () => {
    const broken = {
      ...good,
      "demo/course.toml": course.replace('version = "0.1.0"', 'version = "x"'),
    };
    const error = await library(broken)
      .loadCourse("demo")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CourseLoadError);
    expect((error as CourseLoadError).problems[0]).toMatchObject({
      file: "course.toml",
      field: "version",
    });

    const missing = without(good, "demo/course.toml");
    await expect(library(missing).loadCourse("demo")).rejects.toBeInstanceOf(CourseLoadError);
  });

  it("throws CourseNotFoundError for an unknown folder", async () => {
    await expect(library(good).loadCourse("nope")).rejects.toBeInstanceOf(CourseNotFoundError);
  });
});

describe("CourseLibrary.loadLesson (strict)", () => {
  it("returns the lesson", async () => {
    const loaded = await library(good).loadLesson("demo", "01-grow");
    expect(loaded.lesson?.title).toBe("Lesson grow");
  });

  it("raises a typed error with the file path and field for a malformed lesson", async () => {
    const files = {
      ...good,
      "demo/lessons/01-grow/lesson.toml": lesson("grow").replace('kind = "code"', 'kind = "read"'),
    };
    const error = await library(files)
      .loadLesson("demo", "01-grow")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LessonLoadError);
    const typed = error as LessonLoadError;
    expect(typed.file).toBe("lessons/01-grow/lesson.toml");
    expect(typed.field).toBe("kind");
    expect(typed.message).toContain("lessons/01-grow/lesson.toml");
  });

  it("raises LessonLoadError for invalid TOML and for a missing lesson", async () => {
    const syntax = { ...good, "demo/lessons/01-grow/lesson.toml": 'title = "oops' };
    await expect(library(syntax).loadLesson("demo", "01-grow")).rejects.toMatchObject({
      name: "LessonLoadError",
      file: "lessons/01-grow/lesson.toml",
      field: null,
    });
    await expect(library(good).loadLesson("demo", "99-none")).rejects.toBeInstanceOf(
      LessonLoadError,
    );
  });
});

describe("CourseLibrary.listCourses", () => {
  it("lists ok and broken courses, and counts lessons", async () => {
    const files = {
      ...good,
      "broken/course.toml": "format_version = 1\nid = 'Bad Id'",
      "stray/notes.txt": "not a course",
    };
    const listing = await library(files).listCourses();
    expect(listing.map((c) => c.folder)).toEqual(["broken", "demo", "stray"]);
    const demo = listing.find((c) => c.folder === "demo");
    expect(demo).toMatchObject({ lessonCount: 2, problems: [] });
    expect(demo?.course?.title).toBe("Demo");
    const brokenOne = listing.find((c) => c.folder === "broken");
    expect(brokenOne?.course).toBeNull();
    expect(brokenOne?.problems[0]?.file).toBe("course.toml");
    const stray = listing.find((c) => c.folder === "stray");
    expect(stray?.course).toBeNull();
    expect(stray?.problems[0]?.message).toMatch(/not found/i);
  });

  it("is empty for an empty library", async () => {
    expect(await library({}).listCourses()).toEqual([]);
  });
});

describe("CourseLibrary: an unreadable file never hides a course", () => {
  /** Like the in-memory repo, but reading the listed paths fails the way a real adapter would. */
  function failingRepo(files: Record<string, string>, unreadable: readonly string[]): CourseRepo {
    const inner = createInMemoryCourseRepo(files);
    return {
      ...inner,
      readText: (course, path) =>
        unreadable.includes(`${course}/${path}`)
          ? Promise.reject(new RepoAccessError(`file too large: ${path}`))
          : inner.readText(course, path),
    };
  }

  it("turns an oversized lesson.toml into a problem for that lesson only", async () => {
    const repo = failingRepo(good, ["demo/lessons/02-shrink/lesson.toml"]);
    const loaded = await new CourseLibrary({ repo }).loadCourse("demo");
    expect(loaded.lessons[0]?.lesson?.id).toBe("grow");
    expect(loaded.lessons[1]?.lesson).toBeNull();
    expect(loaded.lessons[1]?.problems[0]).toMatchObject({
      file: "lessons/02-shrink/lesson.toml",
      field: null,
    });
    expect(loaded.lessons[1]?.problems[0]?.message).toMatch(/too large/);
  });

  it("keeps the lesson when only its README cannot be read", async () => {
    const repo = failingRepo(good, ["demo/lessons/01-grow/README.md"]);
    const grow = (await new CourseLibrary({ repo }).loadCourse("demo")).lessons[0];
    expect(grow?.lesson?.id).toBe("grow");
    expect(grow?.readme).toBeNull();
    expect(grow?.problems.map((p) => p.file)).toEqual(["lessons/01-grow/README.md"]);
  });

  it("lists the other courses when one course.toml cannot be read", async () => {
    const files = { ...good, "other/course.toml": course.replace('"demo"', '"other"') };
    const repo = failingRepo(files, ["demo/course.toml"]);
    const listing = await new CourseLibrary({ repo }).listCourses();
    expect(listing.map((c) => c.folder)).toEqual(["demo", "other"]);
    expect(listing[0]?.course).toBeNull();
    expect(listing[0]?.problems[0]?.message).toMatch(/too large/);
    expect(listing[1]?.course?.id).toBe("other");
  });

  it("reports a lesson folder with an unsafe name instead of failing the course", async () => {
    const inner = createInMemoryCourseRepo(good);
    const repo: CourseRepo = {
      ...inner,
      listDirs: async (c, d) =>
        c === "demo" && d === "lessons"
          ? [...(await inner.listDirs(c, d)), "bad:name"]
          : inner.listDirs(c, d),
    };
    const loaded = await new CourseLibrary({ repo }).loadCourse("demo");
    const bad = loaded.lessons.find((l) => l.folder === "bad:name");
    expect(bad?.lesson).toBeNull();
    expect(bad?.problems[0]?.message).toMatch(/not a valid folder name/);
    expect(loaded.lessons.filter((l) => l.lesson !== null)).toHaveLength(2);
  });
});

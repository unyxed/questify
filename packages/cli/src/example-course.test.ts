/**
 * The example course must load with the real schemas (roadmap M1.1 "Done when"). This lives in the
 * CLI package because `core` is pure and has no file access; the Node adapter will move here in M1.2.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formats } from "@questify/core";
import { describe, expect, it } from "vitest";

const courseDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../examples/courses/hello-lists",
);
const read = (...parts: string[]) => readFileSync(path.join(courseDir, ...parts), "utf8");

describe("examples/courses/hello-lists", () => {
  it("course.toml loads", () => {
    const r = formats.parseCourseFile(read("course.toml"));
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.value.id).toBe("hello-lists");
    expect(r.value.chapters[0]?.lessons).toEqual(["01-grow"]);
    expect(r.value.sources[0]?.provenance).toBe("human");
  });

  it("skills.toml loads", () => {
    const r = formats.parseSkillsFile(read("skills.toml"));
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.value.skills.map((s) => s.id)).toEqual(["python.lists.copying"]);
  });

  it("every lesson.toml loads", () => {
    const lessons = readdirSync(path.join(courseDir, "lessons"));
    expect(lessons).toEqual(["01-grow"]);
    for (const folder of lessons) {
      const r = formats.parseLessonFile(read("lessons", folder, "lesson.toml"));
      if (!r.ok) throw new Error(`${folder}: ${r.errors.join("\n")}`);
      expect(r.value.id).toBe("grow");
      expect(r.value.hints.map((h) => h.tier)).toEqual([1, 2, 3]);
      expect(r.value.skills[0]?.id).toBe("python.lists.copying");
    }
  });
});

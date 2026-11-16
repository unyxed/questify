/**
 * Behavior every CourseRepo adapter must have. The Node adapter and the in-memory fake run this
 * suite; the Rust adapter has mirrored tests in src-tauri/src/courses/tests.rs (same cases, same
 * names), because vitest cannot call Rust.
 */
import type { ports } from "@questify/core";
import { describe, expect, it } from "vitest";

export interface RepoHarness {
  readonly repo: ports.CourseRepo;
  dispose(): Promise<void>;
}

export type MakeRepo = (files: Readonly<Record<string, string>>) => Promise<RepoHarness>;

const FILES: Readonly<Record<string, string>> = {
  "alpha/course.toml": "a",
  "alpha/lessons/01/lesson.toml": "l1",
  "alpha/lessons/01/starter/x.py": "x",
  "alpha/lessons/01/starter/sub/y.py": "y",
  "alpha/lessons/02/lesson.toml": "l2",
  "alpha/big.txt": "x".repeat(1_000_001),
  "beta/course.toml": "b",
};

const BAD_PATHS = [
  "../beta/course.toml",
  "/etc/passwd",
  "a\\b",
  "C:/x",
  "lessons//x",
  "lessons/./x",
  // Windows device names and aliases (opening a device can hang the process)
  "CON",
  "lessons/NUL",
  "aux.txt",
  "COM1.log",
  "name.",
  "lessons/x /y",
  "a$b",
];
const BAD_COURSES = ["../beta", "a/b", "", ".."];

export function courseRepoContract(name: string, make: MakeRepo): void {
  async function withRepo(
    run: (repo: ports.CourseRepo) => Promise<void>,
    files: Readonly<Record<string, string>> = FILES,
  ): Promise<void> {
    const harness = await make(files);
    try {
      await run(harness.repo);
    } finally {
      await harness.dispose();
    }
  }

  describe(`CourseRepo contract: ${name}`, () => {
    it("lists course folders, sorted", () =>
      withRepo(async (repo) => {
        expect(await repo.listCourseFolders()).toEqual(["alpha", "beta"]);
      }));

    it("lists the sub-folders of a directory, sorted, and nothing for a missing one", () =>
      withRepo(async (repo) => {
        expect(await repo.listDirs("alpha", "lessons")).toEqual(["01", "02"]);
        expect(await repo.listDirs("alpha", "nope")).toEqual([]);
        expect(await repo.listDirs("missing-course", "lessons")).toEqual([]);
      }));

    it("lists files recursively as relative / paths, sorted", () =>
      withRepo(async (repo) => {
        expect(await repo.listFiles("alpha", "lessons/01/starter")).toEqual(["sub/y.py", "x.py"]);
        expect(await repo.listFiles("alpha", "nope")).toEqual([]);
      }));

    it("reads text, and returns null for a missing file or a directory", () =>
      withRepo(async (repo) => {
        expect(await repo.readText("alpha", "course.toml")).toBe("a");
        expect(await repo.readText("alpha", "lessons/01/starter/sub/y.py")).toBe("y");
        expect(await repo.readText("alpha", "nope.toml")).toBeNull();
        expect(await repo.readText("alpha", "lessons")).toBeNull();
        expect(await repo.readText("missing-course", "course.toml")).toBeNull();
      }));

    // 2,100 files is real disk work; on Windows the write alone can pass the 5 s default.
    it("caps a recursive listing at 2000 files", () => {
      const many: Record<string, string> = { "alpha/course.toml": "a" };
      for (let i = 0; i < 2_100; i++) many[`alpha/many/f${String(i)}.txt`] = "x";
      return withRepo(async (repo) => {
        expect(await repo.listFiles("alpha", "many")).toHaveLength(2_000);
      }, many);
    }, 30_000);

    it("refuses files larger than 1 MB", () =>
      withRepo(async (repo) => {
        await expect(repo.readText("alpha", "big.txt")).rejects.toThrow();
      }));

    it.each(BAD_PATHS)("refuses the path %j everywhere", (bad) =>
      withRepo(async (repo) => {
        await expect(repo.readText("alpha", bad)).rejects.toThrow();
        await expect(repo.listFiles("alpha", bad)).rejects.toThrow();
        await expect(repo.listDirs("alpha", bad)).rejects.toThrow();
      }),
    );

    it.each(BAD_COURSES)("refuses the course folder name %j", (bad) =>
      withRepo(async (repo) => {
        await expect(repo.readText(bad, "course.toml")).rejects.toThrow();
        await expect(repo.listFiles(bad, "")).rejects.toThrow();
        await expect(repo.listDirs(bad, "")).rejects.toThrow();
      }),
    );
  });
}

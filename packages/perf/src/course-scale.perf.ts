import { app, testing } from "@questify/core";
import { beforeAll, describe, expect, it } from "vitest";
import { medianMs, report } from "./budget";

/** A valid course with `n` lessons, built by repeating the sample lesson under new ids. */
function bigCourse(n: number): testing.Files {
  const base = testing.sampleCourseFiles();
  const files: testing.Files = {};
  const folders: string[] = [];
  const lessonPrefix = `${testing.SAMPLE_COURSE}/lessons/01-grow/`;
  for (let i = 0; i < n; i++) {
    const folder = `${String(i).padStart(4, "0")}-l${String(i)}`;
    folders.push(folder);
    for (const [path, text] of Object.entries(base)) {
      if (!path.startsWith(lessonPrefix)) continue;
      const rel = path.slice(lessonPrefix.length);
      files[`${testing.SAMPLE_COURSE}/lessons/${folder}/${rel}`] =
        rel === "lesson.toml" ? testing.lessonToml(`l${String(i)}`) : text;
    }
  }
  files[`${testing.SAMPLE_COURSE}/skills.toml`] =
    base[`${testing.SAMPLE_COURSE}/skills.toml`] ?? "";
  const course = base[`${testing.SAMPLE_COURSE}/course.toml`] ?? "";
  files[`${testing.SAMPLE_COURSE}/course.toml`] = course.replace(
    /lessons = \[.*\]/,
    `lessons = [${folders.map((f) => `"${f}"`).join(", ")}]`,
  );
  return files;
}

/**
 * The pure validator is timed on an already loaded course. Loading goes through the in-memory
 * repo, which re-sorts all keys per listing (quadratic by design of the test double), so it is
 * reported but not used for the scaling check.
 */
describe("course validate at scale", () => {
  const load = async (n: number) => {
    const library = new app.CourseLibrary({ repo: testing.createInMemoryCourseRepo(bigCourse(n)) });
    const loaded = await library.loadCourse(testing.SAMPLE_COURSE);
    expect(loaded.lessons).toHaveLength(n);
    return loaded;
  };

  for (const [lessons, budgetMs] of [
    [50, 10],
    [500, 40],
  ] as const) {
    it(`validates ${String(lessons)} lessons`, async () => {
      const loaded = await load(lessons);
      const ms = await medianMs(() => {
        expect(app.validateLoadedCourse(loaded).lessons).toBe(lessons);
      }, 9);
      expect(ms).toBeLessThan(report(`validate ${String(lessons)} lessons`, ms, budgetMs));
    });
  }

  it("scales roughly linearly (10x lessons costs well under 30x time)", async () => {
    const small = await medianMs(() => app.validateLoadedCourse(loaded50), 9);
    const large = await medianMs(() => app.validateLoadedCourse(loaded500), 9);
    const ratio = large / Math.max(small, 0.05);
    process.stdout.write(`[perf] validate scaling 50 -> 500 lessons: x${ratio.toFixed(1)}
`);
    expect(ratio).toBeLessThan(30);
  });

  it("loads 500 lessons through the port in a sane time", async () => {
    const library = new app.CourseLibrary({
      repo: testing.createInMemoryCourseRepo(bigCourse(500)),
    });
    const ms = await medianMs(() => library.loadCourse(testing.SAMPLE_COURSE), 3);
    expect(ms).toBeLessThan(report("load 500 lessons (in-memory repo)", ms, 5000));
  });
});

let loaded50: Awaited<ReturnType<app.CourseLibrary["loadCourse"]>>;
let loaded500: typeof loaded50;
beforeAll(async () => {
  const mk = (n: number) =>
    new app.CourseLibrary({ repo: testing.createInMemoryCourseRepo(bigCourse(n)) }).loadCourse(
      testing.SAMPLE_COURSE,
    );
  [loaded50, loaded500] = await Promise.all([mk(50), mk(500)]);
});

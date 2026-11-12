import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { testing } from "@questify/core";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "./cli";

const examples = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../examples/courses",
);
const helloLists = path.join(examples, "hello-lists");

async function run(...args: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(args, { out: (l) => out.push(l), err: (l) => err.push(l) });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

const temps: string[] = [];
afterEach(async () => {
  await Promise.all(temps.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

async function writeSample(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "questify-cli-"));
  temps.push(root);
  for (const [rel, text] of Object.entries(files)) {
    const full = path.join(root, ...rel.split("/"));
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, text);
  }
  return root;
}

describe("questify validate", () => {
  it("prints OK for the example course", async () => {
    const r = await run("validate", helloLists);
    expect(r.out).toContain("OK hello-lists");
    expect(r.code).toBe(0);
  });

  it("resolves a relative PATH against the folder the command was typed in", async () => {
    const out: string[] = [];
    const code = await runCli(
      ["validate", "courses/hello-lists"],
      { out: (l) => out.push(l), err: () => undefined },
      examples.replace(/[\\/]courses$/, ""),
    );
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("OK hello-lists");
  });

  it("validates every course under a library root", async () => {
    const r = await run("validate", examples);
    expect(r.out).toContain("OK hello-lists");
    expect(r.code).toBe(0);
  });

  it("validates one lesson folder in the context of its course", async () => {
    const r = await run("validate", path.join(helloLists, "lessons", "01-grow"));
    expect(r.out).toContain("OK hello-lists");
    expect(r.code).toBe(0);
  });

  it("exits 1 and names the rule, file and field for a broken course", async () => {
    const files = testing.sampleCourseFiles();
    const key = "demo/lessons/01-grow/lesson.toml";
    files[key] = (files[key] ?? "").replace("difficulty = 2", "difficulty = 9");
    const root = await writeSample(files);
    const r = await run("validate", path.join(root, "demo"));
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/error L004 lessons\/01-grow\/lesson\.toml \(difficulty\)/);
    expect(r.out).toContain("FAIL demo");
  });

  it("warnings alone still pass", async () => {
    const files = testing.sampleCourseFiles();
    files["demo/course.toml"] = (files["demo/course.toml"] ?? "").replace(
      'license = "PSF"',
      'license = "unknown"',
    );
    const root = await writeSample(files);
    const r = await run("validate", path.join(root, "demo"));
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/warning C004/);
    expect(r.out).toContain("OK demo");
  });

  it("exits 2 for a missing path, a file, or no arguments", async () => {
    expect((await run("validate", path.join(tmpdir(), "questify-no-such-folder"))).code).toBe(2);
    expect((await run("validate", path.join(helloLists, "course.toml"))).code).toBe(2);
    expect((await run("validate")).code).toBe(2);
    expect((await run()).code).toBe(2);
    expect((await run("frobnicate")).code).toBe(2);
  });

  it("prints usage for -h and --help, and rejects unknown flags", async () => {
    for (const flag of ["-h", "--help"]) {
      const r = await run(flag);
      expect(r.code).toBe(0);
      expect(r.out).toContain("usage: questify validate");
    }
    expect((await run("validate", helloLists, "--bogus")).code).toBe(2);
  });

  it("ignores folders without a course.toml in a library root, and exits 2 if none are courses", async () => {
    const files = { ...testing.sampleCourseFiles(), "notes/readme.txt": "not a course" };
    const root = await writeSample(files);
    const r = await run("validate", root);
    expect(r.out).toContain("OK demo");
    expect(r.out).not.toContain("notes");
    const empty = await writeSample({ "notes/readme.txt": "x" });
    const none = await run("validate", empty);
    expect(none.code).toBe(2);
    expect(none.err).toMatch(/no courses found/);
  });

  it("in lesson mode shows only that lesson, even when a sibling lesson is broken", async () => {
    const files = testing.sampleCourseFiles();
    const bad = "demo/lessons/02-shrink/lesson.toml";
    files[bad] = (files[bad] ?? "").replace("difficulty = 2", "difficulty = 9");
    const root = await writeSample(files);
    const good = await run("validate", path.join(root, "demo", "lessons", "01-grow"));
    expect(good.code).toBe(0);
    expect(good.out).not.toContain("L004");
    const broken = await run("validate", path.join(root, "demo", "lessons", "02-shrink"));
    expect(broken.code).toBe(1);
    expect(broken.out).toContain("L004");
  });

  it("is read-only: the example tree is byte-for-byte the same afterwards", async () => {
    const snapshot = async () => {
      const entries = await readdir(examples, { recursive: true, withFileTypes: true });
      const parts: string[] = [];
      for (const e of entries.filter((x) => x.isFile())) {
        const full = path.join(e.parentPath, e.name);
        const stats = await stat(full);
        parts.push(`${full}:${String(stats.size)}:${String(stats.mtimeMs)}`);
      }
      return parts.sort().join("\n");
    };
    const before = await snapshot();
    await run("validate", examples);
    expect(await snapshot()).toBe(before);
  });
});

// --- self-check (roadmap M2.3) -------------------------------------------------------------
// Courses here run through the real Node runner with a tiny `node` script as the "tests", so the
// check works on any machine. The script is the runner contract fixture, pointed at a.py.

const checkJs = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures/runner/check.js"),
  "utf8",
).replaceAll("answer.txt", "a.py");

/** The sample course, with node tests: starter fails, solution passes, `broken/lazy` is rejected. */
function checkableCourse(over: Record<string, string> = {}): Record<string, string> {
  const files: Record<string, string> = { ...testing.sampleCourseFiles() };
  for (const key of Object.keys(files)) {
    if (key.endsWith("/lesson.toml")) {
      files[key] = (files[key] ?? "").replace(
        'preset = "python-pytest"',
        'command = ["node", "tests/check.js", "{results}"]',
      );
    }
  }
  for (const lesson of ["01-grow", "02-shrink"]) {
    const base = `demo/lessons/${lesson}`;
    files[`${base}/starter/a.py`] = "nope";
    files[`${base}/solution/a.py`] = "42";
    files[`${base}/broken/lazy/a.py`] = "41";
    files[`${base}/tests/check.js`] = checkJs;
    files[`${base}/tests_hidden/expected.txt`] = "42";
  }
  return { ...files, ...over };
}

describe("questify validate --check", () => {
  it("passes a lesson whose starter fails, solution passes and broken variant is rejected", async () => {
    const root = await writeSample(checkableCourse());
    const r = await run("validate", path.join(root, "demo"), "--check");
    expect(r.err).toBe("");
    expect(r.out).toContain("self-check demo");
    expect(r.out).toContain("ok   broken/lazy");
    expect(r.out).toContain("OK demo: self-check 2 lessons");
    expect(r.code).toBe(0);
  }, 60_000);

  it("rejects a broken solution that passes, naming the variant (exit 1)", async () => {
    const root = await writeSample(
      checkableCourse({ "demo/lessons/01-grow/broken/lazy/a.py": "42" }),
    );
    const r = await run("validate", path.join(root, "demo"), "--check");
    expect(r.out).toContain("FAIL broken/lazy: passes every test");
    expect(r.out).toContain("S003 lessons/01-grow (broken/lazy)");
    expect(r.out).toContain('the broken variant "lazy" passes every test');
    expect(r.out).toContain("FAIL demo: self-check 2 lessons, 1 problem");
    expect(r.code).toBe(1);
  }, 60_000);

  it("rejects a starter that already passes and a solution that fails", async () => {
    const root = await writeSample(
      checkableCourse({
        "demo/lessons/01-grow/starter/a.py": "42",
        "demo/lessons/02-shrink/solution/a.py": "41",
      }),
    );
    const r = await run("validate", path.join(root, "demo"), "--check");
    expect(r.out).toContain("S001 lessons/01-grow");
    expect(r.out).toContain("S002 lessons/02-shrink");
    expect(r.code).toBe(1);
  }, 60_000);

  it("does not run any code when the structural rules fail", async () => {
    const files = checkableCourse();
    delete files["demo/lessons/01-grow/README.md"];
    const root = await writeSample(files);
    const r = await run("validate", path.join(root, "demo"), "--check");
    expect(r.out).toContain("self-check skipped for demo: fix the structural errors first");
    expect(r.out).not.toContain("self-check demo");
    expect(r.code).toBe(1);
  });

  it("checks only the named lesson when given a lesson folder", async () => {
    const root = await writeSample(checkableCourse());
    const r = await run("validate", path.join(root, "demo", "lessons", "02-shrink"), "--check");
    expect(r.out).toContain("lesson 02-shrink");
    expect(r.out).not.toContain("lesson 01-grow");
    expect(r.code).toBe(0);
  }, 60_000);

  it("says plainly that it runs the course's code, and that skipped lessons were skipped", async () => {
    const files = checkableCourse();
    files["demo/lessons/02-shrink/lesson.toml"] = (
      files["demo/lessons/02-shrink/lesson.toml"] ?? ""
    ).replace("[run]", '[run]\ntarget = "linux"');
    const root = await writeSample(files);
    const r = await run("validate", path.join(root, "demo"), "--check");
    expect(r.out).toContain("running the lessons' tests");
    expect(r.out).toContain("(skipped: needs the linux target");
    expect(r.out).toContain("1 skipped");
    expect(r.code).toBe(0);
  }, 60_000);

  const hasPytest = spawnSync("python", ["-m", "pytest", "--version"]).status === 0;
  it.skipIf(!hasPytest)(
    "passes the real hello-lists example course (needs pytest)",
    async () => {
      const r = await run("validate", helloLists, "--check");
      expect(r.out).toContain("OK hello-lists: self-check 1 lesson");
      expect(r.code).toBe(0);
    },
    120_000,
  );

  it("is never green when nothing was checked (every lesson skipped)", async () => {
    const files = checkableCourse();
    for (const lesson of ["01-grow", "02-shrink"]) {
      const key = `demo/lessons/${lesson}/lesson.toml`;
      files[key] = (files[key] ?? "").replace("[run]", '[run]\ntarget = "linux"');
    }
    const root = await writeSample(files);
    const r = await run("validate", path.join(root, "demo"), "--check");
    expect(r.out).toContain("FAIL demo: nothing was checked (2 lessons skipped)");
    expect(r.out).not.toContain("OK demo: self-check");
    expect(r.code).toBe(1);
  });
});

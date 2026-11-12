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

  it("--check exits 2 and says it needs the test runner (M2.3), never a false green", async () => {
    const r = await run("validate", helloLists, "--check");
    expect(r.err).toMatch(/--check/);
    expect(r.err).toMatch(/M2\.3/);
    expect(r.code).toBe(2);
    expect(r.out).not.toContain("OK");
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

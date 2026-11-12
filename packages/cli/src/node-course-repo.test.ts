import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { testing } from "@questify/core";
import { describe, expect, it } from "vitest";
import { courseRepoContract, type MakeRepo } from "./course-repo.contract";
import { createNodeCourseRepo } from "./node-course-repo";

async function writeTree(root: string, files: Readonly<Record<string, string>>): Promise<void> {
  for (const [rel, text] of Object.entries(files)) {
    const full = path.join(root, ...rel.split("/"));
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, text);
  }
}

const makeNode: MakeRepo = async (files) => {
  const root = await mkdtemp(path.join(tmpdir(), "questify-repo-"));
  await writeTree(root, files);
  return {
    repo: createNodeCourseRepo([root]),
    dispose: () => rm(root, { recursive: true, force: true }),
  };
};

courseRepoContract("Node file system adapter", makeNode);
courseRepoContract("in-memory fake", (files) =>
  Promise.resolve({
    repo: testing.createInMemoryCourseRepo(files),
    dispose: () => Promise.resolve(),
  }),
);

describe("Node adapter specifics", () => {
  it("merges several roots; the first root wins on a name clash", async () => {
    const a = await mkdtemp(path.join(tmpdir(), "questify-a-"));
    const b = await mkdtemp(path.join(tmpdir(), "questify-b-"));
    try {
      await writeTree(a, { "one/course.toml": "from a", "two/course.toml": "from a" });
      await writeTree(b, { "one/course.toml": "from b", "three/course.toml": "from b" });
      const repo = createNodeCourseRepo([a, b]);
      expect(await repo.listCourseFolders()).toEqual(["one", "three", "two"]);
      expect(await repo.readText("one", "course.toml")).toBe("from a");
      expect(await repo.readText("three", "course.toml")).toBe("from b");
    } finally {
      await rm(a, { recursive: true, force: true });
      await rm(b, { recursive: true, force: true });
    }
  });

  it("is empty when a root does not exist", async () => {
    const repo = createNodeCourseRepo([path.join(tmpdir(), "questify-does-not-exist")]);
    expect(await repo.listCourseFolders()).toEqual([]);
  });

  it("refuses text that is not valid UTF-8", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "questify-bin-"));
    try {
      await mkdir(path.join(root, "c"));
      await writeFile(path.join(root, "c", "bin.dat"), Buffer.from([0xff, 0xfe, 0xfd]));
      await expect(createNodeCourseRepo([root]).readText("c", "bin.dat")).rejects.toThrow(/UTF-8/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  // A symlink on Linux/macOS, a junction on Windows (junctions need no elevated rights).
  it("does not follow a link out of the course", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "questify-link-"));
    const outside = await mkdtemp(path.join(tmpdir(), "questify-outside-"));
    try {
      await writeTree(root, { "c/course.toml": "ok" });
      await writeFile(path.join(outside, "secret.txt"), "secret");
      await symlink(
        outside,
        path.join(root, "c", "link"),
        process.platform === "win32" ? "junction" : undefined,
      );
      const repo = createNodeCourseRepo([root]);
      await expect(repo.readText("c", "link/secret.txt")).rejects.toThrow(/leaves the course/);
      await expect(repo.listFiles("c", "link")).rejects.toThrow(/leaves the course/);
    } finally {
      await rm(root, { recursive: true, force: true });
      await rm(outside, { recursive: true, force: true });
    }
  });
});

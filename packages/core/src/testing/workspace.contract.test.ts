/** Mirrors src-tauri/src/workspace/tests.rs (same cases, same names). */
import { describe, expect, it } from "vitest";
import type { WorkspaceKey } from "../ports/workspace";
import { createInMemoryCourseRepo } from "./in-memory-course-repo";
import { createInMemoryWorkspace } from "./in-memory-workspace";

const key: WorkspaceKey = { course: "alpha", lesson: "01", target: "host" };

function setup() {
  const repoFiles: Record<string, string> = {
    "alpha/lessons/01/starter/x.py": "x",
    "alpha/lessons/01/starter/sub/y.py": "y",
    "alpha/lessons/01/solution/x.py": "SOLUTION",
    "alpha/lessons/02/lesson.toml": "no starter",
  };
  const ws = createInMemoryWorkspace(createInMemoryCourseRepo(repoFiles));
  return { ws, repoFiles };
}

describe("Workspace contract: in-memory", () => {
  it("first ensure copies the starter including nested files", async () => {
    const { ws } = setup();
    const out = await ws.ensure(key);
    expect(out).toEqual({ created: true, files: ["sub/y.py", "x.py"] });
    expect(ws.files(key)?.get("sub/y.py")).toBe("y");
  });

  it("never copies the solution", async () => {
    const { ws } = setup();
    await ws.ensure(key);
    expect([...(ws.files(key)?.values() ?? [])]).not.toContain("SOLUTION");
  });

  it("second ensure keeps the learner's edits", async () => {
    const { ws } = setup();
    await ws.ensure(key);
    ws.files(key)?.set("x.py", "my edit");
    expect((await ws.ensure(key)).created).toBe(false);
    expect(ws.files(key)?.get("x.py")).toBe("my edit");
  });

  it("a file the learner deleted is not restored", async () => {
    const { ws } = setup();
    await ws.ensure(key);
    ws.files(key)?.delete("x.py");
    expect(await ws.ensure(key)).toEqual({ created: false, files: ["sub/y.py"] });
  });

  it("a new starter file does not touch an existing workspace", async () => {
    const { ws, repoFiles } = setup();
    await ws.ensure(key);
    repoFiles["alpha/lessons/01/starter/new.py"] = "new";
    expect((await ws.ensure(key)).files).toEqual(["sub/y.py", "x.py"]);
  });

  it("refuses unsafe course and lesson names", async () => {
    const { ws } = setup();
    for (const bad of ["..", "a/b", "", "CON", "nul.txt", "x.", "a\b"]) {
      await expect(ws.ensure({ ...key, course: bad })).rejects.toThrow();
      await expect(ws.ensure({ ...key, lesson: bad })).rejects.toThrow();
    }
  });

  it("a missing course or starter is an error, not an empty workspace", async () => {
    const { ws } = setup();
    await expect(ws.ensure({ ...key, course: "nope" })).rejects.toThrow(/not found/);
    await expect(ws.ensure({ ...key, lesson: "02" })).rejects.toThrow(/starter/);
    expect(ws.files({ ...key, lesson: "02" })).toBeUndefined();
  });

  it("an empty starter is an error", async () => {
    // The fake cannot tell an empty folder from a missing one; both are "no starter" (L003).
    const { ws } = setup();
    await expect(ws.ensure({ ...key, lesson: "03" })).rejects.toThrow(/starter/);
  });

  it("workspaces are separate per target (ADR 0013)", async () => {
    const { ws } = setup();
    await ws.ensure({ ...key, target: "linux" });
    expect(ws.files({ ...key, target: "linux" })?.get("x.py")).toBe("x");
    // The host workspace of the same lesson does not exist yet: a fresh copy per target.
    expect(ws.files({ ...key, target: "host" })).toBeUndefined();
    await ws.ensure(key);
    expect(ws.files(key)?.get("x.py")).toBe("x");
  });
});

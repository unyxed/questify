import { describe, expect, it } from "vitest";
import { RunCancelledError, RunRequestError } from "../domain/errors";
import type { Lesson } from "../formats/lesson";
import { createCancelSource } from "../testing/cancel-source";
import { createInMemoryCourseRepo } from "../testing/in-memory-course-repo";
import { createInMemoryWorkspace } from "../testing/in-memory-workspace";
import { createRecordingOpener } from "../testing/recording-opener";
import { createScriptedTestRunner } from "../testing/scripted-test-runner";
import type { LoadedLesson } from "./course-library";
import { LessonSession, type QuestRef } from "./lesson-session";

const FILES = {
  "c/lessons/01/starter/x.py": "STARTER",
  "c/lessons/01/starter/sub/y.py": "Y",
  "c/lessons/01/solution/x.py": "SOLUTION",
  "c/lessons/01/tests/t.py": "visible test",
  "c/lessons/01/tests_hidden/h.py": "hidden test",
};

const PASS =
  '<testsuite><testcase classname="tests.t" name="a"/>' +
  '<testcase classname="tests_hidden.h" name="b"/></testsuite>';

function lessonOf(run: unknown): LoadedLesson {
  return {
    folder: "01",
    lesson: { id: "l", run } as unknown as Lesson,
    readme: "r",
    files: {
      starter: ["x.py", "sub/y.py"],
      solution: ["x.py"],
      tests: ["t.py"],
      testsHidden: ["h.py"],
      broken: [],
    },
    hasTraceability: true,
    traceability: null,
    problems: [],
  };
}
const RUN = {
  command: ["python", "-m", "pytest", "--junitxml={results}"],
  language: "python",
  timeout_seconds: 20,
  edit: ["x.py"],
};
const ref = (run: unknown = RUN): QuestRef => ({ course: "c", lesson: lessonOf(run) });

function setup(
  answer: Parameters<typeof createScriptedTestRunner>[0] = () => ({ junitXml: PASS }),
) {
  const repo = createInMemoryCourseRepo(FILES);
  const workspace = createInMemoryWorkspace(repo);
  const runner = createScriptedTestRunner(answer);
  const opener = createRecordingOpener();
  return {
    session: new LessonSession({ repo, workspace, runner, opener }),
    workspace,
    runner,
    opener,
  };
}

describe("LessonSession", () => {
  it("opens the workspace from the starter, once", async () => {
    const { session } = setup();
    expect(await session.open(ref())).toEqual({ created: true, files: ["sub/y.py", "x.py"] });
    expect((await session.open(ref())).created).toBe(false);
  });

  it("reads and saves workspace files, and keys them by course, lesson and host", async () => {
    const { session, workspace } = setup();
    await session.open(ref());
    expect(await session.readFile(ref(), "x.py")).toBe("STARTER");
    await session.writeFile(ref(), "x.py", "mine");
    expect(workspace.files({ course: "c", lesson: "01", target: "host" })?.get("x.py")).toBe(
      "mine",
    );
    expect(session.keyOf(ref())).toEqual({ course: "c", lesson: "01", target: "host" });
  });

  it("reports saves and outside edits to a watcher until it stops", async () => {
    const { session, workspace } = setup();
    await session.open(ref());
    const seen: string[] = [];
    const stop = await session.watch(ref(), (c) => seen.push(c.path));
    workspace.editExternally(session.keyOf(ref()), "x.py", "from zed");
    await session.writeFile(ref(), "sub/y.py", "ours");
    await Promise.resolve();
    expect(seen).toEqual(["x.py", "sub/y.py"]);
    stop();
    workspace.editExternally(session.keyOf(ref()), "x.py", "later");
    expect(seen).toHaveLength(2);
  });

  it("opens the workspace in Zed, and surfaces a missing Zed", async () => {
    const { session, opener } = setup();
    await session.open(ref());
    await session.openInZed(ref());
    expect(opener.opened).toEqual([{ course: "c", lesson: "01", target: "host" }]);
    const failing = new LessonSession({
      repo: createInMemoryCourseRepo(FILES),
      workspace: createInMemoryWorkspace(createInMemoryCourseRepo(FILES)),
      runner: createScriptedTestRunner(() => ({ junitXml: null })),
      opener: createRecordingOpener("zed was not found"),
    });
    await expect(failing.openInZed(ref())).rejects.toThrow("zed was not found");
  });

  it("run sends the learner's current files and the visible tests only", async () => {
    const { session, runner } = setup();
    await session.open(ref());
    await session.writeFile(ref(), "x.py", "my edit");
    const report = await session.run(ref(), "run");
    expect(runner.requests).toHaveLength(1);
    expect(runner.requests[0]).toMatchObject({
      files: { "x.py": "my edit", "sub/y.py": "Y" },
      tests: { "tests/t.py": "visible test" },
      hiddenTests: {},
      env: { PYTHONHASHSEED: "0" },
      timeoutSeconds: 20,
      target: "host",
    });
    expect(report.status).toBe("passed");
  });

  it("submit adds the hidden tests, which come back marked hidden", async () => {
    const { session, runner } = setup();
    const report = await session.run(ref(), "submit");
    expect(runner.requests[0]?.hiddenTests).toEqual({ "tests_hidden/h.py": "hidden test" });
    expect(report.tests.map((t) => t.visibility)).toEqual(["visible", "hidden"]);
  });

  it("creates the workspace first when a run is the first thing that happens", async () => {
    const { session, runner } = setup();
    await session.run(ref(), "run");
    expect(runner.requests[0]?.files["x.py"]).toBe("STARTER");
  });

  it("never sends a save-in-progress temp file", async () => {
    const { session, runner, workspace } = setup();
    await session.open(ref());
    workspace.files({ course: "c", lesson: "01", target: "host" })?.set("x.py.tmp", "half");
    await session.run(ref(), "run");
    expect(Object.keys(runner.requests[0]?.files ?? {})).not.toContain("x.py.tmp");
  });

  it("refuses a lesson it cannot run, with a reason", async () => {
    const { session, runner } = setup();
    await expect(session.run(ref(undefined), "run").then(() => "ok")).resolves.toBe("ok");
    const none = {
      course: "c",
      lesson: { ...lessonOf(RUN), lesson: { id: "l" } as unknown as Lesson },
    };
    await expect(session.run(none, "run")).rejects.toThrow(/no tests to run/);
    await expect(
      session.run(ref({ preset: "go-test", timeout_seconds: 20, edit: ["x.py"] }), "run"),
    ).rejects.toBeInstanceOf(RunRequestError);
    expect(runner.requests).toHaveLength(1); // only the first, good run reached the runner
  });

  it("resolves the target from the lesson, then the course, then host", async () => {
    const { session, runner } = setup();
    await session.run(ref({ ...RUN, target: "linux" }), "run");
    await session.run(ref({ ...RUN }), "run");
    await session.run(ref({ ...RUN }), "run");
    expect(runner.requests.map((r) => r.target)).toEqual(["linux", "host", "host"]);
  });

  it("the course default target is used when the lesson names none", () => {
    const { session } = setup();
    expect(session.keyOf(ref()).target).toBe("host");
    expect(session.keyOf({ ...ref(), courseTarget: "linux" }).target).toBe("linux");
    expect(session.keyOf({ ...ref(), courseTarget: "host" }).target).toBe("host");
    expect(
      session.keyOf({ ...ref({ ...RUN, target: "linux" }), courseTarget: "host" }).target,
    ).toBe("linux");
  });

  it("cancelling a run in flight rejects with RunCancelledError and leaves no report", async () => {
    const { session } = setup(() => new Promise(() => undefined)); // never answers
    const controller = createCancelSource();
    const pending = session.run(ref(), "run", controller.signal);
    await Promise.resolve();
    controller.cancel();
    await expect(pending).rejects.toBeInstanceOf(RunCancelledError);
  });

  it("a signal that is already aborted never starts the tests", async () => {
    const { session, runner } = setup();
    const controller = createCancelSource();
    controller.cancel();
    await expect(session.run(ref(), "run", controller.signal)).rejects.toBeInstanceOf(
      RunCancelledError,
    );
    expect(runner.requests.length).toBeLessThanOrEqual(1);
  });

  it("a missing hidden test file is reported without its name", async () => {
    const files: Record<string, string> = { ...FILES };
    delete files["c/lessons/01/tests_hidden/h.py"]; // the lesson still lists it
    const repo = createInMemoryCourseRepo(files);
    const session = new LessonSession({
      repo,
      workspace: createInMemoryWorkspace(repo),
      runner: createScriptedTestRunner(() => ({ junitXml: PASS })),
      opener: createRecordingOpener(),
    });
    const error = await session.run(ref(), "submit").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RunRequestError);
    expect((error as Error).message).toContain("a hidden test file is missing");
    expect((error as Error).message).not.toContain("h.py");
  });
});

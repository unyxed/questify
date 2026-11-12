import { describe, expect, it } from "vitest";
import type { Lesson } from "../formats/lesson";
import { createInMemoryCourseRepo } from "../testing/in-memory-course-repo";
import { createScriptedTestRunner } from "../testing/scripted-test-runner";
import type { LoadedLesson } from "./course-library";
import { selfCheckLesson } from "./self-check";

/** JUnit for a list of [name, passed] cases; names starting with `h_` come from tests_hidden. */
function xml(cases: readonly (readonly [string, boolean])[]): string {
  const body = cases
    .map(([name, ok]) => {
      const cls = name.startsWith("h_") ? "tests_hidden.h" : "tests.t";
      return ok
        ? `<testcase classname="${cls}" name="${name}"/>`
        : `<testcase classname="${cls}" name="${name}"><failure message="no"/></testcase>`;
    })
    .join("");
  return `<testsuite>${body}</testsuite>`;
}

const FILES = {
  "c/lessons/01/starter/x.py": "STARTER",
  "c/lessons/01/solution/x.py": "SOLUTION",
  "c/lessons/01/tests/t.py": "t",
  "c/lessons/01/tests_hidden/h.py": "h",
  "c/lessons/01/broken/lazy/x.py": "LAZY",
  "c/lessons/01/broken/off/x.py": "OFF",
};

const defaultRun = {
  preset: "python-pytest",
  command: ["python", "-m", "pytest", "--junitxml={results}"],
  timeout_seconds: 20,
  edit: ["x.py"],
} as Lesson["run"];

function lesson(over: Partial<LoadedLesson> = {}, run: Lesson["run"] = defaultRun): LoadedLesson {
  return {
    folder: "01",
    lesson: { id: "l", run } as unknown as Lesson,
    readme: "r",
    files: {
      starter: ["x.py"],
      solution: ["x.py"],
      tests: ["t.py"],
      testsHidden: ["h.py"],
      broken: ["lazy", "off"],
    },
    hasTraceability: true,
    traceability: null,
    problems: [],
    ...over,
  };
}

type Variant = "STARTER" | "SOLUTION" | "LAZY" | "OFF";
type Behavior = Partial<Record<Variant, string | { timeout: true } | { crash: true }>>;

/** Answers by which x.py the run got; `behavior` says what each variant's results look like. */
function runnerFor(behavior: Behavior) {
  const calls: string[] = [];
  const runner = createScriptedTestRunner((req) => {
    const which = req.files["x.py"] as Variant;
    calls.push(`${which}:${String(Object.keys(req.hiddenTests).length)}`);
    const b = behavior[which] ?? xml([["a", true]]);
    if (typeof b === "string") return { junitXml: b, exitCode: b.includes("<failure") ? 1 : 0 };
    if ("timeout" in b) return { junitXml: null, timedOut: true, exitCode: null };
    return { junitXml: null, exitCode: 3, stderrTail: "Traceback boom" };
  });
  return { runner, calls };
}

const GOOD: Behavior = {
  STARTER: xml([
    ["a", false],
    ["b", true],
  ]),
  SOLUTION: xml([
    ["a", true],
    ["h_1", true],
  ]),
  LAZY: xml([
    ["a", false],
    ["h_1", true],
  ]),
  OFF: xml([
    ["a", true],
    ["h_1", false],
  ]),
};

async function check(behavior: Behavior, l: LoadedLesson = lesson()) {
  const { runner, calls } = runnerFor(behavior);
  const result = await selfCheckLesson({ repo: createInMemoryCourseRepo(FILES), runner }, "c", l);
  return { result, calls, runner };
}

describe("selfCheckLesson", () => {
  it("passes a good lesson and runs starter, solution twice, and each broken variant", async () => {
    const { result, calls } = await check(GOOD);
    expect(result.findings).toEqual([]);
    expect(result.steps.map((s) => [s.label, s.ok])).toEqual([
      ["starter", true],
      ["solution", true],
      ["determinism", true],
      ["broken/lazy", true],
      ["broken/off", true],
    ]);
    // Starter runs visible only; everything else also gets the hidden tests.
    expect(calls).toEqual(["STARTER:0", "SOLUTION:1", "SOLUTION:1", "LAZY:1", "OFF:1"]);
  });

  it("S001: a starter that passes", async () => {
    const { result } = await check({ ...GOOD, STARTER: xml([["a", true]]) });
    expect(result.findings.map((f) => f.rule)).toEqual(["S001"]);
  });

  it("S002: a solution that fails, naming visible tests and hiding hidden ones", async () => {
    const { result } = await check({
      ...GOOD,
      SOLUTION: xml([
        ["a", false],
        ["h_1", false],
      ]),
    });
    const f = result.findings.find((x) => x.rule === "S002");
    expect(f?.message).toContain("a, hidden test 1");
    expect(f?.message).not.toContain("h_1");
  });

  it("S003: a broken variant that passes is rejected clearly, naming the variant", async () => {
    const { result } = await check({
      ...GOOD,
      LAZY: xml([
        ["a", true],
        ["h_1", true],
      ]),
    });
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      rule: "S003",
      severity: "error",
      file: "lessons/01",
      field: "broken/lazy",
    });
    expect(result.findings[0]?.message).toContain('"lazy" passes every test');
  });

  it("S004: a solution whose results change between runs", async () => {
    let n = 0;
    const runner = createScriptedTestRunner((req) => {
      if (req.files["x.py"] === "SOLUTION") {
        n += 1;
        return {
          junitXml: xml([
            ["a", true],
            ["b", n === 1],
          ]),
          exitCode: n === 1 ? 0 : 1,
        };
      }
      return { junitXml: xml([["a", false]]), exitCode: 1 };
    });
    const result = await selfCheckLesson(
      { repo: createInMemoryCourseRepo(FILES), runner },
      "c",
      lesson(),
    );
    const f = result.findings.find((x) => x.rule === "S004");
    expect(f?.message).toContain("tests.t::b");
  });

  it("S005: timeouts, crashes and errors are not counted as failing tests", async () => {
    const t = await check({ ...GOOD, STARTER: { timeout: true } });
    expect(t.result.findings[0]).toMatchObject({ rule: "S005", field: "starter" });
    expect(t.result.findings[0]?.message).toContain("timed out");
    const c = await check({ ...GOOD, SOLUTION: { crash: true } });
    expect(c.result.findings[0]?.message).toContain("crashed");
    expect(c.result.findings[0]?.message).toContain("boom");
    const v = await check({ ...GOOD, OFF: { crash: true } });
    expect(v.result.findings[0]).toMatchObject({ rule: "S005", field: "broken/off" });
  });

  it("does not run determinism when the solution already fails", async () => {
    const { calls } = await check({ ...GOOD, SOLUTION: xml([["a", false]]) });
    expect(calls.filter((c) => c.startsWith("SOLUTION"))).toHaveLength(1);
  });

  it("S005 for an unknown preset without a command, and nothing is run", async () => {
    const { result, calls } = await check(
      GOOD,
      lesson({}, { preset: "go-test", timeout_seconds: 20, edit: ["x.py"] }),
    );
    expect(result.findings[0]).toMatchObject({ rule: "S005", field: "run.preset" });
    expect(calls).toEqual([]);
  });

  it("S005 when a file cannot be read (here: the starter vanished)", async () => {
    const { runner } = runnerFor(GOOD);
    const files: Record<string, string> = { ...FILES };
    // The listing still names x.py, but the repo no longer has it.
    delete files["c/lessons/01/starter/x.py"];
    const result = await selfCheckLesson(
      { repo: createInMemoryCourseRepo(files), runner },
      "c",
      lesson(),
    );
    expect(result.findings[0]?.rule).toBe("S005");
  });

  it("skips lessons that cannot or should not run, with a reason", async () => {
    const none = await check(GOOD, lesson({ lesson: { id: "l" } as unknown as Lesson }));
    expect(none.result.skipped).toBe("no [run] section");
    const linux = await check(
      GOOD,
      lesson({}, { ...defaultRun, target: "linux" } as Lesson["run"]),
    );
    expect(linux.result.skipped).toContain("linux");
    const broken = await check(GOOD, lesson({ lesson: null }));
    expect(broken.result.skipped).toContain("did not load");
    expect(none.calls).toEqual([]);
  });

  it("passes the preset env, the lesson timeout and the test folders to the runner", async () => {
    const { runner } = await check(GOOD);
    expect(runner.requests[0]).toMatchObject({ env: { PYTHONHASHSEED: "0" }, timeoutSeconds: 20 });
    expect(runner.requests[0]?.tests).toEqual({ "tests/t.py": "t" });
    expect(runner.requests[1]?.hiddenTests).toEqual({ "tests_hidden/h.py": "h" });
  });

  it("reports each step as it happens", async () => {
    const { runner } = runnerFor(GOOD);
    const seen: string[] = [];
    await selfCheckLesson({ repo: createInMemoryCourseRepo(FILES), runner }, "c", lesson(), (s) => {
      seen.push(s.label);
    });
    expect(seen[0]).toBe("starter");
    expect(seen).toHaveLength(5);
  });
});

describe("selfCheckLesson: what must never leak or pass silently", () => {
  it("S004 prints a flaky hidden test as 'hidden test N', never by name", async () => {
    let n = 0;
    const runner = createScriptedTestRunner((req) => {
      if (req.files["x.py"] === "SOLUTION") {
        n += 1;
        return {
          junitXml: xml([
            ["a", true],
            ["h_secret", n === 1],
          ]),
          exitCode: n === 1 ? 0 : 1,
        };
      }
      return { junitXml: xml([["a", false]]), exitCode: 1 };
    });
    const result = await selfCheckLesson(
      { repo: createInMemoryCourseRepo(FILES), runner },
      "c",
      lesson(),
    );
    const message = result.findings.find((f) => f.rule === "S004")?.message ?? "";
    expect(message).toContain("hidden test 1");
    expect(message).not.toContain("h_secret");
  });

  it("drops the whole crash output when it mentions a hidden test or its file", async () => {
    const runner = createScriptedTestRunner((req) =>
      req.files["x.py"] === "SOLUTION"
        ? {
            junitXml: null,
            exitCode: 2,
            stderrTail:
              'File "tests_hidden/h.py", line 3\nassert secret_value == 42\nvisible line\nh.py failed',
          }
        : { junitXml: xml([["a", false]]), exitCode: 1 },
    );
    const result = await selfCheckLesson(
      { repo: createInMemoryCourseRepo(FILES), runner },
      "c",
      lesson(),
    );
    const message = result.findings.find((f) => f.rule === "S005")?.message ?? "";
    expect(message).toContain("output not shown");
    for (const leak of ["tests_hidden", "h.py", "secret_value", "visible line"]) {
      expect(message).not.toContain(leak);
    }
  });

  it("S005 when the lesson has hidden test files but none was reported", async () => {
    const { result } = await check({
      ...GOOD,
      SOLUTION: xml([["a", true]]), // no hidden case in the results
    });
    expect(result.findings.find((f) => f.field === "tests_hidden")?.rule).toBe("S005");
    expect(result.steps.find((s) => s.label === "solution")?.ok).toBe(false);
  });

  it("S005 for a broken variant that changes nothing compared with the starter", async () => {
    const { runner } = runnerFor(GOOD);
    const files = { ...FILES, "c/lessons/01/broken/lazy/x.py": "STARTER" };
    const result = await selfCheckLesson(
      { repo: createInMemoryCourseRepo(files), runner },
      "c",
      lesson(),
    );
    const f = result.findings.find((x) => x.field === "broken/lazy");
    expect(f?.rule).toBe("S005");
    expect(f?.message).toContain("changes nothing");
  });
});

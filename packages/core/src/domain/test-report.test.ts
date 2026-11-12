import { describe, expect, it } from "vitest";
import {
  classify,
  visibilityOf,
  type ParsedCase,
  type RawRun,
  type TestOutcome,
} from "./test-report";

const raw = (over: Partial<RawRun> = {}): RawRun => ({
  exitCode: 0,
  timedOut: false,
  junitXml: "<x/>",
  stdoutTail: "out",
  stderrTail: "err",
  durationMs: 5,
  truncated: false,
  ...over,
});
const c = (outcome: TestOutcome, over: Partial<ParsedCase> = {}): ParsedCase => ({
  classname: "tests.t",
  name: "n",
  file: "",
  outcome,
  message: "",
  durationMs: 1,
  ...over,
});

describe("classify", () => {
  it.each([
    ["all passed", raw(), [c("passed"), c("passed")], "passed"],
    ["a failure", raw({ exitCode: 1 }), [c("passed"), c("failed")], "failed"],
    ["an error beats a failure", raw({ exitCode: 1 }), [c("failed"), c("error")], "error"],
    [
      "timeout wins over everything",
      raw({ timedOut: true, exitCode: null }),
      [c("passed")],
      "timeout",
    ],
    ["no XML at all", raw({ junitXml: null, exitCode: 2 }), null, "crashed"],
    ["zero tests is an error, never a pass", raw(), [], "error"],
    ["all skipped is an error", raw(), [c("skipped")], "error"],
    ["green tests but nonzero exit is an error", raw({ exitCode: 3 }), [c("passed")], "error"],
    ["skipped plus passed is passed", raw(), [c("skipped"), c("passed")], "passed"],
  ] as const)("%s", (_name, run, cases, status) => {
    expect(classify(run, cases, []).status).toBe(status);
  });

  it("carries tails, duration and truncation, and builds ids", () => {
    const r = classify(raw({ truncated: true }), [c("passed", { name: "a" })], []);
    expect(r).toMatchObject({
      stdoutTail: "out",
      stderrTail: "err",
      durationMs: 5,
      truncated: true,
    });
    expect(r.tests[0]?.id).toBe("tests.t::a");
    expect(classify(raw(), [c("passed", { classname: "" })], []).tests[0]?.id).toBe("n");
    expect(classify(raw(), [c("passed")], [], true).truncated).toBe(true);
  });
});

describe("visibilityOf", () => {
  const hidden = ["tests_hidden/test_grow_hidden.py"];
  it("matches a hidden file by its file attribute or its dotted classname", () => {
    const hid = (over: Partial<ParsedCase>) => visibilityOf(c("passed", over), hidden);
    expect(hid({ file: "tests_hidden/test_grow_hidden.py" })).toBe("hidden");
    expect(hid({ file: "tests_hidden\\test_grow_hidden.py" })).toBe("hidden");
    expect(hid({ classname: "tests_hidden.test_grow_hidden" })).toBe("hidden");
    expect(hid({ classname: "tests_hidden.test_grow_hidden.TestX" })).toBe("hidden");
  });
  it("treats anything it cannot place as visible", () => {
    const vis = (over: Partial<ParsedCase>) => visibilityOf(c("passed", over), hidden);
    expect(vis({ classname: "tests.test_grow" })).toBe("visible");
    expect(vis({ classname: "", file: "" })).toBe("visible");
    expect(vis({ classname: "tests_hidden.other" })).toBe("visible");
    expect(visibilityOf(c("passed"), [])).toBe("visible");
  });
});

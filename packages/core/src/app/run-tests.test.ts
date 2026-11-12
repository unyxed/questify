import { describe, expect, it } from "vitest";
import { RunRequestError } from "../domain/errors";
import type { RunRequest } from "../ports/test-runner";
import { createScriptedTestRunner } from "../testing/scripted-test-runner";
import { runTests, validateRunRequest } from "./run-tests";

const request: RunRequest = {
  command: ["python", "-m", "pytest", "--junitxml={results}"],
  files: { "grow.py": "x" },
  tests: { "tests/test_grow.py": "t" },
  hiddenTests: { "tests_hidden/test_h.py": "h" },
  env: {},
  timeoutSeconds: 20,
  target: "host",
};

const XML =
  `<testsuite><testcase classname="tests.test_grow" name="a"/>` +
  `<testcase classname="tests_hidden.test_h" name="b"><failure message="no"/></testcase></testsuite>`;

describe("runTests", () => {
  it("runs the request and parses a report with hidden tests marked", async () => {
    const runner = createScriptedTestRunner(() => ({ junitXml: XML, exitCode: 1 }));
    const report = await runTests(runner, request);
    expect(runner.requests).toHaveLength(1);
    expect(report.status).toBe("failed");
    expect(report.tests.map((t) => [t.name, t.visibility])).toEqual([
      ["a", "visible"],
      ["b", "hidden"],
    ]);
  });

  it("reports crashed when there is no XML or it is malformed", async () => {
    for (const junitXml of [null, "<testsuite>"]) {
      const runner = createScriptedTestRunner(() => ({
        junitXml,
        exitCode: 2,
        stderrTail: "boom",
      }));
      const report = await runTests(runner, request);
      expect(report).toMatchObject({ status: "crashed", tests: [], stderrTail: "boom" });
    }
  });

  it("reports a timeout", async () => {
    const runner = createScriptedTestRunner(() => ({
      junitXml: null,
      timedOut: true,
      exitCode: null,
    }));
    expect((await runTests(runner, request)).status).toBe("timeout");
  });

  it("rejects an invalid request before running anything", async () => {
    const runner = createScriptedTestRunner(() => ({ junitXml: null }));
    await expect(runTests(runner, { ...request, command: [] })).rejects.toBeInstanceOf(
      RunRequestError,
    );
    expect(runner.requests).toHaveLength(0);
  });
});

describe("validateRunRequest", () => {
  it.each([
    ["empty command", { command: [] }],
    ["empty argument", { command: ["python", ""] }],
    ["timeout 0", { timeoutSeconds: 0 }],
    ["timeout 121", { timeoutSeconds: 121 }],
    ["timeout NaN", { timeoutSeconds: Number.NaN }],
    ["parent path in files", { files: { "../x.py": "" } }],
    ["absolute path in tests", { tests: { "/etc/x": "" } }],
    ["device name in hidden tests", { hiddenTests: { "tests/NUL.py": "" } }],
    ["empty path", { files: { "": "" } }],
    ["a planted results file", { files: { ".questify-results.xml": "<testsuite/>" } }],
    ["a planted results file, other case", { tests: { ".Questify-Results.XML": "x" } }],
  ])("refuses %s", (_name, patch) => {
    expect(() => {
      validateRunRequest({ ...request, ...patch });
    }).toThrow(RunRequestError);
  });

  it("accepts a good request and the maximum timeout", () => {
    expect(() => {
      validateRunRequest({ ...request, timeoutSeconds: 120 });
    }).not.toThrow();
  });
});

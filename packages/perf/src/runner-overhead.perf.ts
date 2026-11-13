import { readFileSync } from "node:fs";
import path from "node:path";
import { app, type ports } from "@questify/core";
import { describe, expect, it } from "vitest";
import { createNodeTestRunner } from "../../cli/src/node-test-runner";
import { medianMs, report } from "./budget";

const FIXTURES = path.join(import.meta.dirname, "..", "..", "cli", "fixtures", "runner");
const request: ports.RunRequest = {
  command: ["node", "check.js", "{results}"],
  files: { "answer.txt": "nope" },
  tests: { "check.js": readFileSync(path.join(FIXTURES, "check.js"), "utf8") },
  hiddenTests: {},
  env: {},
  timeoutSeconds: 20,
  target: "host",
};

/**
 * The practice loop must feel instant ("a few seconds of tool overhead", docs/vision.md). This
 * measures a full run of a trivial lesson (copy to temp dir, spawn, parse JUnit, clean up) with
 * the Node adapter. The language runtime's own start-up is included, so the budget is generous;
 * the Rust adapter has its own timing test in src-tauri.
 */
describe("test runner overhead", () => {
  it("a trivial lesson run takes well under two seconds", async () => {
    const runner = createNodeTestRunner();
    const ms = await medianMs(async () => {
      const result = await app.runTests(runner, request);
      expect(result.tests.length).toBeGreaterThan(0);
    }, 7);
    expect(ms).toBeLessThan(report("trivial run (node adapter)", ms, 500));
  });
});

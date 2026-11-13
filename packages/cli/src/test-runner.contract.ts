/**
 * Behavior every TestRunner adapter must have. The Node adapter runs this suite; the Rust adapter
 * has mirrored tests in src-tauri/src/runner/tests.rs (same cases, same names), because vitest
 * cannot call Rust. The "lesson" is plain `node` scripts in packages/cli/fixtures/runner, so no
 * pytest or other toolchain is needed on a CI runner.
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { app, domain, testing, type ports } from "@questify/core";
import { describe, expect, it } from "vitest";

const FIXTURES = path.join(import.meta.dirname, "..", "fixtures", "runner");
const script = (name: string): string => readFileSync(path.join(FIXTURES, name), "utf8");

const base: ports.RunRequest = {
  command: ["node", "check.js", "{results}"],
  files: { "answer.txt": "nope" },
  tests: { "check.js": script("check.js") },
  hiddenTests: {},
  env: {},
  timeoutSeconds: 20,
  target: "host",
};
const withScript = (name: string, patch: Partial<ports.RunRequest> = {}): ports.RunRequest => ({
  ...base,
  command: ["node", name],
  files: {},
  tests: { [name]: script(name) },
  ...patch,
});
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function testRunnerContract(name: string, make: () => ports.TestRunner): void {
  describe(`TestRunner contract: ${name}`, () => {
    it("the starter reports failures", async () => {
      const report = await app.runTests(make(), base);
      expect(report.status).toBe("failed");
      expect(report.tests.map((t) => [t.name, t.outcome])).toEqual([
        ["answer is a number", "failed"],
        ["answer is 42", "failed"],
      ]);
      expect(report.tests[0]?.message).toContain("expected a different answer");
    });

    it("the solution passes everything", async () => {
      const report = await app.runTests(make(), { ...base, files: { "answer.txt": "42" } });
      expect(report.status).toBe("passed");
      expect(report.tests.every((t) => t.outcome === "passed")).toBe(true);
    });

    it("replaces {results} in the command and sets QUESTIFY_RESULTS to the same path", async () => {
      // check.js exits 9 if the two differ; the solution run exits 0 only when they match.
      const raw = await make().run({ ...base, files: { "answer.txt": "42" } });
      expect(raw.exitCode).toBe(0);
      expect(raw.junitXml).toContain("<testsuite");
    });

    it("a learner file can never replace a test", async () => {
      const report = await app.runTests(make(), {
        ...base,
        files: { "answer.txt": "nope", "check.js": "process.exit(0)" },
      });
      expect(report.status).toBe("failed");
    });

    it("hidden tests run only when supplied and are marked hidden", async () => {
      const hidden = { "tests_hidden/expected.txt": "43" };
      const solved = { ...base, files: { "answer.txt": "42" } };
      const run = await app.runTests(make(), solved);
      expect(run.tests).toHaveLength(2);
      const submit = await app.runTests(make(), { ...solved, hiddenTests: hidden });
      expect(submit.status).toBe("failed");
      expect(submit.tests.map((t) => [t.name, t.visibility])).toEqual([
        ["answer is a number", "visible"],
        ["answer is 42", "visible"],
        ["matches hidden value", "hidden"],
      ]);
    });

    it("a crash with no results file reports crashed with the stderr tail", async () => {
      const report = await app.runTests(make(), withScript("crash.js"));
      expect(report.status).toBe("crashed");
      expect(report.stderrTail).toContain("boom");
    });

    it("a missing program reports crashed instead of rejecting", async () => {
      const report = await app.runTests(make(), {
        ...base,
        command: ["questify-no-such-program-xyz"],
      });
      expect(report.status).toBe("crashed");
      expect(report.stderrTail).not.toBe("");
    });

    it("kills the whole process tree on timeout", async () => {
      const heartbeat = path.join(
        tmpdir(),
        `questify-heartbeat-${String(process.pid)}-${String(Date.now())}`,
      );
      const started = Date.now();
      const raw = await make().run(
        withScript("tree.js", { timeoutSeconds: 2, env: { HEARTBEAT: heartbeat } }),
      );
      expect(raw.timedOut).toBe(true);
      expect(raw.exitCode).toBeNull();
      expect(Date.now() - started).toBeLessThan(10_000);
      await sleep(300); // let any in-flight write land
      const size = (await stat(heartbeat)).size;
      expect(size).toBeGreaterThan(0); // the grandchild really ran
      await sleep(1000);
      expect((await stat(heartbeat)).size).toBe(size); // ...and is dead now
    }, 20_000);

    it("cancelling kills the whole process tree, rejects as cancelled and cleans up", async () => {
      const heartbeat = path.join(
        tmpdir(),
        `questify-heartbeat-cancel-${String(process.pid)}-${String(Date.now())}`,
      );
      const source = testing.createCancelSource();
      const pending = make().run(
        withScript("tree.js", { timeoutSeconds: 30, env: { HEARTBEAT: heartbeat } }),
        source.signal,
      );
      await sleep(1200);
      const started = Date.now();
      source.cancel();
      await expect(pending).rejects.toBeInstanceOf(domain.RunCancelledError);
      expect(Date.now() - started).toBeLessThan(10_000);
      await sleep(300);
      const size = (await stat(heartbeat)).size;
      expect(size).toBeGreaterThan(0);
      await sleep(1000);
      expect((await stat(heartbeat)).size).toBe(size);
    }, 30_000);

    it("a signal that is already aborted never starts anything", async () => {
      const source = testing.createCancelSource();
      source.cancel();
      await expect(make().run(base, source.signal)).rejects.toBeInstanceOf(
        domain.RunCancelledError,
      );
    });

    it("caps output to the tail of each stream and says so", async () => {
      const raw = await make().run(withScript("flood.js"));
      expect(raw.truncated).toBe(true);
      expect(raw.stdoutTail.length).toBeLessThanOrEqual(64 * 1024);
      expect(raw.stderrTail.length).toBeLessThanOrEqual(64 * 1024);
      expect(raw.stdoutTail).toContain("END-OF-STDOUT");
      expect(raw.stderrTail).toContain("END-OF-STDERR");
    });

    it("scrubs the environment but keeps the whitelist, the preset env and the QUESTIFY vars", async () => {
      process.env["QUESTIFY_TEST_SECRET"] = "hunter2";
      process.env["ANTHROPIC_API_KEY"] = "sk-test";
      try {
        const raw = await make().run(withScript("env.js", { env: { PYTHONHASHSEED: "0" } }));
        const seen = JSON.parse(raw.stdoutTail) as { env: Record<string, string> };
        const keys = Object.keys(seen.env).map((k) => k.toUpperCase());
        expect(raw.stdoutTail).not.toContain("hunter2");
        expect(raw.stdoutTail).not.toContain("sk-test");
        expect(keys).not.toContain("QUESTIFY_TEST_SECRET");
        expect(keys).not.toContain("ANTHROPIC_API_KEY");
        expect(keys).toContain("PATH");
        expect(seen.env["PYTHONHASHSEED"]).toBe("0");
        expect(seen.env["QUESTIFY_SEED"]).toBe("0");
        expect(seen.env["QUESTIFY_RESULTS"]).toContain("questify-results");
      } finally {
        delete process.env["QUESTIFY_TEST_SECRET"];
        delete process.env["ANTHROPIC_API_KEY"];
      }
    });

    it("runs in a fresh temp folder and deletes it afterwards", async () => {
      const raw = await make().run(withScript("env.js"));
      const { cwd } = JSON.parse(raw.stdoutTail) as { cwd: string };
      // realpath: on macOS tmpdir() is a symlink (/var -> /private/var) while cwd is the resolved path (the folder itself is already deleted)
      expect(realpathSync(path.dirname(cwd)).startsWith(realpathSync(tmpdir()))).toBe(true);
      expect(existsSync(cwd)).toBe(false);
    });

    it("refuses an unsafe request before running anything", async () => {
      for (const patch of [
        { files: { "../escape.txt": "x" } },
        { tests: { "/abs.js": "x" } },
        { command: [] },
        { timeoutSeconds: 0 },
        { files: { ".questify-results.xml": "<testsuite/>" } },
      ]) {
        await expect(make().run({ ...base, ...patch })).rejects.toThrow();
      }
    });

    it("reports a duration", async () => {
      const raw = await make().run(withScript("crash.js"));
      expect(raw.durationMs).toBeGreaterThan(0);
    });
  });
}

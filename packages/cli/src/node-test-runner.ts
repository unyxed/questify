import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { app, domain, type ports } from "@questify/core";

/** Output kept per stream (the tail), and the largest results file read. Mirrors the Rust host. */
export const OUTPUT_CAP_BYTES = 64 * 1024;
export const RESULTS_MAX_BYTES = 4 * 1024 * 1024;

/**
 * The only variables a lesson process inherits (matched case-insensitively, as Windows does).
 * Everything else, API keys included, is dropped. Mirrors `ENV_WHITELIST` in src-tauri/src/runner.
 */
export const ENV_WHITELIST: readonly string[] = [
  "PATH",
  "PATHEXT",
  "SYSTEMROOT",
  "SYSTEMDRIVE",
  "WINDIR",
  "COMSPEC",
  "TEMP",
  "TMP",
  "TMPDIR",
  "HOME",
  "USERPROFILE",
  "LOCALAPPDATA",
  "APPDATA",
  "PROGRAMDATA",
  "LANG",
  "LC_ALL",
];

const SEED = "0";

function buildEnv(
  extra: Readonly<Record<string, string>>,
  results: string,
): Record<string, string> {
  const allowed = new Set(ENV_WHITELIST);
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && allowed.has(key.toUpperCase())) env[key] = value;
  }
  Object.assign(env, extra);
  env["QUESTIFY_RESULTS"] = results;
  env["QUESTIFY_SEED"] = SEED;
  return env;
}

async function writeAll(dir: string, files: Readonly<Record<string, string>>): Promise<void> {
  for (const [rel, text] of Object.entries(files)) {
    const full = path.join(dir, ...rel.split("/"));
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, text);
  }
}

/** Keeps the last `cap` bytes of a stream and remembers whether anything was dropped. */
function tailCollector(cap: number) {
  let buf = Buffer.alloc(0);
  let cut = false;
  return {
    push(chunk: Buffer) {
      buf = Buffer.concat([buf, chunk]);
      if (buf.length > cap * 2) {
        buf = buf.subarray(buf.length - cap);
        cut = true;
      }
    },
    result() {
      if (buf.length > cap) {
        buf = buf.subarray(buf.length - cap);
        cut = true;
      }
      return { text: buf.toString("utf8"), cut };
    },
  };
}

/** Kills the process and everything it started. Windows: `taskkill /T /F`; Unix: its process group. */
function killTree(pid: number): Promise<void> {
  if (process.platform === "win32") {
    return new Promise((resolve) => {
      const killer = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
      killer.on("error", () => {
        resolve();
      });
      killer.on("close", () => {
        resolve();
      });
    });
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // already gone
  }
  return Promise.resolve();
}

async function readResults(file: string): Promise<string | null> {
  try {
    const info = await stat(file);
    if (!info.isFile() || info.size > RESULTS_MAX_BYTES) return null;
    return await readFile(file, "utf8");
  } catch {
    return null;
  }
}

/**
 * TestRunner over local child processes (used by the CLI). Mirrors the Rust host adapter and runs
 * the same contract suite: fresh temp folder (learner files, then tests, then hidden tests on top),
 * argument-list spawn with no shell, scrubbed environment, timeout that kills the whole tree,
 * output capped to its tail, folder deleted afterwards. Honest limits: lesson code runs with the
 * owner's privileges, and on Windows a grandchild that outlives a normally-exited child is not
 * killed here (the Rust host uses a job object and does).
 */
export function createNodeTestRunner(): ports.TestRunner {
  return {
    async run(request, signal): Promise<domain.RawRun> {
      app.validateRunRequest(request);
      if (signal?.aborted) throw new domain.RunCancelledError();
      const dir = await mkdtemp(path.join(tmpdir(), "questify-run-"));
      try {
        await writeAll(dir, request.files);
        await writeAll(dir, request.tests);
        await writeAll(dir, request.hiddenTests);
        const resultsFile = path.join(dir, ".questify-results.xml");
        const [program, ...args] = request.command.map((a) =>
          a.replaceAll("{results}", resultsFile),
        );
        if (program === undefined) throw new Error("empty command");
        const started = Date.now();
        const out = tailCollector(OUTPUT_CAP_BYTES);
        const err = tailCollector(OUTPUT_CAP_BYTES);
        let timedOut = false;
        const flags = { cancelled: false };
        const failure: { startError: string | null } = { startError: null };

        const exitCode = await new Promise<number | null>((resolve) => {
          const child = spawn(program, args, {
            cwd: dir,
            env: buildEnv(request.env, resultsFile),
            shell: false,
            windowsHide: true, // CREATE_NO_WINDOW: no console flashes on Windows
            detached: process.platform !== "win32", // own process group, so the tree can be killed
            stdio: ["ignore", "pipe", "pipe"],
          });
          let settled = false;
          const finish = (code: number | null) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            clearTimeout(drain);
            resolve(code);
          };
          let drain: NodeJS.Timeout | undefined;
          // Timeout and cancel both kill the whole tree; a stuck pipe must not hold the run, so
          // after the kill we give it a moment and then stop waiting.
          const stop = () => {
            if (child.pid !== undefined) void killTree(child.pid);
            drain ??= setTimeout(() => {
              child.stdout.destroy();
              child.stderr.destroy();
              finish(null);
            }, 2000);
          };
          const timer = setTimeout(() => {
            timedOut = true;
            stop();
          }, request.timeoutSeconds * 1000);
          signal?.addEventListener("abort", () => {
            flags.cancelled = true;
            stop();
          });
          child.stdout.on("data", (c: Buffer) => {
            out.push(c);
          });
          child.stderr.on("data", (c: Buffer) => {
            err.push(c);
          });
          child.on("error", (e) => {
            failure.startError = `could not start "${program}": ${e.message}`;
            finish(null);
          });
          child.on("exit", () => {
            // Stragglers (a grandchild still holding the pipes) must not hang the run.
            if (child.pid !== undefined && process.platform !== "win32") void killTree(child.pid);
            setTimeout(() => {
              child.stdout.destroy();
              child.stderr.destroy();
            }, 1000).unref();
          });
          child.on("close", (code) => {
            finish(timedOut || flags.cancelled ? null : code);
          });
        });

        if (flags.cancelled) throw new domain.RunCancelledError();
        const stdout = out.result();
        const stderr = err.result();
        const junitXml = await readResults(resultsFile);
        return {
          exitCode,
          timedOut,
          junitXml,
          stdoutTail: stdout.text,
          stderrTail: failure.startError ?? stderr.text,
          durationMs: Date.now() - started,
          truncated: stdout.cut || stderr.cut,
        };
      } finally {
        await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      }
    },
  };
}

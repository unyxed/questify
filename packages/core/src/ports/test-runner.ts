import type { RawRun } from "../domain/test-report";
import type { ExecutionTarget } from "./workspace";

/**
 * The part of an `AbortSignal` that core needs (core has no DOM types; a real `AbortSignal`
 * satisfies this structurally).
 */
export interface CancelSignal {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void): void;
}

/**
 * One test run, as plain data, so every adapter (Rust host, Node CLI, linux target) behaves the
 * same and `validate --check` can overlay starter, solution and broken variants without a
 * workspace. All paths are relative, `/`-separated and safe (`isSafeRepoPath`).
 */
export interface RunRequest {
  /** Argument list, never a shell string. `{results}` is replaced by the results file path. */
  readonly command: readonly string[];
  /**
   * The course folder the run belongs to, when known. Core never interprets it: the host uses it
   * only to pick the user's distro for the `linux` target (config.toml, ADR 0013 — a course
   * itself never names a distro).
   */
  readonly course?: string | undefined;
  /** The learner's files, copied first. */
  readonly files: Readonly<Record<string, string>>;
  /** Visible tests, copied on top: a learner file can never replace a test. */
  readonly tests: Readonly<Record<string, string>>;
  /** Hidden tests (submit only), copied on top; they exist only in the temp directory. */
  readonly hiddenTests: Readonly<Record<string, string>>;
  /** Extra environment from the preset (for example `PYTHONHASHSEED`), added to the whitelist. */
  readonly env: Readonly<Record<string, string>>;
  readonly timeoutSeconds: number;
  readonly target: ExecutionTarget;
}

/**
 * Runs a request in a fresh temp directory with a scrubbed environment, a timeout (killing the
 * whole process tree) and capped output, then deletes the directory. It returns the raw outcome;
 * `core` parses the JUnit text. A failing test, a crash or a program that cannot start all resolve
 * (no results file, reason in the stderr tail); it rejects only for an invalid request or a temp
 * folder it cannot prepare.
 */
export interface TestRunner {
  /**
   * Aborting the signal kills the whole process tree, removes the temp folder and rejects with
   * `RunCancelledError`.
   */
  run(request: RunRequest, signal?: CancelSignal): Promise<RawRun>;
}

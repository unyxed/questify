/** Test results (docs/spec/test-runner.md, ADR 0006): the shapes and the classification rules. */

export type TestOutcome = "passed" | "failed" | "error" | "skipped";
export type TestVisibility = "visible" | "hidden";
export type ReportStatus = "passed" | "failed" | "error" | "timeout" | "crashed";

export interface TestResult {
  readonly id: string;
  readonly name: string;
  readonly outcome: TestOutcome;
  readonly message: string;
  readonly durationMs: number;
  readonly visibility: TestVisibility;
}

export interface TestReport {
  readonly status: ReportStatus;
  readonly tests: readonly TestResult[];
  readonly stdoutTail: string;
  readonly stderrTail: string;
  readonly durationMs: number;
  /** True when an output stream or a message was cut to its cap. */
  readonly truncated: boolean;
}

/** One test case as read from JUnit XML, before visibility is known. */
export interface ParsedCase {
  readonly classname: string;
  readonly name: string;
  readonly file: string;
  readonly outcome: TestOutcome;
  readonly message: string;
  readonly durationMs: number;
}

/** What a runner adapter hands back: the process outcome and the raw JUnit text, nothing parsed. */
export interface RawRun {
  /** null when the process was killed (timeout) or never started. */
  readonly exitCode: number | null;
  readonly timedOut: boolean;
  /** The text of the results file, or null when none was produced. */
  readonly junitXml: string | null;
  readonly stdoutTail: string;
  readonly stderrTail: string;
  readonly durationMs: number;
  /** True when stdout or stderr was cut to the cap. */
  readonly truncated: boolean;
}

export const MESSAGE_MAX_CHARS = 2_000;

const norm = (p: string) => p.replace(/\\/g, "/");
const stem = (p: string) => norm(p).replace(/\.[^./]+$/, "");

/**
 * A case is hidden when its `file` is, or its dotted `classname` starts with, a hidden test file.
 * Anything that cannot be placed counts as visible (the safe default; the UI shows names only for
 * visible tests and `hidden test N` for the rest).
 */
export function visibilityOf(c: ParsedCase, hiddenFiles: readonly string[]): TestVisibility {
  const file = norm(c.file);
  const fromClass = c.classname.replace(/\./g, "/");
  for (const hidden of hiddenFiles.map(norm)) {
    const base = stem(hidden);
    if (file !== "" && (file === hidden || file.endsWith(`/${hidden}`))) return "hidden";
    if (fromClass === base || fromClass.startsWith(`${base}/`) || fromClass.endsWith(`/${base}`)) {
      return "hidden";
    }
  }
  return "visible";
}

/**
 * Turns the process outcome plus parsed cases into a report. Rules, in order:
 * timed out is `timeout`; no usable XML is `crashed`; any errored test is `error`; any failed test
 * is `failed`; otherwise it is `passed` only if at least one test passed and the process exited 0.
 * An empty or all-skipped run, or a nonzero exit with green tests, is `error` (nothing proved the
 * solution, so it must never award XP).
 */
export function classify(
  raw: RawRun,
  cases: readonly ParsedCase[] | null,
  hiddenFiles: readonly string[],
  messageTruncated = false,
): TestReport {
  const tests: TestResult[] = (cases ?? []).map((c) => ({
    id: c.classname === "" ? c.name : `${c.classname}::${c.name}`,
    name: c.name,
    outcome: c.outcome,
    message: c.message,
    durationMs: c.durationMs,
    visibility: visibilityOf(c, hiddenFiles),
  }));
  const has = (o: TestOutcome) => tests.some((t) => t.outcome === o);
  let status: ReportStatus;
  if (raw.timedOut) status = "timeout";
  else if (cases === null) status = "crashed";
  else if (has("error")) status = "error";
  else if (has("failed")) status = "failed";
  else if (has("passed") && raw.exitCode === 0) status = "passed";
  else status = "error";
  return {
    status,
    tests,
    stdoutTail: raw.stdoutTail,
    stderrTail: raw.stderrTail,
    durationMs: raw.durationMs,
    truncated: raw.truncated || messageTruncated,
  };
}

import { RepoAccessError } from "../domain/errors";
import { presetEnv, resolveRunCommand } from "../domain/presets";
import type { TestReport } from "../domain/test-report";
import type { CourseRepo } from "../ports/course-repo";
import type { RunRequest, TestRunner } from "../ports/test-runner";
import type { LoadedCourse, LoadedLesson } from "./course-library";
import { runTests } from "./run-tests";
import type { Finding } from "./validation/types";

export interface SelfCheckDeps {
  readonly repo: CourseRepo;
  readonly runner: TestRunner;
}

/** One thing the check did, for a progress line: what ran and whether it behaved as required. */
export interface SelfCheckStep {
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
}

export interface LessonCheck {
  readonly folder: string;
  /** Why the lesson was not run (no `[run]`, linux target, did not load), else null. */
  readonly skipped: string | null;
  readonly steps: readonly SelfCheckStep[];
  readonly findings: readonly Finding[];
}

export interface SelfCheckReport {
  readonly course: string;
  readonly lessons: readonly LessonCheck[];
  readonly errors: number;
}

type Files = Record<string, string>;

/** Names of the tests that did not pass; hidden ones are only ever `hidden test N`. */
const failing = (report: TestReport): string[] => {
  let hidden = 0;
  return report.tests
    .filter((t) => t.outcome === "failed" || t.outcome === "error")
    .map((t) => (t.visibility === "hidden" ? `hidden test ${String(++hidden)}` : t.name));
};

const outcomes = (report: TestReport): Map<string, string> =>
  new Map(report.tests.map((t) => [t.id, t.outcome]));

/** Test id to a name that is safe to print: hidden tests become `hidden test N`. */
function safeLabels(report: TestReport): Map<string, string> {
  let hidden = 0;
  return new Map(
    report.tests.map((t) => [
      t.id,
      t.visibility === "hidden" ? `hidden test ${String(++hidden)}` : t.id,
    ]),
  );
}

/** A short reason a run did not give a usable pass/fail answer (timeout, crash, errors). */
function unusable(report: TestReport, secret: readonly string[]): string {
  // Output that mentions a hidden test (a traceback through its file, with its source lines right
  // after) is dropped whole, so an error message can never reveal what the hidden tests check.
  const text = (report.stderrTail || report.stdoutTail).trim();
  const leaks = secret.some((m) => text.includes(m));
  const tail = leaks ? "" : text.split("\n").slice(-3).join(" | ");
  const why = {
    timeout: "it timed out",
    crashed: "it crashed before writing results",
    error: "tests errored instead of passing or failing",
    passed: "",
    failed: "",
  }[report.status];
  if (leaks) return `${why} (output not shown: it mentions a hidden test)`;
  return tail === "" ? why : `${why} (${tail.slice(0, 300)})`;
}

async function readFiles(
  repo: CourseRepo,
  course: string,
  dir: string,
  files: readonly string[],
  prefix: string,
  into: Files,
): Promise<void> {
  for (const name of files) {
    const text = await repo.readText(course, `${dir}/${name}`);
    if (text === null) throw new RepoAccessError(`${dir}/${name} disappeared while checking`);
    into[`${prefix}${name}`] = text;
  }
}

/**
 * Runs the self-check of one lesson (docs/spec/lesson-format.md, "Self-check requirements"):
 * the starter fails a visible test, the solution passes everything, every broken variant is
 * rejected, and the solution gives identical results twice. Never throws for a bad lesson; each
 * problem is a finding (S001 starter passes, S002 solution fails, S003 broken variant passes,
 * S004 unstable results, S005 could not be run).
 */
export async function selfCheckLesson(
  deps: SelfCheckDeps,
  course: string,
  lesson: LoadedLesson,
  onStep: (step: SelfCheckStep) => void = () => undefined,
): Promise<LessonCheck> {
  const file = `lessons/${lesson.folder}`;
  const findings: Finding[] = [];
  const steps: SelfCheckStep[] = [];
  const skip = (skipped: string): LessonCheck => ({
    folder: lesson.folder,
    skipped,
    steps,
    findings,
  });
  const record = (
    label: string,
    ok: boolean,
    detail: string,
    f?: Omit<Finding, "severity" | "file">,
  ) => {
    const step = { label, ok, detail };
    steps.push(step);
    onStep(step);
    if (f) findings.push({ ...f, severity: "error", file });
  };

  const meta = lesson.lesson;
  if (meta === null) return skip("the lesson did not load (see the structural errors)");
  const run = meta.run;
  if (run === undefined) return skip("no [run] section");
  if (run.target === "linux") {
    return skip("needs the linux target (the CLI checks run on the host; the app runs it in WSL)");
  }
  const command = resolveRunCommand(run);
  if (command === null) {
    record("run command", false, `preset "${run.preset ?? ""}" is not available yet`, {
      rule: "S005",
      field: "run.preset",
      message: `cannot run this lesson: preset "${run.preset ?? ""}" is not available yet; set run.command`,
    });
    return { folder: lesson.folder, skipped: null, steps, findings };
  }

  const secret = ["tests_hidden", ...lesson.files.testsHidden];
  const { repo, runner } = deps;
  const tests: Files = {};
  const hiddenTests: Files = {};
  const starter: Files = {};
  const solution: Files = {};
  try {
    await readFiles(repo, course, `${file}/starter`, lesson.files.starter, "", starter);
    await readFiles(repo, course, `${file}/solution`, lesson.files.solution, "", solution);
    await readFiles(repo, course, `${file}/tests`, lesson.files.tests, "tests/", tests);
    await readFiles(
      repo,
      course,
      `${file}/tests_hidden`,
      lesson.files.testsHidden,
      "tests_hidden/",
      hiddenTests,
    );
  } catch (error) {
    record("read files", false, String(error), {
      rule: "S005",
      field: null,
      message: `cannot read the lesson files: ${error instanceof Error ? error.message : String(error)}`,
    });
    return { folder: lesson.folder, skipped: null, steps, findings };
  }

  const request = (files: Files, hidden: Files): RunRequest => ({
    command,
    files,
    tests,
    hiddenTests: hidden,
    env: presetEnv(run),
    timeoutSeconds: run.timeout_seconds,
    target: "host",
  });
  const attempt = async (label: string, req: RunRequest): Promise<TestReport | null> => {
    try {
      return await runTests(runner, req);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      record(label, false, `could not run: ${message}`, {
        rule: "S005",
        field: null,
        message: `${label}: could not run the tests: ${message}`,
      });
      return null;
    }
  };

  // 1. The starter must fail at least one visible test.
  const first = await attempt("starter", request(starter, {}));
  if (first !== null) {
    if (first.status === "failed") {
      record("starter", true, `fails as required (${String(failing(first).length)} failing)`);
    } else if (first.status === "passed") {
      record("starter", false, "passes every visible test", {
        rule: "S001",
        field: "starter",
        message: "the starter passes every visible test, so there is nothing for the learner to do",
      });
    } else {
      record("starter", false, unusable(first, secret), {
        rule: "S005",
        field: "starter",
        message: `the starter run gave no usable result: ${unusable(first, secret)}`,
      });
    }
  }

  // 2. The solution passes everything (visible and hidden), twice with identical results.
  const solved = await attempt("solution", request({ ...starter, ...solution }, hiddenTests));
  if (solved !== null) {
    if (solved.status === "passed") {
      if (
        lesson.files.testsHidden.length > 0 &&
        !solved.tests.some((t) => t.visibility === "hidden")
      ) {
        record("solution", false, "no hidden test was run", {
          rule: "S005",
          field: "tests_hidden",
          message:
            "the lesson has hidden test files but the solution run reported no hidden test; check that the test runner collects them (file names, folder)",
        });
      } else {
        record("solution", true, `passes all ${String(solved.tests.length)} tests`);
      }
      const again = await attempt(
        "solution (second run)",
        request({ ...starter, ...solution }, hiddenTests),
      );
      if (again !== null) {
        const a = outcomes(solved);
        const b = outcomes(again);
        const labels = new Map([...safeLabels(again), ...safeLabels(solved)]);
        const differing = [...new Set([...a.keys(), ...b.keys()])]
          .filter((id) => a.get(id) !== b.get(id))
          .map((id) => labels.get(id) ?? "a test");
        if (differing.length === 0 && again.status === solved.status) {
          record("determinism", true, "two runs gave identical results");
        } else {
          record("determinism", false, `results differ: ${differing.join(", ") || again.status}`, {
            rule: "S004",
            field: "solution",
            message: `the solution gives different results on a second run (${differing.join(", ") || again.status}); tests must be deterministic`,
          });
        }
      }
    } else if (solved.status === "failed") {
      const list = failing(solved).join(", ");
      record("solution", false, `fails: ${list}`, {
        rule: "S002",
        field: "solution",
        message: `the solution does not pass all tests; failing: ${list}`,
      });
    } else {
      record("solution", false, unusable(solved, secret), {
        rule: "S005",
        field: "solution",
        message: `the solution run gave no usable result: ${unusable(solved, secret)}`,
      });
    }
  }

  // 3. Every broken variant must be rejected by at least one test.
  for (const name of lesson.files.broken) {
    const label = `broken/${name}`;
    const overlay: Files = {};
    try {
      const dir = `${file}/broken/${name}`;
      await readFiles(repo, course, dir, await repo.listFiles(course, dir), "", overlay);
    } catch (error) {
      record(label, false, String(error), {
        rule: "S005",
        field: label,
        message: `cannot read ${label}: ${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }
    const changes = Object.entries(overlay).filter(([name, text]) => starter[name] !== text);
    if (changes.length === 0) {
      record(label, false, "is empty or identical to the starter", {
        rule: "S005",
        field: label,
        message: `${label} changes nothing compared with the starter, so it proves nothing; it must be a plausible wrong solution`,
      });
      continue;
    }
    const report = await attempt(label, request({ ...starter, ...overlay }, hiddenTests));
    if (report === null) continue;
    if (report.status === "failed") {
      record(label, true, `rejected (${failing(report).join(", ")})`);
    } else if (report.status === "passed") {
      record(label, false, "passes every test", {
        rule: "S003",
        field: label,
        message: `the broken variant "${name}" passes every test, so the tests cannot tell it from the solution; add or strengthen a test (it is a wrong solution and must fail at least one)`,
      });
    } else {
      record(label, false, unusable(report, secret), {
        rule: "S005",
        field: label,
        message: `${label} gave no usable result (a variant must fail a test, not crash): ${unusable(report, secret)}`,
      });
    }
  }
  return { folder: lesson.folder, skipped: null, steps, findings };
}

/** Self-checks every lesson of a loaded course, in order. Run the structural rules first. */
export async function selfCheckCourse(
  deps: SelfCheckDeps,
  loaded: LoadedCourse,
  onLesson: (lesson: LessonCheck) => void = () => undefined,
): Promise<SelfCheckReport> {
  const lessons: LessonCheck[] = [];
  for (const lesson of loaded.lessons) {
    const result = await selfCheckLesson(deps, loaded.folder, lesson);
    lessons.push(result);
    onLesson(result);
  }
  return {
    course: loaded.folder,
    lessons,
    errors: lessons.reduce((n, l) => n + l.findings.length, 0),
  };
}

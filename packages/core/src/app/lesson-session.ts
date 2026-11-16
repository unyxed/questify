import { RunRequestError } from "../domain/errors";
import { resolveTarget } from "../domain/execution-target";
import { presetEnv, resolveRunCommand } from "../domain/presets";
import type { TestReport } from "../domain/test-report";
import type { CourseRepo } from "../ports/course-repo";
import type { Opener } from "../ports/opener";
import type { CancelSignal, RunRequest, TestRunner } from "../ports/test-runner";
import type {
  EnsuredWorkspace,
  ExecutionTarget,
  Workspace,
  WorkspaceChange,
  WorkspaceKey,
} from "../ports/workspace";
import type { LoadedLesson } from "./course-library";
import { runTests } from "./run-tests";

export interface LessonSessionDeps {
  readonly repo: CourseRepo;
  readonly workspace: Workspace;
  readonly runner: TestRunner;
  readonly opener: Opener;
}

/** `run` shows visible tests only and awards nothing; `submit` adds the hidden tests. */
export type RunKind = "run" | "submit";

/** A lesson the learner has open: where it lives and what it contains. */
export interface QuestRef {
  readonly course: string;
  readonly lesson: LoadedLesson;
  /**
   * The course's default execution target (course.toml `[run] target`), when known. The lesson's
   * own `[run] target` wins over it; both default to `host` (ADR 0013).
   */
  readonly courseTarget?: ExecutionTarget | undefined;
}

/**
 * Everything the quest screen does with a lesson, through ports only: prepare the workspace, read
 * and save its files, watch it for edits from Zed, open it in Zed, and run or submit the tests.
 * Awarding XP and recording events arrive with the event log (roadmap M3).
 */
export class LessonSession {
  readonly #deps: LessonSessionDeps;

  constructor(deps: LessonSessionDeps) {
    this.#deps = deps;
  }

  /** The workspace key: target resolved from the lesson, then the course, then `host`. */
  keyOf(ref: QuestRef): WorkspaceKey {
    return {
      course: ref.course,
      lesson: ref.lesson.folder,
      target: resolveTarget(ref.lesson.lesson?.run?.target, ref.courseTarget),
    };
  }

  /** Creates the workspace from `starter/` on first open; an existing one is left untouched. */
  open(ref: QuestRef): Promise<EnsuredWorkspace> {
    return this.#deps.workspace.ensure(this.keyOf(ref));
  }

  readFile(ref: QuestRef, path: string): Promise<string | null> {
    return this.#deps.workspace.read(this.keyOf(ref), path);
  }

  writeFile(ref: QuestRef, path: string, text: string): Promise<void> {
    return this.#deps.workspace.write(this.keyOf(ref), path, text);
  }

  /** Reports edits made outside the app (Zed) and our own saves, until the result is called. */
  watch(ref: QuestRef, listener: (change: WorkspaceChange) => void): Promise<() => void> {
    return this.#deps.workspace.watch(this.keyOf(ref), listener);
  }

  openInZed(ref: QuestRef): Promise<void> {
    return this.#deps.opener.openInZed(this.keyOf(ref));
  }

  /** Reads a file from the lesson's reference solution folder. */
  readSolutionFile(ref: QuestRef, relativePath: string): Promise<string | null> {
    const path = `lessons/${ref.lesson.folder}/solution/${relativePath}`;
    return this.#deps.repo.readText(ref.course, path);
  }

  /**
   * Runs the lesson tests against the workspace as it is on disk right now (callers save first).
   * Throws `RunRequestError` when the lesson cannot be run, `RunCancelledError` when `signal`
   * aborts; a failing or crashing test is a normal `TestReport`.
   */
  async run(ref: QuestRef, kind: RunKind, signal?: CancelSignal): Promise<TestReport> {
    const meta = ref.lesson.lesson;
    const run = meta?.run;
    if (meta === null || run === undefined) {
      throw new RunRequestError("this lesson has no tests to run");
    }
    const command = resolveRunCommand(run);
    if (command === null) {
      throw new RunRequestError(
        `the test preset "${run.preset ?? ""}" is not available yet; the lesson needs a run.command`,
      );
    }

    const key = this.keyOf(ref);
    const { workspace } = this.#deps;
    const ensured = await workspace.ensure(key);
    const files: Record<string, string> = {};
    for (const path of ensured.files) {
      if (path.endsWith(".tmp")) continue; // a save in progress, not a learner file
      const text = await workspace.read(key, path);
      if (text !== null) files[path] = text;
    }

    const dir = `lessons/${ref.lesson.folder}`;
    const tests: Record<string, string> = {};
    const hiddenTests: Record<string, string> = {};
    for (const name of ref.lesson.files.tests) {
      tests[`tests/${name}`] = await this.#need(ref.course, `${dir}/tests/${name}`);
    }
    if (kind === "submit") {
      for (const name of ref.lesson.files.testsHidden) {
        hiddenTests[`tests_hidden/${name}`] = await this.#need(
          ref.course,
          `${dir}/tests_hidden/${name}`,
          "a hidden test file",
        );
      }
    }

    const request: RunRequest = {
      command,
      course: ref.course,
      files,
      tests,
      hiddenTests,
      env: presetEnv(run),
      timeoutSeconds: run.timeout_seconds,
      target: key.target,
    };
    return runTests(this.#deps.runner, request, signal);
  }

  /** `label` replaces the path in the message when the path itself must not be shown. */
  async #need(course: string, path: string, label?: string): Promise<string> {
    const text = await this.#deps.repo.readText(course, path);
    if (text === null)
      throw new RunRequestError(`${label ?? `the lesson file ${path}`} is missing`);
    return text;
  }
}

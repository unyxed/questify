import { app, testing } from "@questify/core";
import type { Timers } from "./quest-files";

/** A tiny course for quest tests: one lesson, `x.py` to edit, one visible and one hidden test. */
export const QUEST_FILES: Record<string, string> = {
  "c/lessons/01/starter/x.py": "STARTER",
  "c/lessons/01/solution/x.py": "SOLUTION",
  "c/lessons/01/tests/t.py": "visible",
  "c/lessons/01/tests_hidden/h.py": "hidden",
};

export const QUEST_RUN = {
  command: ["python", "-m", "pytest", "--junitxml={results}"],
  language: "python",
  timeout_seconds: 20,
  edit: ["x.py"],
};

export function questLesson(run: unknown = QUEST_RUN): app.LoadedLesson {
  return {
    folder: "01",
    lesson: { id: "l", title: "Grow", concept: "Copying", kind: "code", run } as never,
    readme: "# Grow\n\nReturn a **new** list.",
    files: {
      starter: ["x.py"],
      solution: ["x.py"],
      tests: ["t.py"],
      testsHidden: ["h.py"],
      broken: [],
    },
    hasTraceability: true,
    traceability: null,
    problems: [],
  };
}

export const PASS_XML =
  '<testsuite><testcase classname="tests.t" name="test_adds"/>' +
  '<testcase classname="tests_hidden.h" name="test_secret"/></testsuite>';
export const FAIL_XML =
  '<testsuite><testcase classname="tests.t" name="test_adds">' +
  '<failure message="expected [1, 2] got [1]"/></testcase>' +
  '<testcase classname="tests_hidden.h" name="test_secret"><failure message="SECRET detail"/></testcase></testsuite>';

export interface Kit {
  readonly session: app.LessonSession;
  readonly workspace: testing.InMemoryWorkspace;
  readonly runner: testing.ScriptedTestRunner;
  readonly opener: testing.RecordingOpener;
  readonly ref: app.QuestRef;
}

export function makeKit(
  answer: Parameters<typeof testing.createScriptedTestRunner>[0] = () => ({
    junitXml: PASS_XML,
  }),
  zedError?: string,
): Kit {
  const repo = testing.createInMemoryCourseRepo(QUEST_FILES);
  const workspace = testing.createInMemoryWorkspace(repo);
  const runner = testing.createScriptedTestRunner(answer);
  const opener = testing.createRecordingOpener(zedError);
  const session = new app.LessonSession({ repo, workspace, runner, opener });
  return { session, workspace, runner, opener, ref: { course: "c", lesson: questLesson() } };
}

/** Timers the test advances by hand. */
export function manualTimers(): Timers & { advance(ms: number): void; readonly waiting: number } {
  let now = 0;
  let next = 1;
  const queue = new Map<number, { at: number; callback: () => void }>();
  return {
    set(callback, ms) {
      const id = next++;
      queue.set(id, { at: now + ms, callback });
      return id;
    },
    clear(id) {
      queue.delete(id);
    },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...queue]) {
        if (t.at <= now) {
          queue.delete(id);
          t.callback();
        }
      }
    },
    get waiting() {
      return queue.size;
    },
  };
}

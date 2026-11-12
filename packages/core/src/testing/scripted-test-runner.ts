import type { RawRun } from "../domain/test-report";
import type { RunRequest, TestRunner } from "../ports/test-runner";

export interface ScriptedTestRunner extends TestRunner {
  /** Every request received, in order. */
  readonly requests: readonly RunRequest[];
}

/** A TestRunner that answers from a script instead of running anything. For tests and stories. */
export function createScriptedTestRunner(
  answer: (request: RunRequest) => Partial<RawRun> & { readonly junitXml: string | null },
): ScriptedTestRunner {
  const requests: RunRequest[] = [];
  return {
    requests,
    run(request) {
      requests.push(request);
      const a = answer(request);
      return Promise.resolve({
        exitCode: 0,
        timedOut: false,
        stdoutTail: "",
        stderrTail: "",
        durationMs: 1,
        truncated: false,
        ...a,
      });
    },
  };
}

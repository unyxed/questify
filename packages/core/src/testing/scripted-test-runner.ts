import { RunCancelledError } from "../domain/errors";
import type { RawRun } from "../domain/test-report";
import type { RunRequest, TestRunner } from "../ports/test-runner";

export interface ScriptedTestRunner extends TestRunner {
  /** Every request received, in order. */
  readonly requests: readonly RunRequest[];
}

type Answer = Partial<RawRun> & { readonly junitXml: string | null };

/**
 * A TestRunner that answers from a script instead of running anything. For tests and stories. The
 * answer may be a promise (to keep a run "in flight"); aborting the signal rejects the run with
 * `RunCancelledError`, like the real adapters.
 */
export function createScriptedTestRunner(
  answer: (request: RunRequest) => Answer | Promise<Answer>,
): ScriptedTestRunner {
  const requests: RunRequest[] = [];
  return {
    requests,
    async run(request, signal) {
      requests.push(request);
      if (signal?.aborted) throw new RunCancelledError();
      const pending = Promise.resolve(answer(request));
      const cancelled = new Promise<never>((_, reject) => {
        signal?.addEventListener("abort", () => {
          reject(new RunCancelledError());
        });
      });
      const a = await Promise.race([pending, cancelled]);
      const raw: RawRun = {
        exitCode: 0,
        timedOut: false,
        stdoutTail: "",
        stderrTail: "",
        durationMs: 1,
        truncated: false,
        ...a,
      };
      return raw;
    },
  };
}

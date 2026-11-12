import { RunRequestError } from "../domain/errors";
import { isSafeRepoPath } from "../domain/repo-path";
import { classify, type TestReport } from "../domain/test-report";
import { parseJunit } from "../formats/junit";
import type { CancelSignal, RunRequest, TestRunner } from "../ports/test-runner";

export const RUN_MAX_TIMEOUT_SECONDS = 120;

/** The file adapters read results from: a request may not write it (it would fake a report). */
export const RUN_RESULTS_FILE = ".questify-results.xml";

/** Throws `RunRequestError` for a request no adapter should run. Adapters repeat the path checks. */
export function validateRunRequest(request: RunRequest): void {
  if (request.command.length === 0 || request.command.some((a) => a === "")) {
    throw new RunRequestError("the run command must be a non-empty argument list");
  }
  const t = request.timeoutSeconds;
  if (!Number.isFinite(t) || t < 1 || t > RUN_MAX_TIMEOUT_SECONDS) {
    throw new RunRequestError(`timeout must be 1 to ${String(RUN_MAX_TIMEOUT_SECONDS)} seconds`);
  }
  for (const group of [request.files, request.tests, request.hiddenTests]) {
    for (const path of Object.keys(group)) {
      if (path === "" || !isSafeRepoPath(path) || path.toLowerCase() === RUN_RESULTS_FILE) {
        throw new RunRequestError(`unsafe file path in run request: ${path}`);
      }
    }
  }
}

/** Runs the request on the port and parses the JUnit text into a `TestReport`. */
export async function runTests(
  runner: TestRunner,
  request: RunRequest,
  signal?: CancelSignal,
): Promise<TestReport> {
  validateRunRequest(request);
  const raw = await runner.run(request, signal);
  const hidden = Object.keys(request.hiddenTests);
  if (raw.junitXml === null) return classify(raw, null, hidden);
  const parsed = parseJunit(raw.junitXml);
  if (!parsed.ok) return classify(raw, null, hidden);
  return classify(raw, parsed.cases, hidden, parsed.truncated);
}

import { domain, type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

let counter = 0;

/**
 * Core `TestRunner` port over the Rust host, which owns the temp folder, the scrubbed environment,
 * the timeout (whole tree) and the output caps. Aborting the signal asks the host to cancel the run
 * by its id; the run then rejects with `RunCancelledError`. A refusal (unsafe request) becomes a
 * typed error; a failing test is never an error, it is in the raw result.
 */
export function createTauriTestRunner(): ports.TestRunner {
  return {
    async run(request, signal) {
      if (signal?.aborted) throw new domain.RunCancelledError();
      counter += 1;
      const runId = `run-${String(Date.now())}-${String(counter)}`;
      signal?.addEventListener("abort", () => {
        void invoke("runner_cancel", { runId }).catch(() => undefined);
      });
      try {
        return await invoke<domain.RawRun>("runner_run", { request, runId });
      } catch (error) {
        if (error === "cancelled" || signal?.aborted === true) throw new domain.RunCancelledError();
        throw new domain.RunRequestError(
          typeof error === "string" ? error : "the tests could not be run",
        );
      }
    },
  };
}

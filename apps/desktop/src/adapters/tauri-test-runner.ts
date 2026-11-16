import { domain, type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

let counter = 0;

/** Picks the distro for a run: the course's override, else the default (`config.toml`, ADR 0013). */
export type DistroOf = (course: string | undefined, target: string) => string | undefined;

/**
 * Core `TestRunner` port over the Rust host, which owns the temp folder, the scrubbed environment,
 * the timeout (whole tree) and the output caps. Aborting the signal asks the host to cancel the run
 * by its id; the run then rejects with `RunCancelledError`. A refusal (unsafe request) becomes a
 * typed error; a failing test is never an error, it is in the raw result. A `linux` run names the
 * distro so the host runs it there (M2.5).
 */
export function createTauriTestRunner(distroOf?: DistroOf): ports.TestRunner {
  return {
    async run(request, signal) {
      if (signal?.aborted) throw new domain.RunCancelledError();
      counter += 1;
      const runId = `run-${String(Date.now())}-${String(counter)}`;
      signal?.addEventListener("abort", () => {
        void invoke("runner_cancel", { runId }).catch(() => undefined);
      });
      const distro = distroOf?.(request.course, request.target);
      try {
        return await invoke<domain.RawRun>("runner_run", {
          request,
          runId,
          ...(distro === undefined ? {} : { distro }),
        });
      } catch (error) {
        if (error === "cancelled" || signal?.aborted === true) throw new domain.RunCancelledError();
        throw new domain.RunRequestError(
          typeof error === "string" ? error : "the tests could not be run",
        );
      }
    },
  };
}

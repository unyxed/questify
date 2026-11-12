import { domain, type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

/**
 * Core `TestRunner` port over the Rust host, which owns the temp folder, the scrubbed environment,
 * the timeout (whole tree) and the output caps. A refusal (unsafe request) becomes a typed error;
 * a failing test is never an error, it is in the raw result.
 */
export function createTauriTestRunner(): ports.TestRunner {
  return {
    async run(request) {
      try {
        return await invoke<domain.RawRun>("runner_run", { request });
      } catch (error) {
        throw new domain.RunRequestError(
          typeof error === "string" ? error : "the tests could not be run",
        );
      }
    },
  };
}

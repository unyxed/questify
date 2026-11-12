import { domain, type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

/** Core `Workspace` port over the Rust host, which owns the folder and never overwrites edits. */
export function createTauriWorkspace(): ports.Workspace {
  return {
    async ensure({ course, lesson, target }) {
      try {
        return await invoke<ports.EnsuredWorkspace>("workspace_ensure", { course, lesson, target });
      } catch (error) {
        throw new domain.RepoAccessError(
          typeof error === "string" ? error : "the workspace could not be prepared",
        );
      }
    },
  };
}

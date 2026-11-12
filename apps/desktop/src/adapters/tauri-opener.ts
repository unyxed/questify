import { type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

/** Core `Opener` port over the Rust host (`zed <workspace folder>`, no shell, no console window). */
export function createTauriOpener(): ports.Opener {
  return {
    async openInZed(key) {
      try {
        await invoke("workspace_open_in_zed", { ...key });
      } catch (error) {
        // The host message already says what to do ("zed was not found ... PATH").
        throw new Error(typeof error === "string" ? error : "Zed could not be opened", {
          cause: error,
        });
      }
    },
  };
}

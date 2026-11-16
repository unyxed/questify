import { type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";
import type { DistroOf } from "./tauri-test-runner";

/**
 * Core `Opener` port over the Rust host (`zed <workspace folder>`, no shell, no console window).
 * A `linux` workspace is opened through Zed's WSL mode with the course's distro (M2.5).
 */
export function createTauriOpener(distroOf?: DistroOf): ports.Opener {
  return {
    async openInZed(key) {
      const distro = distroOf?.(key.course, key.target);
      try {
        await invoke("workspace_open_in_zed", {
          ...key,
          ...(distro === undefined ? {} : { distro }),
        });
      } catch (error) {
        // The host message already says what to do ("zed was not found ... PATH").
        throw new Error(typeof error === "string" ? error : "Zed could not be opened", {
          cause: error,
        });
      }
    },
  };
}

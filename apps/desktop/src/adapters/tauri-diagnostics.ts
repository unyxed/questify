import { invoke } from "@tauri-apps/api/core";
import type { Diagnostics, ProviderCheckResult } from "../shell/diagnostics";

/**
 * Host adapter for system diagnostics, log viewing, and folder opening.
 */
export function createTauriDiagnostics(): Diagnostics {
  return {
    checkProvider: (provider: string) => invoke<ProviderCheckResult>("ai_check", { provider }),
    readRecentLogs: (limit = 100) => invoke<string[]>("log_read_recent", { limit }),
    async openFolder(target: string): Promise<void> {
      await invoke("open_folder", { target });
    },
  };
}

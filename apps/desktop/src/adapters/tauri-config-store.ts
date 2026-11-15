import type { ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

/** Core `ConfigStore` port over the Rust host's config commands. */
export function createTauriConfigStore(): ports.ConfigStore {
  return {
    async ensureDefault(content) {
      await invoke("config_ensure_default", { content });
    },
    read: () => invoke<string | null>("config_read"),
    async write(content) {
      await invoke("config_write", { content });
    },
  };
}

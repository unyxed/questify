import type { ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/** Core `UserSpace` port over the Rust host's user-space commands. Only this folder may import Tauri. */
export function createTauriUserSpace(): ports.UserSpace {
  return {
    async ensureDefaults(files) {
      await invoke("userspace_ensure_defaults", { files });
    },
    read: (kind, name) => invoke<string | null>("userspace_read", { kind, name }),
    async write(kind, name, content) {
      await invoke("userspace_write", { kind, name, content });
    },
    async watch(listener) {
      const unlisten = await listen<ports.UserSpaceChange>("userspace://changed", (event) => {
        void listener(event.payload);
      });
      await invoke("userspace_watch");
      return unlisten;
    },
  };
}

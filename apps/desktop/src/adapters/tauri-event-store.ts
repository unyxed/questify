import { type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

/** A refusal from the host (log unavailable, bad event) becomes a plain Error with its message. */
async function call<T>(command: string, args: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw new Error(typeof error === "string" ? error : "the progress log could not be used", {
      cause: error,
    });
  }
}

/** Core `EventStore` port over the Rust host's SQLite log. Not used by a screen until M3.4. */
export function createTauriEventStore(): ports.EventStore {
  return {
    append: (event) => call<ports.StoredEvent>("store_append", { event }),
    read: (afterId = 0) => call<readonly ports.StoredEvent[]>("store_read", { afterId }),
  };
}

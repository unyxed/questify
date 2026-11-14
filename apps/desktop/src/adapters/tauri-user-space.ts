import { domain, type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

const REASONS: readonly domain.ThemeAssetRefusalReason[] = [
  "bad-name",
  "too-large",
  "too-many-files",
  "wrong-type",
  "too-big-dimensions",
];

/** The host refuses a theme image as `asset-refused:<reason>:<text>` (assets.rs); other errors are not ours. */
function assetRefusal(e: unknown, file: string): domain.ThemeAssetRefusedError | null {
  const text = typeof e === "string" ? e : e instanceof Error ? e.message : "";
  const reason = /^asset-refused:([a-z-]+):/.exec(text)?.[1];
  const known = REASONS.find((r) => r === reason);
  return known === undefined ? null : new domain.ThemeAssetRefusedError(file, known);
}

/** Turns the bytes the host sent (an ArrayBuffer, or a plain array on older runtimes) into a Uint8Array. */
function toBytes(raw: unknown): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (Array.isArray(raw)) return Uint8Array.from(raw as number[]);
  throw new Error("the host returned unexpected data for a theme image");
}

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
    async readAsset(theme, file) {
      let raw: unknown;
      try {
        raw = await invoke<unknown>("userspace_read_asset", { theme, file });
      } catch (e) {
        const refused = assetRefusal(e, file);
        if (refused !== null) throw refused;
        throw e;
      }
      const bytes = toBytes(raw);
      return bytes.length === 0 ? null : bytes;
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

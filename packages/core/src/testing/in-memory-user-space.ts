import { ThemeAssetRefusedError } from "../domain/errors";
import {
  themeAssetNameProblem,
  themeAssetRefusal,
  themeFolderNameProblem,
} from "../domain/theme-assets";
import type { DefaultFile, UserSpace, UserSpaceKind, UserSpaceListener } from "../ports/user-space";

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Standard base64 to bytes (the fake has no `atob`: core has no DOM). Unknown characters are skipped. */
function fromBase64(text: string): Uint8Array {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of text.replace(/=+$/, "")) {
    const v = B64.indexOf(ch);
    if (v < 0) continue;
    acc = ((acc << 6) | v) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

export interface InMemoryUserSpace extends UserSpace {
  /** Files by "<kind>/<name>". Tests may read or seed them directly (no watcher event). */
  readonly files: Map<string, string>;
  /** Theme images by "<theme>/<file>". Seeded by tests; readAsset enforces the asset rules on them. */
  readonly assets: Map<string, Uint8Array>;
  /** Simulates an external edit (the user saving the file in an editor): write and notify. */
  edit(kind: UserSpaceKind, name: string, content: string): Promise<void>;
}

/** In-memory UserSpace for tests and stories. Listeners are awaited, so tests need no timers. */
export function createInMemoryUserSpace(): InMemoryUserSpace {
  const files = new Map<string, string>();
  const assets = new Map<string, Uint8Array>();
  const listeners = new Set<UserSpaceListener>();
  const key = (kind: UserSpaceKind, name: string) => `${kind}/${name}`;

  async function emit(kind: UserSpaceKind, name: string): Promise<void> {
    for (const listener of [...listeners]) await listener({ kind, name });
  }

  return {
    files,
    assets,
    ensureDefaults(defaults: readonly DefaultFile[]) {
      for (const f of defaults) {
        if (f.assets !== undefined && f.assets.length > 0) {
          const folderExists = [...assets.keys()].some((k) => k.startsWith(`${f.name}/`));
          if (!folderExists && !files.has(key(f.kind, f.name))) {
            files.set(key(f.kind, f.name), f.content);
            for (const a of f.assets) assets.set(`${f.name}/${a.file}`, fromBase64(a.base64));
          }
          continue;
        }
        if (!files.has(key(f.kind, f.name))) files.set(key(f.kind, f.name), f.content);
      }
      return Promise.resolve();
    },
    read: (kind, name) => Promise.resolve(files.get(key(kind, name)) ?? null),
    async write(kind, name, content) {
      files.set(key(kind, name), content);
      await emit(kind, name);
    },
    readAsset(theme, file) {
      if (themeFolderNameProblem(theme) !== null || themeAssetNameProblem(file) !== null) {
        return Promise.reject(new ThemeAssetRefusedError(file, "bad-name"));
      }
      const bytes = assets.get(`${theme}/${file}`);
      if (bytes === undefined) return Promise.resolve(null);
      const fileCount = [...assets.keys()].filter((k) => k.startsWith(`${theme}/`)).length;
      const refusal = themeAssetRefusal({ file, bytes, fileCount });
      return refusal === null
        ? Promise.resolve(bytes)
        : Promise.reject(new ThemeAssetRefusedError(file, refusal));
    },
    watch(listener) {
      listeners.add(listener);
      return Promise.resolve(() => {
        listeners.delete(listener);
      });
    },
    async edit(kind, name, content) {
      files.set(key(kind, name), content);
      await emit(kind, name);
    },
  };
}

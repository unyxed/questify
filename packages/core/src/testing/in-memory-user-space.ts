import type { DefaultFile, UserSpace, UserSpaceKind, UserSpaceListener } from "../ports/user-space";

export interface InMemoryUserSpace extends UserSpace {
  /** Files by "<kind>/<name>". Tests may read or seed them directly (no watcher event). */
  readonly files: Map<string, string>;
  /** Simulates an external edit (the owner saving the file in an editor): write and notify. */
  edit(kind: UserSpaceKind, name: string, content: string): Promise<void>;
}

/** In-memory UserSpace for tests and stories. Listeners are awaited, so tests need no timers. */
export function createInMemoryUserSpace(): InMemoryUserSpace {
  const files = new Map<string, string>();
  const listeners = new Set<UserSpaceListener>();
  const key = (kind: UserSpaceKind, name: string) => `${kind}/${name}`;

  async function emit(kind: UserSpaceKind, name: string): Promise<void> {
    for (const listener of [...listeners]) await listener({ kind, name });
  }

  return {
    files,
    ensureDefaults(defaults: readonly DefaultFile[]) {
      for (const f of defaults) {
        if (!files.has(key(f.kind, f.name))) files.set(key(f.kind, f.name), f.content);
      }
      return Promise.resolve();
    },
    read: (kind, name) => Promise.resolve(files.get(key(kind, name)) ?? null),
    async write(kind, name, content) {
      files.set(key(kind, name), content);
      await emit(kind, name);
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

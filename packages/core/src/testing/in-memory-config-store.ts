import type { ConfigStore } from "../ports/config-store";

export interface InMemoryConfigStore extends ConfigStore {
  /** The file text (null = file missing). Tests may set it directly to simulate a user edit. */
  text: string | null;
}

export function createInMemoryConfigStore(): InMemoryConfigStore {
  const store: InMemoryConfigStore = {
    text: null,
    ensureDefault(content) {
      store.text ??= content;
      return Promise.resolve();
    },
    read: () => Promise.resolve(store.text),
    write(content) {
      store.text = content;
      return Promise.resolve();
    },
  };
  return store;
}

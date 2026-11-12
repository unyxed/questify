import type { app } from "@questify/core";

/**
 * What the Library screen and the quest screen need: the course library, a promise that resolves
 * once config.toml has set the library folders, the folders to show in empty states, and a
 * "reload" signal (the command bar and the `R` key use it).
 */
export class LibraryController {
  readonly #listeners = new Set<() => void>();
  #version = 0;

  constructor(
    readonly library: app.CourseLibrary,
    readonly ready: Promise<void>,
    private readonly rootsOf: () => readonly string[],
  ) {}

  /** The folders courses are read from, as written in config.toml (empty = the default). */
  get roots(): readonly string[] {
    return this.rootsOf();
  }

  /** Changes every time the library should be read again. */
  get version(): number {
    return this.#version;
  }

  refresh(): void {
    this.#version += 1;
    for (const listener of [...this.#listeners]) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
}

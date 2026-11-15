import type { app } from "@questify/core";

/** Timer functions, injected so tests control time (the app passes the window's). */
export interface Timers {
  set(callback: () => void, ms: number): number;
  clear(handle: number): void;
}

export const windowTimers: Timers = {
  set: (callback, ms) => window.setTimeout(callback, ms),
  clear: (handle) => {
    window.clearTimeout(handle);
  },
};

export interface FileState {
  /** What the editor shows. */
  readonly text: string;
  /** What is on disk as far as we know (what we last read or wrote). */
  readonly saved: string;
  /** Text that arrived from outside (Zed) while we had unsaved edits; the learner must choose. */
  readonly conflict: string | null;
  /** The last save failed with this reason. */
  readonly error: string | null;
}

export interface QuestFilesDeps {
  readonly session: app.LessonSession;
  readonly ref: app.QuestRef;
  /** The files the learner edits (the lesson `run.edit` list), in tab order. */
  readonly paths: readonly string[];
  readonly timers?: Timers;
  readonly autosaveMs?: number;
}

/**
 * The editor buffers of one open lesson: autosave after a pause, save-before-run, and what to do
 * when a file changes on disk (an edit made in Zed). Rules:
 * - our own save comes back from the watcher as a change equal to what we wrote: ignored;
 * - an outside edit while the buffer is clean is adopted at once;
 * - an outside edit while the buffer has unsaved edits is never applied silently: it waits as a
 *   conflict until the learner keeps their text or takes the disk version.
 */
export class QuestFiles {
  readonly #deps: QuestFilesDeps;
  readonly #timers: Timers;
  readonly #listeners = new Set<() => void>();
  readonly #pending = new Map<string, number>();
  /** One save in flight per file, so writes land in the order they were made. */
  readonly #chain = new Map<string, Promise<void>>();
  /** Texts we wrote recently: a watcher echo of any of them is our own save, not an outside edit. */
  readonly #written = new Map<string, string[]>();
  #state: ReadonlyMap<string, FileState> = new Map();
  #disposed = false;

  constructor(deps: QuestFilesDeps) {
    this.#deps = deps;
    this.#timers = deps.timers ?? windowTimers;
  }

  get state(): ReadonlyMap<string, FileState> {
    return this.#state;
  }

  get paths(): readonly string[] {
    return this.#deps.paths;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** Reads every edit file from the workspace (which must already exist). */
  async load(): Promise<void> {
    const next = new Map<string, FileState>();
    for (const path of this.#deps.paths) {
      const text = (await this.#deps.session.readFile(this.#deps.ref, path)) ?? "";
      next.set(path, { text, saved: text, conflict: null, error: null });
    }
    this.#set(next);
  }

  /** The learner typed. Saves after a short pause. */
  edit(path: string, text: string): void {
    const current = this.#state.get(path);
    if (current === undefined || current.text === text) return;
    this.#patch(path, { text });
    this.#cancelTimer(path);
    this.#pending.set(
      path,
      this.#timers.set(() => {
        this.#pending.delete(path);
        void this.#save(path);
      }, this.#deps.autosaveMs ?? 600),
    );
  }

  /**
   * Writes every unsaved file now and resolves when they are on disk (or a save failed). Returns
   * the files that are in conflict with an outside edit: those are NOT written, so the caller must
   * not treat the disk as what the learner sees.
   */
  async saveAll(): Promise<readonly string[]> {
    for (const path of this.#deps.paths) {
      this.#cancelTimer(path);
      await this.#save(path);
    }
    return this.#deps.paths.filter((p) => this.#state.get(p)?.conflict != null);
  }

  /** The workspace file `path` changed on disk (Zed, or our own save coming back). */
  async onChanged(path: string): Promise<void> {
    const current = this.#state.get(path);
    if (current === undefined || this.#disposed) return;
    const disk = await this.#deps.session.readFile(this.#deps.ref, path);
    const latest = this.#state.get(path);
    if (disk === null || latest === undefined) return;
    if (disk === latest.saved || this.#written.get(path)?.includes(disk) === true) {
      // Our own save coming back (or the disk went back to what we know): no outside edit. A
      // conflict that no longer holds goes away.
      if (latest.conflict !== null && disk === latest.saved) this.#patch(path, { conflict: null });
      return;
    }
    if (latest.text === latest.saved) {
      this.#patch(path, { text: disk, saved: disk, conflict: null }); // clean: just reload
    } else {
      this.#patch(path, { conflict: disk }); // unsaved edits: ask first
    }
  }

  /** Resolves a conflict: keep what the learner typed, or take what is on disk. */
  resolveConflict(path: string, choice: "keep" | "disk"): void {
    const current = this.#state.get(path);
    if (current?.conflict == null) return;
    if (choice === "disk") {
      this.#cancelTimer(path);
      this.#patch(path, { text: current.conflict, saved: current.conflict, conflict: null });
    } else {
      // Keep ours: the disk version is no longer "unknown", so our next save replaces it.
      this.#patch(path, { saved: current.conflict, conflict: null });
      void this.#save(path);
    }
  }

  /**
   * Closing the lesson must not lose what was typed in the last moments: unsaved files are written
   * now (not waited for), then the timers and listeners are dropped.
   */
  dispose(): void {
    for (const path of this.#deps.paths) {
      this.#cancelTimer(path);
      void this.#save(path);
    }
    this.#disposed = true;
    this.#listeners.clear();
  }

  #save(path: string): Promise<void> {
    const previous = this.#chain.get(path) ?? Promise.resolve();
    const next = previous.then(() => this.#saveNow(path));
    this.#chain.set(path, next);
    return next;
  }

  async #saveNow(path: string): Promise<void> {
    const current = this.#state.get(path);
    if (current === undefined || current.text === current.saved || current.conflict !== null)
      return;
    const text = current.text;
    // Mark it saved first: the watcher echo of this very write must not look like an outside edit.
    this.#patch(path, { saved: text, error: null });
    this.#written.set(path, [...(this.#written.get(path) ?? []).slice(-7), text]);
    try {
      await this.#deps.session.writeFile(this.#deps.ref, path, text);
    } catch (error) {
      const written = this.#written.get(path);
      if (written) {
        const lastIdx = written.lastIndexOf(text);
        if (lastIdx !== -1) written.splice(lastIdx, 1);
      }
      this.#patch(path, {
        saved: current.saved,
        error: error instanceof Error ? error.message : "could not save",
      });
    }
  }

  #cancelTimer(path: string): void {
    const handle = this.#pending.get(path);
    if (handle !== undefined) this.#timers.clear(handle);
    this.#pending.delete(path);
  }

  #patch(path: string, change: Partial<FileState>): void {
    const current = this.#state.get(path);
    if (current === undefined) return;
    this.#set(new Map(this.#state).set(path, { ...current, ...change }));
  }

  #set(next: ReadonlyMap<string, FileState>): void {
    this.#state = next;
    for (const listener of [...this.#listeners]) listener();
  }
}

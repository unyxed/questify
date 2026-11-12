/** Kinds of user-space file (docs/spec/customization.md). Names are file names, never paths. */
export type UserSpaceKind = "settings" | "theme" | "layout";

export interface UserSpaceChange {
  readonly kind: UserSpaceKind;
  readonly name: string;
}

/** A file the app ships and copies to user space on first run (never edited in place). */
export interface DefaultFile {
  readonly kind: UserSpaceKind;
  readonly name: string;
  readonly content: string;
}

export type UserSpaceListener = (change: UserSpaceChange) => void | Promise<void>;

/**
 * The owner's editable files (themes, layouts, settings) in the OS config dir `questify-app/`.
 * Implemented by the host; the host owns paths and file watching.
 */
export interface UserSpace {
  /** Writes each default file that does not exist yet; never overwrites. */
  ensureDefaults(files: readonly DefaultFile[]): Promise<void>;
  /** Raw text of a file, or null when it does not exist. */
  read(kind: UserSpaceKind, name: string): Promise<string | null>;
  write(kind: UserSpaceKind, name: string, content: string): Promise<void>;
  /** Calls the listener when any user-space file changes on disk. Returns an unsubscribe function. */
  watch(listener: UserSpaceListener): Promise<() => void>;
}

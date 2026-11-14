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
  /**
   * Images shipped with a theme default (theme kind only): the host installs the theme as a folder
   * (`themes/<name>/theme.json` + `assets/`), all or nothing, and skips it if the user already has
   * that theme. The same asset rules as `readAsset` apply; a violation refuses the whole default.
   */
  readonly assets?: readonly DefaultAsset[];
}

export interface DefaultAsset {
  readonly file: string;
  /** Standard base64 of the image bytes. */
  readonly base64: string;
}

export type UserSpaceListener = (change: UserSpaceChange) => void | Promise<void>;

/**
 * The user's editable files (themes, layouts, settings) in the OS config dir `questify-app/`.
 * Implemented by the host; the host owns paths and file watching.
 */
export interface UserSpace {
  /** Writes each default file that does not exist yet; never overwrites. */
  ensureDefaults(files: readonly DefaultFile[]): Promise<void>;
  /** Raw text of a file, or null when it does not exist. */
  read(kind: UserSpaceKind, name: string): Promise<string | null>;
  write(kind: UserSpaceKind, name: string, content: string): Promise<void>;
  /**
   * Bytes of one image of a theme folder (`themes/<theme>/assets/<file>`, ADR 0016): the only way
   * user space reads binary data. Returns null when the theme has no such file (or is not a
   * folder). Throws `ThemeAssetRefusedError` when the request or file breaks the asset rules in
   * `domain/theme-assets` (bad name, over 2 MB, more than 16 files in the folder, not a PNG, JPEG
   * or WebP by magic bytes, over 4096 px). Read-only and confined to that folder; the host refuses
   * `..`, absolute paths, symlinks and junctions and reads the path it checked.
   */
  readAsset(theme: string, file: string): Promise<Uint8Array | null>;
  /** Calls the listener when any user-space file changes on disk. Returns an unsubscribe function. */
  watch(listener: UserSpaceListener): Promise<() => void>;
}

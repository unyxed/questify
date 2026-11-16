/** Where a lesson runs (ADR 0013): `host`, or `linux` (a WSL distro on Windows, the host on Linux). */
export type ExecutionTarget = "host" | "linux";

export interface WorkspaceKey {
  readonly course: string;
  readonly lesson: string;
  readonly target: ExecutionTarget;
}

export interface EnsuredWorkspace {
  /** True when this call created the workspace from `starter/`. */
  readonly created: boolean;
  /** Every file now in the workspace, relative `/` paths, sorted. */
  readonly files: readonly string[];
}

/** A file in the workspace changed on disk (an edit from Zed, or our own write coming back). */
export interface WorkspaceChange {
  readonly path: string;
}

/**
 * The learner's editable copy of a lesson's `starter/`, keyed by (course, lesson, target). The host
 * creates it on first open and never overwrites it afterwards: existing folders come back exactly
 * as the learner left them (a deleted file stays deleted; `reset` is a separate, confirmed action).
 * Paths are relative, `/`-separated and safe; the host confines every access to the folder.
 */
export interface Workspace {
  ensure(key: WorkspaceKey): Promise<EnsuredWorkspace>;
  /** UTF-8 text of a file, or null if it does not exist. The workspace must have been ensured. */
  read(key: WorkspaceKey, path: string): Promise<string | null>;
  /** Replaces or creates a file atomically, so Zed or the editor never sees a half-written file. */
  write(key: WorkspaceKey, path: string, text: string): Promise<void>;
  /** Reports changed files until the returned function is called. Our own writes are reported too. */
  watch(key: WorkspaceKey, listener: (change: WorkspaceChange) => void): Promise<() => void>;
}

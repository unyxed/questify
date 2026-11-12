/** Where a lesson runs (ADR 0013). Only `host` exists until the Linux target (M2.5). */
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

/**
 * The learner's editable copy of a lesson's `starter/`, keyed by (course, lesson, target). The host
 * creates it on first open and never overwrites it afterwards: existing folders come back exactly
 * as the learner left them (a deleted file stays deleted; `reset` is a separate, confirmed action).
 */
export interface Workspace {
  ensure(key: WorkspaceKey): Promise<EnsuredWorkspace>;
}

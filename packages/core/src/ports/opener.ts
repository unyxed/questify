import type { WorkspaceKey } from "./workspace";

/** Opening things in other programs. Today: a lesson workspace in Zed (never the default flow). */
export interface Opener {
  /** Opens the workspace folder in Zed. Rejects with a readable message if Zed is not installed. */
  openInZed(key: WorkspaceKey): Promise<void>;
}

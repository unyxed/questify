import type { Opener } from "../ports/opener";
import type { WorkspaceKey } from "../ports/workspace";

export interface RecordingOpener extends Opener {
  /** Every workspace opened in Zed, in order. */
  readonly opened: readonly WorkspaceKey[];
}

/** An Opener that records calls instead of starting Zed. `failWith` makes it reject (Zed missing). */
export function createRecordingOpener(failWith?: string): RecordingOpener {
  const opened: WorkspaceKey[] = [];
  return {
    opened,
    openInZed(key) {
      if (failWith !== undefined) return Promise.reject(new Error(failWith));
      opened.push(key);
      return Promise.resolve();
    },
  };
}

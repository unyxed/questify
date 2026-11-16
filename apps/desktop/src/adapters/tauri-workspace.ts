import { domain, type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { DistroOf } from "./tauri-test-runner";

interface ChangedPayload {
  readonly course: string;
  readonly lesson: string;
  readonly target: string;
  readonly path: string;
}

/** A refusal from the host (bad path, too large, workspace missing) becomes a typed error. */
async function call<T>(command: string, args: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw new domain.RepoAccessError(
      typeof error === "string" ? error : "the workspace could not be used",
    );
  }
}

/**
 * Core `Workspace` port over the Rust host, which owns the folder, confines every path to it, writes
 * atomically and never overwrites the learner's edits. Several listeners on one workspace share the
 * host watcher, which stops when the last one leaves. A `linux` workspace lives in the distro named
 * for the course (the course override, else the default, ADR 0013).
 */
export function createTauriWorkspace(distroOf?: DistroOf): ports.Workspace {
  const watching = new Map<string, number>();
  const id = (k: ports.WorkspaceKey) => `${k.target}/${k.course}/${k.lesson}`;
  const distroArg = (key: ports.WorkspaceKey): Record<string, unknown> => {
    const distro = distroOf?.(key.course, key.target);
    return distro === undefined ? {} : { distro };
  };
  return {
    ensure: (key) =>
      call<ports.EnsuredWorkspace>("workspace_ensure", { ...key, ...distroArg(key) }),
    read: (key, path) => call<string | null>("workspace_read", { ...key, path, ...distroArg(key) }),
    async write(key, path, text) {
      await call<unknown>("workspace_write", { ...key, path, text, ...distroArg(key) });
    },
    async watch(key, listener) {
      const unlisten = await listen<ChangedPayload>("workspace://changed", (event) => {
        const p = event.payload;
        if (p.course === key.course && p.lesson === key.lesson && p.target === key.target) {
          listener({ path: p.path });
        }
      });
      watching.set(id(key), (watching.get(id(key)) ?? 0) + 1);
      await call<unknown>("workspace_watch", { ...key, ...distroArg(key) });
      let stopped = false;
      return () => {
        if (stopped) return;
        stopped = true;
        unlisten();
        const left = (watching.get(id(key)) ?? 1) - 1;
        if (left > 0) {
          watching.set(id(key), left);
        } else {
          watching.delete(id(key));
          void invoke("workspace_unwatch", { ...key }).catch(() => undefined);
        }
      };
    },
  };
}

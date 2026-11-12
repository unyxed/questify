import { RepoAccessError } from "../domain/errors";
import {
  isSafeCourseFolder,
  isSafeRepoPath,
  REPO_MAX_TEXT_BYTES,
  utf8Length,
} from "../domain/repo-path";
import type { CourseRepo } from "../ports/course-repo";
import type {
  EnsuredWorkspace,
  Workspace,
  WorkspaceChange,
  WorkspaceKey,
} from "../ports/workspace";

export interface InMemoryWorkspace extends Workspace {
  /** The learner's files for a lesson (a test edits these like the learner would). */
  files(key: WorkspaceKey): Map<string, string> | undefined;
  /** An edit made by another program (Zed): changes the file and notifies watchers. */
  editExternally(key: WorkspaceKey, path: string, text: string): void;
}

/** Workspace over a CourseRepo and a map of folders. Same rules as the Rust adapter. */
export function createInMemoryWorkspace(repo: CourseRepo): InMemoryWorkspace {
  const spaces = new Map<string, Map<string, string>>();
  const listeners = new Map<string, Set<(change: WorkspaceChange) => void>>();
  const id = (k: WorkspaceKey) => `${k.target}/${k.course}/${k.lesson}`;
  const sorted = (m: Map<string, string>) => [...m.keys()].sort();
  const notify = (key: WorkspaceKey, path: string) => {
    for (const listener of listeners.get(id(key)) ?? []) listener({ path });
  };

  function space(key: WorkspaceKey): Map<string, string> {
    if (key.target !== "host") {
      throw new RepoAccessError(`the ${key.target} target is not available yet (milestone M2.5)`);
    }
    if (!isSafeCourseFolder(key.course) || !isSafeCourseFolder(key.lesson)) {
      throw new RepoAccessError(`bad workspace key: ${key.course}/${key.lesson}`);
    }
    const found = spaces.get(id(key));
    if (!found) {
      throw new RepoAccessError(
        `the workspace for ${key.course}/${key.lesson} has not been created yet`,
      );
    }
    return found;
  }
  const checkPath = (path: string) => {
    if (path === "" || !isSafeRepoPath(path)) throw new RepoAccessError(`bad path: ${path}`);
  };

  return {
    files: (key) => spaces.get(id(key)),
    editExternally(key, path, text) {
      space(key).set(path, text);
      notify(key, path);
    },
    async ensure(key): Promise<EnsuredWorkspace> {
      if (key.target !== "host") {
        throw new RepoAccessError(`the ${key.target} target is not available yet (milestone M2.5)`);
      }
      if (!isSafeCourseFolder(key.course) || !isSafeCourseFolder(key.lesson)) {
        throw new RepoAccessError(`bad workspace key: ${key.course}/${key.lesson}`);
      }
      const existing = spaces.get(id(key));
      if (existing) return { created: false, files: sorted(existing) };

      if (!(await repo.listCourseFolders()).includes(key.course)) {
        throw new RepoAccessError(`course not found: ${key.course}`);
      }
      const dir = `lessons/${key.lesson}/starter`;
      const names = await repo.listFiles(key.course, dir);
      if (names.length === 0) {
        throw new RepoAccessError(`lesson ${key.course}/${key.lesson} has no starter folder`);
      }
      const copy = new Map<string, string>();
      for (const name of names) {
        const text = await repo.readText(key.course, `${dir}/${name}`);
        if (text === null) throw new RepoAccessError(`starter file vanished: ${name}`);
        copy.set(name, text);
      }
      spaces.set(id(key), copy);
      return { created: true, files: sorted(copy) };
    },
    read(key, path) {
      return new Promise((resolve) => {
        const files = space(key);
        checkPath(path);
        resolve(files.get(path) ?? null);
      });
    },
    write(key, path, text) {
      return new Promise((resolve) => {
        const files = space(key);
        checkPath(path);
        if (utf8Length(text) > REPO_MAX_TEXT_BYTES) {
          throw new RepoAccessError(`file too large: ${path}`);
        }
        files.set(path, text);
        resolve();
        // Like the real watcher, our own write comes back as a change.
        void Promise.resolve().then(() => {
          notify(key, path);
        });
      });
    },
    watch(key, listener) {
      space(key);
      const set = listeners.get(id(key)) ?? new Set();
      set.add(listener);
      listeners.set(id(key), set);
      return Promise.resolve(() => {
        set.delete(listener);
      });
    },
  };
}

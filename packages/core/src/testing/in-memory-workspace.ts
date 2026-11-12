import { RepoAccessError } from "../domain/errors";
import { isSafeCourseFolder } from "../domain/repo-path";
import type { CourseRepo } from "../ports/course-repo";
import type { EnsuredWorkspace, Workspace, WorkspaceKey } from "../ports/workspace";

export interface InMemoryWorkspace extends Workspace {
  /** The learner's files for a lesson (a test edits these like the learner would). */
  files(key: WorkspaceKey): Map<string, string> | undefined;
}

/** Workspace over a CourseRepo and a map of folders. Same rules as the Rust adapter. */
export function createInMemoryWorkspace(repo: CourseRepo): InMemoryWorkspace {
  const spaces = new Map<string, Map<string, string>>();
  const id = (k: WorkspaceKey) => `${k.target}/${k.course}/${k.lesson}`;
  const sorted = (m: Map<string, string>) => [...m.keys()].sort();

  return {
    files: (key) => spaces.get(id(key)),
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
  };
}

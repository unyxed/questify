import { RepoAccessError } from "../domain/errors";
import {
  REPO_MAX_LISTED_FILES,
  REPO_MAX_TEXT_BYTES,
  isSafeCourseFolder,
  isSafeRepoPath,
  utf8Length,
} from "../domain/repo-path";
import type { CourseRepo } from "../ports/course-repo";

/** Runs `fn` so that a throw becomes a rejected promise, like the real (async) adapters. */
function settle<T>(fn: () => T): Promise<T> {
  return new Promise((resolve) => {
    resolve(fn());
  });
}

/**
 * CourseRepo over a map of `"<course>/<path>": text`. Applies the same path and size rules as the
 * real adapters, so tests catch an unsafe call the same way production would.
 */
export function createInMemoryCourseRepo(files: Readonly<Record<string, string>>): CourseRepo {
  // Read lazily, so a test can add files after creating the repo (a course appearing on disk).
  const keys = () => Object.keys(files).sort();

  function check(course: string, path: string): void {
    if (!isSafeCourseFolder(course) || !isSafeRepoPath(path)) {
      throw new RepoAccessError(`path not allowed: ${course}/${path}`);
    }
  }
  const under = (course: string, dir: string): string[] => {
    const prefix = dir === "" ? `${course}/` : `${course}/${dir}/`;
    return keys()
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length));
  };

  return {
    listCourseFolders: () =>
      settle(() =>
        [...new Set(keys().map((k) => k.split("/")[0] ?? ""))].filter(isSafeCourseFolder).sort(),
      ),
    listDirs: (course, dir) =>
      settle(() => {
        check(course, dir);
        const names = under(course, dir)
          .filter((rel) => rel.includes("/"))
          .map((rel) => rel.split("/")[0] ?? "");
        return [...new Set(names)].sort();
      }),
    listFiles: (course, dir) =>
      settle(() => {
        check(course, dir);
        return under(course, dir).slice(0, REPO_MAX_LISTED_FILES);
      }),
    readText: (course, path) =>
      settle(() => {
        check(course, path);
        const text = files[`${course}/${path}`];
        if (text === undefined) return null;
        if (utf8Length(text) > REPO_MAX_TEXT_BYTES) {
          throw new RepoAccessError(`file too large: ${course}/${path}`);
        }
        return text;
      }),
  };
}

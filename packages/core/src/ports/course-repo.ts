/**
 * Read-only access to the course library, as plain files. Adapters (Rust host, Node CLI) only move
 * bytes; parsing and validation live in `core`. Paths are relative to a course folder, use `/`, and
 * must satisfy `isSafeRepoPath`; adapters reject anything else and never leave the course folder.
 */
export interface CourseRepo {
  /** Names of the folders directly inside the library roots, sorted. First root wins on a clash. */
  listCourseFolders(): Promise<readonly string[]>;
  /** Names of the sub-folders directly inside `dir` of a course, sorted. Empty when `dir` is missing. */
  listDirs(course: string, dir: string): Promise<readonly string[]>;
  /** Every file below `dir` (recursive), as paths relative to `dir`, sorted, capped. Empty if missing. */
  listFiles(course: string, dir: string): Promise<readonly string[]>;
  /** The UTF-8 text of a file, or null when it does not exist or is not a file. Rejects if too large. */
  readText(course: string, path: string): Promise<string | null>;
}

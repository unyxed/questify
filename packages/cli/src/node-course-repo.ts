import { promises as fs, type Dirent } from "node:fs";
import path from "node:path";
import { domain, type ports } from "@questify/core";

const { RepoAccessError, REPO_MAX_LISTED_FILES, REPO_MAX_TEXT_BYTES } = domain;
const MAX_DEPTH = 12;

/**
 * CourseRepo over the local file system (used by the CLI). Mirrors the Rust host adapter: paths
 * must be safe relative paths, nothing may resolve outside the course folder (symlinks included),
 * and only UTF-8 text up to 1 MB is returned.
 */
export function createNodeCourseRepo(roots: readonly string[]): ports.CourseRepo {
  const absoluteRoots = roots.map((r) => path.resolve(r));

  async function isDir(p: string): Promise<boolean> {
    return fs.stat(p).then(
      (s) => s.isDirectory(),
      () => false,
    );
  }

  async function courseDir(course: string): Promise<string | null> {
    if (!domain.isSafeCourseFolder(course))
      throw new RepoAccessError(`bad course folder: ${course}`);
    for (const root of absoluteRoots) {
      const candidate = path.join(root, course);
      if (await isDir(candidate)) return candidate;
    }
    return null;
  }

  /** The absolute path of `rel` inside the course, or null if the course does not exist. */
  async function resolveInside(course: string, rel: string): Promise<string | null> {
    if (!domain.isSafeRepoPath(rel)) throw new RepoAccessError(`bad path: ${rel}`);
    const dir = await courseDir(course);
    if (dir === null) return null;
    const full = rel === "" ? dir : path.join(dir, ...rel.split("/"));
    const realDir = await fs.realpath(dir);
    const realFull = await fs.realpath(full).catch(() => null);
    if (realFull !== null && realFull !== realDir && !realFull.startsWith(realDir + path.sep)) {
      throw new RepoAccessError(`path leaves the course folder: ${rel}`);
    }
    return full;
  }

  async function entries(dir: string): Promise<Dirent[]> {
    return fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  }

  return {
    async listCourseFolders() {
      const seen = new Set<string>();
      for (const root of absoluteRoots) {
        for (const e of await entries(root)) {
          if (e.isDirectory() && domain.isSafeCourseFolder(e.name)) seen.add(e.name);
        }
      }
      return [...seen].sort();
    },

    async listDirs(course, dir) {
      const full = await resolveInside(course, dir);
      if (full === null) return [];
      return (await entries(full))
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();
    },

    async listFiles(course, dir) {
      const full = await resolveInside(course, dir);
      if (full === null) return [];
      const out: string[] = [];
      async function walk(current: string, prefix: string, depth: number): Promise<void> {
        if (depth > MAX_DEPTH) return;
        for (const e of await entries(current)) {
          if (out.length >= REPO_MAX_LISTED_FILES) return;
          if (e.isDirectory()) {
            await walk(path.join(current, e.name), `${prefix}${e.name}/`, depth + 1);
          } else if (e.isFile()) out.push(`${prefix}${e.name}`);
        }
      }
      await walk(full, "", 0);
      return out.sort();
    },

    async readText(course, rel) {
      const full = await resolveInside(course, rel);
      if (full === null) return null;
      const stat = await fs.stat(full).catch(() => null);
      if (stat === null || !stat.isFile()) return null;
      if (stat.size > REPO_MAX_TEXT_BYTES) throw new RepoAccessError(`file too large: ${rel}`);
      const bytes = await fs.readFile(full);
      try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        throw new RepoAccessError(`not valid UTF-8 text: ${rel}`);
      }
    },
  };
}

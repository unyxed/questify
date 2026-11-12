import { domain, type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

export interface HostCourseRepo extends ports.CourseRepo {
  /** Sets the library roots from config.toml (`~` allowed); empty means the default location. */
  setRoots(roots: readonly string[]): Promise<void>;
}

/** A refusal from the host (bad path, file too large, not text) becomes a typed RepoAccessError. */
async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw new domain.RepoAccessError(
      typeof error === "string" ? error : "the course library could not be read",
    );
  }
}

/** Core `CourseRepo` port over the Rust host. The host confines every read to the library roots. */
export function createTauriCourseRepo(): HostCourseRepo {
  return {
    async setRoots(roots) {
      await call<unknown>("courses_set_roots", { roots });
    },
    listCourseFolders: () => call<string[]>("courses_list_folders"),
    listDirs: (course, dir) => call<string[]>("courses_list_dirs", { course, dir }),
    listFiles: (course, dir) => call<string[]>("courses_list_files", { course, dir }),
    readText: (course, path) => call<string | null>("courses_read_text", { course, path }),
  };
}

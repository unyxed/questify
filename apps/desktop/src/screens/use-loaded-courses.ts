import type { app } from "@questify/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { LibraryController } from "./library/library-controller";

export type LoadedCourses =
  | { readonly state: "loading" }
  | { readonly state: "ready"; readonly courses: readonly app.LoadedCourse[] };

/**
 * The loaded courses the Home and Stats screens read. Waits for the library folders to be known and
 * reads again whenever the library is reloaded; courses that cannot be loaded are left out.
 */
export function useLoadedCourses(controller: LibraryController): LoadedCourses {
  const version = useSyncExternalStore(controller.subscribe, () => controller.version);
  const [result, setResult] = useState<LoadedCourses>({ state: "loading" });

  useEffect(() => {
    const life = { alive: true };
    void (async () => {
      try {
        await controller.ready;
        const listing = await controller.library.listCourses();
        const loaded = await Promise.all(
          listing
            .filter((c) => c.course !== null)
            .map((c) => controller.library.loadCourse(c.folder).catch(() => null)),
        );
        const courses = loaded.filter((c): c is app.LoadedCourse => c !== null);
        if (life.alive) setResult({ state: "ready", courses });
      } catch {
        if (life.alive) setResult({ state: "ready", courses: [] });
      }
    })();
    return () => {
      life.alive = false;
    };
  }, [controller, version]);

  return result;
}

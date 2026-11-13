import type { app } from "@questify/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { LibraryController } from "../library/library-controller";

export type HomeCourses =
  | { readonly state: "loading" }
  | { readonly state: "ready"; readonly courses: readonly app.LoadedCourse[] };

/**
 * The courses Home needs to pick the next quest. Waits for the library folders to be known and
 * reads again whenever the library is reloaded; courses that cannot be loaded are left out.
 */
export function useHomeCourses(controller: LibraryController): HomeCourses {
  const version = useSyncExternalStore(controller.subscribe, () => controller.version);
  const [result, setResult] = useState<HomeCourses>({ state: "loading" });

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

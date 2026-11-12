import type { app } from "@questify/core";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LibraryController } from "./library-controller";
import type { Details } from "./library-model";

export interface LibraryData {
  readonly status: "loading" | "ready" | "failed";
  readonly error: string;
  readonly listings: readonly app.CourseListing[];
  readonly details: Details;
  /** Reads a course's lessons (once); the screen calls this when a course is expanded. */
  readonly loadDetails: (folder: string) => void;
}

interface Loaded {
  readonly version: number;
  readonly listings: readonly app.CourseListing[];
  readonly error: string;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "unknown error");

/** Reads the course list (again whenever the controller is refreshed) and course details on demand. */
export function useLibrary(controller: LibraryController): LibraryData {
  const version = useSyncExternalStore(controller.subscribe, () => controller.version);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [details, setDetails] = useState<Details>(new Map());
  const requested = useRef(new Set<string>());
  // Bumped on every reload, so a lesson read that started before it cannot overwrite fresh data.
  const generation = useRef(0);

  useEffect(() => {
    const stale = new AbortController();
    void (async () => {
      try {
        await controller.ready;
        const listings = await controller.library.listCourses();
        if (stale.signal.aborted) return;
        requested.current = new Set();
        generation.current += 1;
        setDetails(new Map());
        setLoaded({ version, listings, error: "" });
      } catch (error) {
        if (!stale.signal.aborted) setLoaded({ version, listings: [], error: messageOf(error) });
      }
    })();
    return () => {
      stale.abort();
    };
  }, [controller, version]);

  const loadDetails = useCallback(
    (folder: string) => {
      if (requested.current.has(folder)) return;
      requested.current.add(folder);
      const startedIn = generation.current;
      setDetails((previous) => new Map(previous).set(folder, { state: "loading" }));
      controller.library
        .loadCourse(folder)
        .then(
          (course) => ({ state: "loaded", course }) as const,
          (error: unknown) => ({ state: "failed", message: messageOf(error) }) as const,
        )
        .then((detail) => {
          if (startedIn !== generation.current) return;
          setDetails((previous) => new Map(previous).set(folder, detail));
        })
        .catch(() => undefined);
    },
    [controller],
  );

  const current = loaded?.version === version ? loaded : null;
  return {
    status: current === null ? "loading" : current.error === "" ? "ready" : "failed",
    error: current?.error ?? "",
    listings: current?.listings ?? [],
    details,
    loadDetails,
  };
}

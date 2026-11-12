import type { app } from "@questify/core";
import { useEffect, useState } from "react";
import { QuestFiles } from "./quest-files";
import { QuestRun } from "./quest-run";

export type QuestSetup =
  | { readonly state: "preparing" }
  | {
      readonly state: "ready";
      readonly ref: app.QuestRef;
      readonly files: QuestFiles;
      readonly run: QuestRun;
    }
  | { readonly state: "failed"; readonly message: string };

/**
 * Opens a lesson for work: creates the workspace from the starter (never over the learner's
 * edits), loads the edit files, and watches the folder so a change made in Zed reaches the editor.
 * Everything is torn down (watcher stopped, pending saves cancelled) when the lesson changes or the
 * screen closes.
 */
export function useQuest(
  session: app.LessonSession,
  course: string,
  lesson: app.LoadedLesson | null,
): QuestSetup {
  const [setup, setSetup] = useState<{ key: string; value: QuestSetup } | null>(null);
  const key = lesson === null ? "" : `${course}/${lesson.folder}`;

  useEffect(() => {
    if (lesson === null) return undefined;
    const paths = lesson.lesson?.run?.edit ?? [];
    const ref: app.QuestRef = { course, lesson };
    const files = new QuestFiles({ session, ref, paths });
    const run = new QuestRun({ session, ref, saveAll: () => files.saveAll() });
    const life = { alive: true };
    let unwatch: (() => void) | null = null;

    void (async () => {
      try {
        await session.open(ref);
        await files.load();
        const stop = await session.watch(ref, (change) => {
          void files.onChanged(change.path);
        });
        if (life.alive) unwatch = stop;
        else stop();
        if (life.alive) setSetup({ key, value: { state: "ready", ref, files, run } });
      } catch (error) {
        if (life.alive) {
          setSetup({
            key,
            value: {
              state: "failed",
              message:
                error instanceof Error ? error.message : "The workspace could not be opened.",
            },
          });
        }
      }
    })();

    return () => {
      life.alive = false;
      run.cancel();
      unwatch?.();
      files.dispose();
    };
  }, [session, course, lesson, key]);

  return setup?.key === key ? setup.value : { state: "preparing" };
}

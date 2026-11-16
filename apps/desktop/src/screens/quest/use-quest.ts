import { domain, type app, type ports } from "@questify/core";
import { useEffect, useState } from "react";
import { useServices } from "../../shell/context";
import { QuestFiles } from "./quest-files";
import { QuestRun } from "./quest-run";

export type QuestSetup =
  | { readonly state: "preparing"; readonly note?: string }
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
  progress: app.Progress,
  course: string,
  lesson: app.LoadedLesson | null,
  courseVersion: string | null,
  courseTarget: ports.ExecutionTarget | null = null,
): QuestSetup {
  const { petStore, appConfig, targets } = useServices();
  const [setup, setSetup] = useState<{ key: string; value: QuestSetup } | null>(null);
  const key = lesson === null ? "" : `${course}/${lesson.folder}`;
  // The distro for a `linux` lesson: the course's override, else the default (ADR 0013). Computed
  // in render scope so the effect's dependency list can include it.
  const resolvedTarget =
    lesson === null
      ? "host"
      : domain.resolveTarget(lesson.lesson?.run?.target, courseTarget ?? undefined);
  const distro =
    resolvedTarget === "linux"
      ? (appConfig.state.config.targets.linux.courses?.[course] ??
        appConfig.state.config.targets.linux.distro)
      : undefined;

  useEffect(() => {
    if (lesson === null) return undefined;
    const paths = lesson.lesson?.run?.edit ?? [];
    const ref: app.QuestRef = {
      course,
      lesson,
      courseTarget: courseTarget ?? undefined,
    };
    const files = new QuestFiles({ session, ref, paths });
    const meta = lesson.lesson;
    const progressRef: app.LessonProgressRef | null =
      meta === null || courseVersion === null
        ? null
        : { courseId: course, lessonId: meta.id, courseVersion, baseXp: meta.xp };
    const run = new QuestRun({
      session,
      ref,
      saveAll: () => files.saveAll(),
      record:
        progressRef === null
          ? undefined
          : (kind, report) => progress.recordRun(progressRef, kind, report),
      onEvent: (event) => {
        petStore.dispatch(event);
      },
    });
    const life = { alive: true };
    let unwatch: (() => void) | null = null;

    void (async () => {
      try {
        // A `linux` lesson starts its distro first (inline status, paid once per session); without
        // a configured distro the lesson cannot run at all.
        if (distro !== undefined) {
          if (targets === undefined) {
            throw new Error("The Linux target is not available in this build.");
          }
          setSetup({
            key,
            value: { state: "preparing", note: `Starting Linux (${distro})...` },
          });
          await targets.acquire(distro);
        }
        await session.open(ref);
        if (progressRef !== null) {
          // Best effort: a failed "opened" record must not stop the learner from working.
          progress.lessonOpened(progressRef).catch(() => undefined);
        }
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
      if (distro !== undefined) {
        targets?.release(distro).catch(() => undefined);
      }
    };
  }, [
    session,
    progress,
    petStore,
    appConfig,
    targets,
    course,
    lesson,
    courseVersion,
    courseTarget,
    key,
    distro,
  ]);

  return setup?.key === key ? setup.value : { state: "preparing" };
}

import { domain, type app, type ports } from "@questify/core";
import { ArrowLeft, Play, Send, SquareArrowOutUpRight, Square } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useServices, useShellState } from "../../shell/context";
import type { OpenLesson } from "../../shell/navigation";
import { PaneGrid } from "../../shell/pane-grid";
import { useReduceMotion } from "../../theme/use-reduce-motion";
import type { LibraryController } from "../library/library-controller";
import { EditorPane } from "./editor-pane";
import { InspectorPane } from "./inspector-pane";
import { LessonPane } from "./lesson-pane";
import type { QuestRun, RunState } from "./quest-run";
import { TestsPane } from "./tests-pane";
import { useQuest } from "./use-quest";
import "./quest.css";

type Loaded =
  | { readonly state: "loading" }
  | {
      readonly state: "ready";
      readonly lesson: app.LoadedLesson;
      readonly courseVersion: string | null;
      readonly courseTarget: ports.ExecutionTarget | null;
    }
  | { readonly state: "failed"; readonly message: string };

function Chips({ lesson, target }: { lesson: app.LoadedLesson; target: string }) {
  const l = lesson.lesson;
  if (l === null) return null;
  return (
    <div className="quest-chips">
      {[
        l.kind,
        `difficulty ${String(l.difficulty)}`,
        `${String(l.estimated_minutes)} min`,
        `${String(l.xp)} XP`,
        target,
      ].map((c) => (
        <span key={c} className="chip">
          {c}
        </span>
      ))}
    </div>
  );
}

/** Stable stand-ins while the lesson is still opening (React needs the same snapshot each time). */
const NO_SUBSCRIBE = (): (() => void) => () => undefined;
const IDLE: RunState = { kind: "idle" };

function RunButtons(props: { run: QuestRun | null; onZed: () => void }) {
  const { run, onZed } = props;
  const state = useSyncExternalStore(run?.subscribe ?? NO_SUBSCRIBE, () => run?.state ?? IDLE);
  const running = state.kind === "running";
  const ready = run !== null;
  return (
    <div className="quest-actions" role="toolbar" aria-label="Run actions">
      {running ? (
        <button
          type="button"
          onClick={() => {
            run?.cancel();
          }}
        >
          <Square size={14} strokeWidth={1.8} aria-hidden="true" />
          Cancel
        </button>
      ) : (
        <>
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              void run?.start("run");
            }}
          >
            <Play size={14} strokeWidth={1.8} aria-hidden="true" />
            Run <kbd>Ctrl+Enter</kbd>
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              void run?.start("submit");
            }}
          >
            <Send size={14} strokeWidth={1.8} aria-hidden="true" />
            Submit <kbd>Ctrl+Shift+Enter</kbd>
          </button>
        </>
      )}
      <button type="button" disabled={!ready} onClick={onZed}>
        <SquareArrowOutUpRight size={14} strokeWidth={1.8} aria-hidden="true" />
        Open in Zed <kbd>Ctrl+Shift+Z</kbd>
      </button>
    </div>
  );
}

/**
 * The quest screen: instructions, the built-in editor with a tab per edit file, and the test
 * results. Run (Ctrl+Enter) and submit (Ctrl+Shift+Enter) save first and test what is on disk, so
 * an edit made in Zed counts exactly like one made here.
 */
export function QuestScreen(props: {
  controller: LibraryController;
  open: OpenLesson;
  onBack: () => void;
}) {
  const { controller, open, onBack } = props;
  const { lessonSession, progress, scheduler, toasts } = useServices();
  const { layout, layoutName, settings } = useShellState();
  const reduceMotion = useReduceMotion();
  const [loaded, setLoaded] = useState<{ key: string; value: Loaded } | null>(null);
  const key = `${open.course}/${open.lesson}`;

  useEffect(() => {
    let alive = true;
    Promise.all([
      controller.library.loadLesson(open.course, open.lesson),
      controller.library.courseVersion(open.course),
      controller.library.courseRunTarget(open.course),
    ])
      .then(
        ([lesson, courseVersion, courseTarget]): Loaded => ({
          state: "ready",
          lesson,
          courseVersion,
          courseTarget,
        }),
        (error: unknown): Loaded => ({
          state: "failed",
          message: error instanceof Error ? error.message : "The lesson could not be opened.",
        }),
      )
      .then((value) => {
        if (alive) setLoaded({ key, value });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [controller, open.course, open.lesson, key]);

  const current: Loaded = loaded?.key === key ? loaded.value : { state: "loading" };
  const lesson = current.state === "ready" ? current.lesson : null;
  const courseVersion = current.state === "ready" ? current.courseVersion : null;
  const courseTarget = current.state === "ready" ? current.courseTarget : null;
  const resolvedTarget = domain.resolveTarget(
    lesson?.lesson?.run?.target,
    courseTarget ?? undefined,
  );
  const quest = useQuest(lessonSession, progress, open.course, lesson, courseVersion, courseTarget);
  const ready = quest.state === "ready" ? quest : null;

  const openInZed = useCallback(() => {
    if (ready === null) return;
    ready.files
      .saveAll()
      .then(() => lessonSession.openInZed(ready.ref))
      .catch((error: unknown) => {
        toasts.push({
          severity: "error",
          title: "Could not open Zed",
          message: error instanceof Error ? error.message : "Zed could not be started.",
        });
      });
  }, [ready, lessonSession, toasts]);

  // Quest keys (docs/spec/ui-screens.md). Captured before the editor sees them, so Ctrl+Enter in
  // the editor runs the tests instead of inserting a line.
  useEffect(() => {
    if (ready === null) return undefined;
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      // A dialog or the command bar owns the keyboard while it is open.
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[role="dialog"], [cmdk-root]') != null) return;
      const k = event.key.toLowerCase();
      if (k === "enter") {
        event.preventDefault();
        event.stopPropagation();
        void ready.run.start(event.shiftKey ? "submit" : "run");
      } else if (k === "s" && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        void ready.files.saveAll();
      } else if (k === "z" && event.shiftKey) {
        // In the editor Ctrl+Shift+Z is redo; the button and this key elsewhere open Zed.
        if (target?.closest(".cm-editor") != null) return;
        event.preventDefault();
        event.stopPropagation();
        openInZed();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
    };
  }, [ready, openInZed]);

  const renderView = (id: string): ReactNode | undefined => {
    if (current.state !== "ready") return undefined;
    if (id === "lesson") return <LessonPane lesson={current.lesson} />;
    if (id === "inspector") {
      return (
        <InspectorPane
          questRef={{
            course: open.course,
            lesson: current.lesson,
            courseTarget: courseTarget ?? undefined,
          }}
          courseVersion={courseVersion}
          run={ready?.run ?? null}
        />
      );
    }
    if (ready === null) return undefined;
    if (id === "editor") {
      return (
        <EditorPane
          files={ready.files}
          vim={settings.editor.vim}
          animatedCaret={settings.editor.animatedCaret && !reduceMotion}
          scheduler={scheduler}
        />
      );
    }
    if (id === "tests") return <TestsPane run={ready.run} />;
    return undefined;
  };

  return (
    <div className="quest">
      <header className="quest-header">
        <button type="button" className="back" onClick={onBack} aria-label="Back to the library">
          <ArrowLeft size={15} strokeWidth={1.8} />
          Library
        </button>
        <span className="quest-path">{open.course}</span>
        <h1>
          {current.state === "ready" ? (current.lesson.lesson?.title ?? open.lesson) : open.lesson}
        </h1>
        {current.state === "ready" ? (
          <Chips lesson={current.lesson} target={resolvedTarget} />
        ) : null}
        {current.state === "ready" ? (
          <RunButtons run={ready?.run ?? null} onZed={openInZed} />
        ) : null}
      </header>
      {current.state === "failed" || quest.state === "failed" ? (
        <div className="pane quest-error" role="alert">
          <h2>This lesson could not be opened</h2>
          <p>
            {current.state === "failed"
              ? current.message
              : quest.state === "failed"
                ? quest.message
                : ""}
          </p>
          <button type="button" onClick={onBack}>
            Back to the library
          </button>
        </div>
      ) : quest.state === "preparing" && quest.note !== undefined ? (
        <div className="pane" role="status">
          <p>{quest.note}</p>
        </div>
      ) : (
        <div className="quest-body">
          <PaneGrid layoutName={layoutName} root={layout.root} renderView={renderView} />
        </div>
      )}
    </div>
  );
}

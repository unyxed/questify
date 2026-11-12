import type { app } from "@questify/core";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useShellState } from "../../shell/context";
import { PaneGrid } from "../../shell/pane-grid";
import type { OpenLesson } from "../../shell/navigation";
import type { LibraryController } from "../library/library-controller";
import "./quest.css";

type Loaded =
  | { readonly state: "loading" }
  | { readonly state: "ready"; readonly lesson: app.LoadedLesson }
  | { readonly state: "failed"; readonly message: string };

function Chips({ lesson }: { lesson: app.LoadedLesson }) {
  const l = lesson.lesson;
  if (l === null) return null;
  return (
    <div className="quest-chips">
      {[
        l.kind,
        `difficulty ${String(l.difficulty)}`,
        `${String(l.estimated_minutes)} min`,
        `${String(l.xp)} XP`,
      ].map((c) => (
        <span key={c} className="chip">
          {c}
        </span>
      ))}
    </div>
  );
}

/**
 * The quest screen, as a placeholder until M2.4: it opens the lesson, shows its instructions in
 * the lesson pane, and keeps the editor and tests panes as labelled placeholders.
 */
export function QuestScreen(props: {
  controller: LibraryController;
  open: OpenLesson;
  onBack: () => void;
}) {
  const { controller, open, onBack } = props;
  const { layout, layoutName } = useShellState();
  const [loaded, setLoaded] = useState<{ key: string; value: Loaded } | null>(null);
  const key = `${open.course}/${open.lesson}`;

  useEffect(() => {
    let alive = true;
    controller.library
      .loadLesson(open.course, open.lesson)
      .then(
        (lesson): Loaded => ({ state: "ready", lesson }),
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

  const renderView = (id: string): ReactNode | undefined => {
    if (id !== "lesson" || current.state !== "ready") return undefined;
    const l = current.lesson;
    return (
      <section className="view lesson-view" aria-label="Lesson">
        <h2 className="view-title">{l.lesson?.title ?? l.folder}</h2>
        {l.lesson === null ? null : <p className="view-blurb">{l.lesson.concept}</p>}
        <pre className="readme">{l.readme ?? "This lesson has no README.md yet."}</pre>
      </section>
    );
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
        {current.state === "ready" ? <Chips lesson={current.lesson} /> : null}
      </header>
      {current.state === "failed" ? (
        <div className="pane quest-error" role="alert">
          <h2>This lesson could not be opened</h2>
          <p>{current.message}</p>
          <button type="button" onClick={onBack}>
            Back to the library
          </button>
        </div>
      ) : (
        <div className="quest-body">
          <PaneGrid layoutName={layoutName} root={layout.root} renderView={renderView} />
        </div>
      )}
    </div>
  );
}

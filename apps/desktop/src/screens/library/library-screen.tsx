import { BookOpen, ChevronRight, Circle, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { LibraryController } from "./library-controller";
import {
  buildRows,
  initialState,
  reduce,
  type Action,
  type CourseRow,
  type LessonRow,
  type LibraryState,
  type Row,
} from "./library-model";
import { useLibrary } from "./use-library";
import "./library.css";

const DEFAULT_ROOT = "~/questify/courses";

const KEYS: Record<string, "up" | "down" | "left" | "right" | "home" | "end"> = {
  ArrowDown: "down",
  ArrowUp: "up",
  ArrowRight: "right",
  ArrowLeft: "left",
  Home: "home",
  End: "end",
};

function Chip(props: { children: string }) {
  return <span className="chip">{props.children}</span>;
}

function Problems({ items }: { items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="problems">
      {items.map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  );
}

function AttentionChip() {
  return (
    <span className="chip chip-problem">
      <TriangleAlert size={12} strokeWidth={1.8} aria-hidden="true" />
      Needs attention
    </span>
  );
}

function CourseLine({ row }: { row: CourseRow }) {
  return (
    <>
      <ChevronRight className="chevron" size={15} strokeWidth={1.8} aria-hidden="true" />
      <BookOpen className="row-icon" size={16} strokeWidth={1.6} aria-hidden="true" />
      <div className="row-main">
        <div className="row-title">{row.title}</div>
        {row.subtitle !== "" && row.status === "ready" ? (
          <div className="row-subtitle">{row.subtitle}</div>
        ) : null}
        <Problems items={row.problems} />
      </div>
      <div className="row-meta">
        {row.meta.map((m) => (
          <Chip key={m}>{m}</Chip>
        ))}
        {row.status === "problems" ? <AttentionChip /> : null}
      </div>
    </>
  );
}

function LessonLine({ row }: { row: LessonRow }) {
  return (
    <>
      <span className="chevron-space" />
      <div className="row-main">
        <div className="row-title">{row.title}</div>
        <Problems items={row.problems} />
      </div>
      <div className="row-meta">
        {row.meta.map((m) => (
          <Chip key={m}>{m}</Chip>
        ))}
        {row.status === "problems" ? (
          <AttentionChip />
        ) : (
          <span className="chip chip-status">
            <Circle size={11} strokeWidth={1.8} aria-hidden="true" />
            Not started
          </span>
        )}
      </div>
    </>
  );
}

/**
 * Courses and lessons as one keyboard-driven tree. Arrow keys move, Right/Left open and close a
 * course, Enter or Space opens a lesson (or toggles a course), `R` reloads. Opening a lesson hands
 * over to the quest screen via `onOpenLesson`. The shell keeps this screen mounted while another
 * screen shows (`active` false), so coming back finds the same place.
 */
export function LibraryScreen(props: {
  controller: LibraryController;
  onOpenLesson: (course: string, lesson: string) => void;
  active?: boolean;
}) {
  const { controller, onOpenLesson, active = true } = props;
  const data = useLibrary(controller);
  const [state, setState] = useState<LibraryState>(initialState);
  const treeRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  const rows = useMemo(
    () => buildRows(data.listings, data.details, state),
    [data.listings, data.details, state],
  );
  // After a reload the focused row may be gone; then nothing is focused until the next arrow key.
  const activeKey =
    state.activeKey !== null && rows.some((r) => r.key === state.activeKey)
      ? state.activeKey
      : null;
  const current: LibraryState = { ...state, activeKey };

  // Keyboard works as soon as the screen opens or comes back.
  useEffect(() => {
    if (active) (treeRef.current ?? sectionRef.current)?.focus();
  }, [active, data.status]);

  // Every open course has its lessons read, also after a reload cleared them.
  const { status, listings, details, loadDetails } = data;
  useEffect(() => {
    if (status !== "ready") return;
    for (const folder of state.expanded) {
      if (listings.some((l) => l.folder === folder) && !details.has(folder)) loadDetails(folder);
    }
  }, [status, listings, details, loadDetails, state.expanded]);

  function apply(action: Action): void {
    setState(reduce(current, rows, action));
  }

  function activate(row: Row | undefined): void {
    if (row === undefined) return;
    if (row.kind === "course") apply({ type: "toggle" });
    else if (row.kind === "lesson" && row.openable) onOpenLesson(row.course, row.folder);
  }

  function onTreeKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const action = KEYS[event.key];
    if (action !== undefined) {
      event.preventDefault();
      apply({ type: action });
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(rows.find((r) => r.key === activeKey));
    }
  }

  // `R` works from the whole screen, also when the library is empty and there is no tree.
  function onSectionKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (event.key.toLowerCase() === "r" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      controller.refresh();
    }
  }

  function onRowClick(row: Row): void {
    if (row.kind === "message") return;
    const selected = reduce(current, rows, { type: "select", key: row.key });
    setState(row.kind === "course" ? reduce(selected, rows, { type: "toggle" }) : selected);
  }

  const roots = controller.roots.length > 0 ? controller.roots.join(", ") : DEFAULT_ROOT;

  return (
    <section
      ref={sectionRef}
      className="library pane"
      aria-label="Library"
      tabIndex={-1}
      onKeyDown={onSectionKeyDown}
    >
      <header className="library-header">
        <h1>Library</h1>
        <span className="library-count">
          {data.status === "ready" ? `${String(data.listings.length)} courses` : ""}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Reload the library"
          title="Reload (R)"
          onClick={() => {
            controller.refresh();
          }}
        >
          <RefreshCw size={15} strokeWidth={1.7} />
        </button>
      </header>

      {data.status === "loading" ? (
        <div className="library-skeleton" aria-busy="true" aria-label="Reading the library">
          <div />
          <div />
          <div />
        </div>
      ) : null}

      {data.status === "failed" ? (
        <div className="library-empty" role="alert">
          <h2>The library could not be read</h2>
          <p>{data.error}</p>
          <p className="hint">Press R to try again.</p>
        </div>
      ) : null}

      {data.status === "ready" && data.listings.length === 0 ? (
        <div className="library-empty">
          <h2>No courses yet</h2>
          <p>
            Put course folders in <code>{roots}</code>. A course folder contains a{" "}
            <code>course.toml</code>.
          </p>
          <p className="hint">Press R to read the folder again.</p>
        </div>
      ) : null}

      {data.status === "ready" && data.listings.length > 0 ? (
        <div
          ref={treeRef}
          className="tree"
          role="tree"
          aria-label="Courses"
          tabIndex={0}
          aria-activedescendant={activeKey ?? undefined}
          onKeyDown={onTreeKeyDown}
        >
          {rows.map((row) =>
            row.kind === "message" ? (
              <div key={row.key} className="row row-message" role="group">
                {row.text}
              </div>
            ) : (
              <div
                key={row.key}
                id={row.key}
                role="treeitem"
                aria-level={row.kind === "course" ? 1 : 2}
                aria-expanded={row.kind === "course" ? row.expanded : undefined}
                aria-selected={activeKey === row.key}
                data-active={activeKey === row.key}
                data-kind={row.kind}
                data-expanded={row.kind === "course" ? row.expanded : undefined}
                data-problems={row.status === "problems"}
                className="row"
                onClick={() => {
                  onRowClick(row);
                }}
                onDoubleClick={() => {
                  if (row.kind === "lesson") activate(row);
                }}
              >
                {row.kind === "course" ? <CourseLine row={row} /> : <LessonLine row={row} />}
              </div>
            ),
          )}
        </div>
      ) : null}

      <footer className="library-keys">
        <kbd>↑</kbd>
        <kbd>↓</kbd> move <kbd>→</kbd> open course <kbd>Enter</kbd> start lesson <kbd>R</kbd> reload
      </footer>
    </section>
  );
}

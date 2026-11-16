import { domain, type app } from "@questify/core";

/** What the Library knows about a course's lessons: they are read when the course is opened. */
export type DetailState =
  | { readonly state: "loading" }
  | { readonly state: "loaded"; readonly course: app.LoadedCourse }
  | { readonly state: "failed"; readonly message: string };

export type Details = ReadonlyMap<string, DetailState>;

export interface LibraryState {
  /** Folder names of the expanded courses. */
  readonly expanded: ReadonlySet<string>;
  /** Key of the row that has keyboard focus, or null. */
  readonly activeKey: string | null;
}

export const initialState = (): LibraryState => ({ expanded: new Set(), activeKey: null });

export type Status = "ready" | "problems";

export interface CourseRow {
  readonly kind: "course";
  readonly key: string;
  readonly folder: string;
  readonly title: string;
  readonly subtitle: string;
  readonly meta: readonly string[];
  readonly status: Status;
  readonly problemCount: number;
  readonly problems: readonly string[];
  readonly expanded: boolean;
  readonly lessonCount: number;
}

export interface LessonRow {
  readonly kind: "lesson";
  readonly key: string;
  readonly course: string;
  readonly folder: string;
  readonly title: string;
  readonly meta: readonly string[];
  readonly status: Status;
  readonly problems: readonly string[];
  /** False when lesson.toml could not be read: such a lesson cannot be started. */
  readonly openable: boolean;
}

/** A non-selectable line under a course: "Reading lessons..." or an error. */
export interface MessageRow {
  readonly kind: "message";
  readonly key: string;
  readonly text: string;
}

export type Row = CourseRow | LessonRow | MessageRow;

const plural = (n: number, word: string) => `${String(n)} ${word}${n === 1 ? "" : "s"}`;

function lessonRows(course: app.LoadedCourse): LessonRow[] {
  return course.lessons.map((l) => {
    const problems = l.problems.map(domain.describeProblem);
    const target = domain.resolveTarget(l.lesson?.run?.target, course.course.run?.target);
    return {
      kind: "lesson",
      key: `lesson:${course.folder}/${l.folder}`,
      course: course.folder,
      folder: l.folder,
      title: l.lesson?.title ?? l.folder,
      meta:
        l.lesson === null
          ? []
          : [
              l.lesson.kind,
              `difficulty ${String(l.lesson.difficulty)}`,
              `${String(l.lesson.estimated_minutes)} min`,
              `${String(l.lesson.xp)} XP`,
              target,
            ],
      status: problems.length > 0 ? "problems" : "ready",
      openable: l.lesson !== null,
      problems,
    };
  });
}

/** The flat, ordered list of rows the Library shows: courses, with lessons under expanded ones. */
export function buildRows(
  listings: readonly app.CourseListing[],
  details: Details,
  state: LibraryState,
): Row[] {
  const rows: Row[] = [];
  for (const listing of listings) {
    const detail = details.get(listing.folder);
    const loaded = detail?.state === "loaded" ? detail.course : null;
    const allProblems = (loaded?.problems ?? listing.problems).map(domain.describeProblem);
    // The course line lists only course-level problems; each lesson row lists its own.
    const problems = (loaded?.problems ?? listing.problems)
      .filter((p) => loaded === null || !p.file.startsWith("lessons/"))
      .map(domain.describeProblem);
    const course = listing.course;
    const expanded = state.expanded.has(listing.folder);
    rows.push({
      kind: "course",
      key: `course:${listing.folder}`,
      folder: listing.folder,
      title: course?.title ?? listing.folder,
      subtitle: course?.summary ?? problems[0] ?? "",
      meta:
        course === null
          ? []
          : [
              `v${course.version}`,
              ...(course.language === undefined ? [] : [course.language]),
              plural(listing.lessonCount, "lesson"),
            ],
      status: allProblems.length > 0 ? "problems" : "ready",
      problemCount: allProblems.length,
      problems,
      expanded,
      lessonCount: listing.lessonCount,
    });
    if (!expanded || course === null) continue;
    if (detail === undefined || detail.state === "loading") {
      rows.push({ kind: "message", key: `message:${listing.folder}`, text: "Reading lessons..." });
    } else if (detail.state === "failed") {
      rows.push({
        kind: "message",
        key: `message:${listing.folder}`,
        text: `Could not read the lessons: ${detail.message}`,
      });
    } else {
      rows.push(...lessonRows(detail.course));
    }
  }
  return rows;
}

export type Action =
  | { readonly type: "up" | "down" | "home" | "end" | "left" | "right" | "toggle" }
  | { readonly type: "select"; readonly key: string };

/** Keyboard navigation over the rows. Pure: the screen turns key presses into these actions. */
export function reduce(state: LibraryState, rows: readonly Row[], action: Action): LibraryState {
  const selectable = rows.filter((r) => r.kind !== "message");
  if (selectable.length === 0) return state;
  const index = selectable.findIndex((r) => r.key === state.activeKey);
  const at = (i: number): LibraryState => ({
    ...state,
    activeKey: selectable[Math.min(Math.max(i, 0), selectable.length - 1)]?.key ?? null,
  });
  const active = index >= 0 ? selectable[index] : undefined;
  const withExpanded = (folder: string, open: boolean): ReadonlySet<string> => {
    const next = new Set(state.expanded);
    if (open) next.add(folder);
    else next.delete(folder);
    return next;
  };

  switch (action.type) {
    case "select":
      return { ...state, activeKey: action.key };
    case "down":
      return at(index < 0 ? 0 : index + 1);
    case "up":
      return at(index < 0 ? 0 : index - 1);
    case "home":
      return at(0);
    case "end":
      return at(selectable.length - 1);
    case "right":
      if (active?.kind === "course") {
        return active.expanded
          ? at(index + 1)
          : { ...state, expanded: withExpanded(active.folder, true) };
      }
      return state;
    case "left":
      if (active?.kind === "lesson") return { ...state, activeKey: `course:${active.course}` };
      if (active?.kind === "course" && active.expanded) {
        return { ...state, expanded: withExpanded(active.folder, false) };
      }
      return state;
    case "toggle":
      return active?.kind === "course"
        ? { ...state, expanded: withExpanded(active.folder, !active.expanded) }
        : state;
  }
}

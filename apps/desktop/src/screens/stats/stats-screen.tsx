import { app } from "@questify/core";
import { BookOpen } from "lucide-react";
import { useMemo } from "react";
import { useProgress } from "../../shell/context";
import { useLoadedCourses } from "../use-loaded-courses";
import type { LibraryController } from "../library/library-controller";
import "./stats.css";

function Card(props: { label: string; value: string; note?: string }) {
  return (
    <div className="stat-card">
      <dt>{props.label}</dt>
      <dd>{props.value}</dd>
      {props.note === undefined ? null : <span className="stat-note">{props.note}</span>}
    </div>
  );
}

function reasons(w: app.WeakLesson): string {
  const parts: string[] = [];
  if (w.failedSubmits > 0) {
    parts.push(`${String(w.failedSubmits)} failed ${w.failedSubmits === 1 ? "submit" : "submits"}`);
  }
  if (w.hintsUsed > 0) parts.push(`${String(w.hintsUsed)} ${w.hintsUsed === 1 ? "hint" : "hints"}`);
  if (w.revealed) parts.push("solution revealed");
  return parts.join(", ");
}

/**
 * Totals, streaks, per-course progress and the lessons that took the most effort. Everything is
 * computed from the event log and the library, so it is the same after a restart.
 */
export function StatsScreen(props: {
  controller: LibraryController;
  onOpenLesson: (course: string, lesson: string) => void;
}) {
  const { controller, onOpenLesson } = props;
  const snapshot = useProgress();
  const courses = useLoadedCourses(controller);
  const stats = useMemo(
    () => app.computeStats(courses.state === "ready" ? courses.courses : [], snapshot),
    [courses, snapshot],
  );
  const { totals } = stats;

  return (
    <section className="stats" aria-label="Stats">
      <h1 className="stats-title">Stats</h1>

      <dl className="stat-cards">
        <Card label="Level" value={`Lv ${String(totals.level)}`} note={`${String(totals.xp)} XP`} />
        <Card
          label="Lessons completed"
          value={String(totals.lessonsCompleted)}
          note={
            courses.state === "loading"
              ? "reading the library…"
              : totals.lessonsCompleted <= totals.lessonsInLibrary
                ? `of ${String(totals.lessonsInLibrary)} in the library`
                : `${String(totals.lessonsInLibrary)} in the library now`
          }
        />
        <Card
          label="Streak"
          value={`${String(stats.streak.current)} ${stats.streak.current === 1 ? "day" : "days"}`}
          note={`best ${String(stats.streak.longest)} · ${String(stats.streak.freezesLeft)} rest ${stats.streak.freezesLeft === 1 ? "day" : "days"} left`}
        />
        <Card label="Active days" value={String(totals.activeDays)} />
        <Card
          label="Submits"
          value={String(totals.attempts)}
          note={`${String(totals.failedSubmits)} failed before a pass`}
        />
        <Card
          label="Hints used"
          value={String(totals.hintsUsed)}
          note={`${String(totals.solutionsRevealed)} solutions revealed`}
        />
      </dl>

      <section className="stats-block" aria-label="Courses">
        <h2>
          <BookOpen size={14} strokeWidth={1.6} aria-hidden="true" /> Courses
        </h2>
        {courses.state === "loading" ? (
          <p className="stats-muted">Reading the library…</p>
        ) : stats.courses.length === 0 ? (
          <p className="stats-muted">No courses yet. Add one to your library folder.</p>
        ) : (
          <ul className="course-rows">
            {stats.courses.map((c) => {
              // Never show 100% for an unfinished course (199 of 200 must not read as complete).
              const percent =
                c.completed === c.total
                  ? Math.round(c.fraction * 100)
                  : Math.floor(c.fraction * 100);
              return (
                <li key={c.folder} className="course-row">
                  <div className="course-row-head">
                    <span className="course-row-title">{c.title}</span>
                    <span className="stats-muted">
                      {c.completed} of {c.total} lessons · {c.xpEarned} XP
                    </span>
                  </div>
                  <div
                    className="bar"
                    role="progressbar"
                    aria-label={`${c.title} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                  >
                    <div className="bar-fill" style={{ width: `${String(percent)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="stats-block" aria-label="Weakest lessons">
        <h2>Hardest lessons</h2>
        {stats.weakest.length === 0 ? (
          <p className="stats-muted">Nothing has been hard yet.</p>
        ) : (
          <ol className="weak-rows">
            {stats.weakest.map((w) => (
              <li key={`${w.courseFolder}/${w.lessonFolder}`}>
                <button
                  type="button"
                  className="weak-row"
                  onClick={() => {
                    onOpenLesson(w.courseFolder, w.lessonFolder);
                  }}
                >
                  <span className="course-row-title">{w.title}</span>
                  <span className="stats-muted">
                    {w.courseTitle} · {reasons(w)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </section>
  );
}

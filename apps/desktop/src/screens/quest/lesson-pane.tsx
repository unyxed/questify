import type { app } from "@questify/core";
import Markdown from "react-markdown";
import type { Components } from "react-markdown";

/**
 * Links and images in a lesson are shown as text: this is a native window with no browsing and no
 * remote content (strict CSP), and a course must not be able to navigate the app away. Sources are
 * pointers shown in the inspector, not clickable links.
 */
const components: Components = {
  a: ({ children, href }) => (
    <span className="md-link" title={href}>
      {children}
    </span>
  ),
  img: ({ alt }) => (
    <span className="md-image">{alt === undefined || alt === "" ? "image" : alt}</span>
  ),
};

export function LessonPane({ lesson }: { lesson: app.LoadedLesson }) {
  const meta = lesson.lesson;
  return (
    <section className="view lesson-view" aria-label="Lesson">
      <h2 className="view-title">{meta?.title ?? lesson.folder}</h2>
      {meta === null ? null : <p className="view-blurb">{meta.concept}</p>}
      <div className="readme markdown">
        {lesson.readme === null ? (
          <p>This lesson has no README.md yet.</p>
        ) : (
          <Markdown components={components}>{lesson.readme}</Markdown>
        )}
      </div>
    </section>
  );
}

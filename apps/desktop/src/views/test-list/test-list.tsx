import type { domain } from "@questify/core";
import { Check, Minus, TriangleAlert, X } from "lucide-react";
import { type CSSProperties, useEffect, useState } from "react";
import "./test-list.css";

export type SubmitOrRun = "run" | "submit";

export interface TestListProps {
  readonly report: domain.TestReport;
  /** `submit` runs hidden tests too, so output that could reveal them is never shown. */
  readonly kind: SubmitOrRun;
  /** Whether to cascade test rows sequentially (defaults to true; instant under reduceMotion). */
  readonly cascade?: boolean;
  /** Override for reduceMotion (defaults to detecting document reduceMotion). */
  readonly reduceMotion?: boolean;
}

const OUTCOME = {
  passed: { label: "passed", Icon: Check },
  failed: { label: "failed", Icon: X },
  error: { label: "error", Icon: TriangleAlert },
  skipped: { label: "skipped", Icon: Minus },
} as const;

const STATUS_TEXT: Record<domain.ReportStatus, string> = {
  passed: "All tests passed",
  failed: "Some tests failed",
  error: "The tests hit an error",
  timeout: "The tests took too long and were stopped",
  crashed: "The tests could not finish",
};

function title(report: domain.TestReport): string {
  const total = report.tests.length;
  if (report.status === "passed") return `All ${String(total)} tests passed`;
  if (report.status === "failed") {
    const bad = report.tests.filter((t) => t.outcome === "failed" || t.outcome === "error").length;
    return `${String(bad)} of ${String(total)} tests failed`;
  }
  return STATUS_TEXT[report.status];
}

/** What a hidden test may show: only that it passed or failed, never its name or message. */
const HIDDEN_FAILURE = "A hidden test failed. Check the cases the instructions describe.";

/**
 * Per-test rows (visible tests by name, hidden ones as `hidden test N`), the first failure, and a
 * collapsible output tail. Every state has an icon and a word, never color alone.
 */
export function TestList({ report, kind, cascade = true, reduceMotion }: TestListProps) {
  const isReduced =
    reduceMotion ??
    (typeof document !== "undefined" &&
      document.documentElement.dataset["reduceMotion"] === "true");

  const [skipped, setSkipped] = useState(!cascade || isReduced);

  const skipCascade = () => {
    setSkipped(true);
  };

  useEffect(() => {
    if (skipped) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " " || event.key === "Escape") {
        setSkipped(true);
      }
    };
    window.addEventListener("keydown", onKey, { once: true });
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [skipped]);

  const rows = report.tests.map((t, i) => {
    const hidden = t.visibility === "hidden";
    const number = report.tests.slice(0, i + 1).filter((x) => x.visibility === "hidden").length;
    return { ...t, shown: hidden ? `hidden test ${String(number)}` : t.name, hidden };
  });
  const firstBad = rows.find((r) => r.outcome === "failed" || r.outcome === "error");
  const hasHidden = rows.some((r) => r.hidden);
  // Test output can quote hidden test source, so only a run (visible tests) ever shows it.
  const showOutput = kind === "run";
  const outputText = [report.stdoutTail, report.stderrTail]
    .filter((s) => s.trim() !== "")
    .join("\n");

  const isCascading = !skipped;

  return (
    <div
      className="test-list"
      data-status={report.status}
      data-cascading={isCascading ? "true" : "false"}
      data-skipped={skipped ? "true" : "false"}
      onClick={skipCascade}
      role="region"
      aria-label="Test results"
    >
      <p className="test-summary" role="status">
        {title(report)}
        {report.truncated ? " (long output was cut)" : ""}
      </p>
      <ul className="test-rows" aria-label="Test results">
        {rows.map((r, i) => {
          const { label, Icon } = OUTCOME[r.outcome];
          const delayStyle = isCascading
            ? ({ "--cascade-delay": `${String(i * 40)}ms` } as CSSProperties)
            : undefined;
          return (
            <li
              key={r.id + String(r.hidden)}
              className="test-row"
              data-outcome={r.outcome}
              style={delayStyle}
            >
              <Icon size={14} strokeWidth={2} aria-hidden="true" />
              <span className="test-outcome">{label}</span>
              <span className="test-name">{r.shown}</span>
              {r.hidden ? null : <span className="test-time">{String(r.durationMs)} ms</span>}
            </li>
          );
        })}
      </ul>
      {firstBad === undefined ? null : (
        <div className="test-failure">
          <h3>First failure: {firstBad.shown}</h3>
          <pre>
            {firstBad.hidden ? HIDDEN_FAILURE : firstBad.message || "No message was given."}
          </pre>
        </div>
      )}
      {report.tests.length === 0 && report.status !== "passed" ? (
        <p className="test-note">No tests ran.</p>
      ) : null}
      {showOutput && outputText !== "" ? (
        <details className="test-output">
          <summary>Output</summary>
          <pre>{outputText}</pre>
        </details>
      ) : null}
      {kind === "submit" && hasHidden && report.status !== "passed" ? (
        <p className="test-note">
          Output is not shown for a submit. Run the tests (Ctrl+Enter) to see it.
        </p>
      ) : null}
    </div>
  );
}

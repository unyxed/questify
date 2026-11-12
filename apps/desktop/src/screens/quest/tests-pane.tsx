import { useSyncExternalStore } from "react";
import { TestList } from "../../views/test-list/test-list";
import type { QuestRun } from "./quest-run";

/** The tests pane: idle hint, a cancellable running state, the report, or why a run could not start. */
export function TestsPane({ run }: { run: QuestRun }) {
  const state = useSyncExternalStore(run.subscribe, () => run.state);
  return (
    <section className="view tests-view" aria-label="Tests" aria-busy={state.kind === "running"}>
      <h2 className="view-title">Tests</h2>
      {state.kind === "idle" ? (
        <p className="view-blurb">
          Press <kbd>Ctrl</kbd> <kbd>Enter</kbd> to run the tests, <kbd>Ctrl</kbd> <kbd>Shift</kbd>{" "}
          <kbd>Enter</kbd> to submit.
        </p>
      ) : null}
      {state.kind === "running" ? (
        <div className="test-running" role="status">
          <p>{state.run === "submit" ? "Submitting…" : "Running the tests…"}</p>
          <button
            type="button"
            onClick={() => {
              run.cancel();
            }}
          >
            Cancel
          </button>
        </div>
      ) : null}
      {state.kind === "cancelled" ? <p role="status">The run was cancelled.</p> : null}
      {state.kind === "failed" ? (
        <p className="test-error" role="alert">
          The tests could not be run: {state.message}
        </p>
      ) : null}
      {state.kind === "done" ? (
        <>
          <TestList report={state.report} kind={state.run} />
          {state.run === "submit" && state.report.status === "passed" ? (
            <p className="test-note">
              Every test passes. Your XP and progress are recorded once progress tracking arrives
              (milestone M3).
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

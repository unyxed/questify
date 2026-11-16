import { domain } from "@questify/core";
import { useMemo, useSyncExternalStore } from "react";
import { useProgress, useServices } from "../../shell/context";
import { useReduceMotion } from "../../theme/use-reduce-motion";
import { RewardSequenceCard } from "../../views/reward-sequence/reward-sequence-card";
import { TestList } from "../../views/test-list/test-list";
import type { QuestRun, RunState } from "./quest-run";

/** The tests pane: idle hint, a cancellable running state, the report, or why a run could not start. */
export function TestsPane({ run }: { run: QuestRun }) {
  const state = useSyncExternalStore(run.subscribe, () => run.state);
  const { scheduler } = useServices();
  const progressSnapshot = useProgress();
  const reduceMotion = useReduceMotion();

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
          <ResultNote
            state={state}
            scheduler={scheduler}
            progressSnapshot={progressSnapshot}
            reduceMotion={reduceMotion}
          />
        </>
      ) : null}
    </section>
  );
}

type Done = Extract<RunState, { kind: "done" }>;

/** What a finished run did to progress: the award, a level-up, or why nothing was saved. */
function ResultNote({
  state,
  scheduler,
  progressSnapshot,
  reduceMotion,
}: {
  state: Done;
  scheduler: ReturnType<typeof useServices>["scheduler"];
  progressSnapshot: domain.ProgressSnapshot;
  reduceMotion: boolean;
}) {
  const { outcome, progressError } = state;
  const xp = progressSnapshot.xp;
  const award = outcome?.award ?? null;

  // The plan is a dependency of the reward sequence: building it during render restarted the whole
  // XP/level animation on every progress update.
  const plan = useMemo(
    () =>
      award === null
        ? null
        : domain.computeRewardPlan({
            xpBefore: Math.max(0, xp - award.awarded),
            awardXp: award.awarded,
          }),
    [award, xp],
  );

  if (progressError !== null) {
    return (
      <p className="test-error" role="alert">
        Your progress could not be saved: {progressError}
      </p>
    );
  }
  if (state.run !== "submit" || state.report.status !== "passed") return null;
  if (outcome === null) {
    return (
      <p className="test-note">
        Every test passes. Progress is not tracked for this lesson (its course version or details
        could not be read).
      </p>
    );
  }
  if (outcome.alreadyCompleted) {
    return (
      <p className="test-note" role="status">
        Every test passes. You already completed this lesson, so there is no new XP.
      </p>
    );
  }
  if (outcome.award === null || plan === null) {
    return <p className="test-note">Every test passes.</p>;
  }

  return (
    <div className="test-award-container">
      <RewardSequenceCard plan={plan} scheduler={scheduler} reduceMotion={reduceMotion} />
      <p className="test-note test-award sr-only" role="status">
        Lesson complete: <strong>+{outcome.award.awarded} XP</strong>
        {outcome.levelUp ? <> · Level {outcome.levelAfter}!</> : null}
      </p>
    </div>
  );
}

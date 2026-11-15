import { domain, type app } from "@questify/core";

export type RunState =
  | { readonly kind: "idle" }
  | { readonly kind: "running"; readonly run: app.RunKind }
  | {
      readonly kind: "done";
      readonly run: app.RunKind;
      readonly report: domain.TestReport;
      /** What the run changed in progress; null when nothing is tracked (or saving it failed). */
      readonly outcome: app.RunOutcome | null;
      /** Why progress could not be saved, if it could not. The test results are still shown. */
      readonly progressError: string | null;
    }
  | { readonly kind: "cancelled"; readonly run: app.RunKind }
  | { readonly kind: "failed"; readonly run: app.RunKind; readonly message: string };

export interface QuestRunDeps {
  readonly session: app.LessonSession;
  readonly ref: app.QuestRef;
  /**
   * Writes unsaved edits to the workspace (a run always tests what is on disk) and returns the
   * files that could not be written because they conflict with an outside edit.
   */
  readonly saveAll: () => Promise<readonly string[]>;
  /** Records the finished run as progress (XP, attempts). Absent in tests that do not track it. */
  readonly record?:
    ((run: app.RunKind, report: domain.TestReport) => Promise<app.RunOutcome>) | undefined;
  /** Dispatches reaction events to pet companion and HUD. */
  readonly onEvent?: ((event: domain.PetReactionEvent) => void) | undefined;
}

/**
 * Run and submit with a visible state: idle, running (cancellable), done with a report, cancelled,
 * or failed with a reason the learner can read. One run at a time; a second request while one is
 * running is ignored, so a double key press never starts two.
 */
export class QuestRun {
  readonly #deps: QuestRunDeps;
  readonly #listeners = new Set<() => void>();
  #state: RunState = { kind: "idle" };
  #abort: AbortController | null = null;

  constructor(deps: QuestRunDeps) {
    this.#deps = deps;
  }

  get state(): RunState {
    return this.#state;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  async start(run: app.RunKind): Promise<void> {
    if (this.#state.kind === "running") return;
    const abort = new AbortController();
    this.#abort = abort;
    this.#set({ kind: "running", run });
    this.#deps.onEvent?.({ type: "tests_running", running: true });
    try {
      const conflicts = await this.#deps.saveAll();
      if (conflicts.length > 0) {
        // The disk holds a version the learner is not looking at; testing it would be misleading.
        this.#deps.onEvent?.({ type: "tests_running", running: false });
        this.#set({
          kind: "failed",
          run,
          message: `Resolve the conflict in ${conflicts.join(", ")} first (Keep mine, or Use the other version), then run again.`,
        });
        return;
      }
      const report = await this.#deps.session.run(this.#deps.ref, run, abort.signal);
      const outcomeKind =
        report.status === "passed" ? "passed" : report.status === "failed" ? "failed" : "error";
      this.#deps.onEvent?.({ type: "run_finished", kind: run, outcome: outcomeKind });
      let outcome: app.RunOutcome | null = null;
      let progressError: string | null = null;
      try {
        outcome = (await this.#deps.record?.(run, report)) ?? null;
      } catch (error) {
        progressError = error instanceof Error ? error.message : "Progress could not be saved.";
      }
      this.#set({ kind: "done", run, report, outcome, progressError });
    } catch (error) {
      this.#deps.onEvent?.({ type: "tests_running", running: false });
      if (error instanceof domain.RunCancelledError) {
        this.#set({ kind: "cancelled", run });
      } else {
        this.#deps.onEvent?.({ type: "run_finished", kind: run, outcome: "error" });
        this.#set({
          kind: "failed",
          run,
          message: error instanceof Error ? error.message : "The tests could not be run.",
        });
      }
    } finally {
      this.#abort = null;
    }
  }

  /** Stops the run in progress (the whole process tree is killed). No-op when idle. */
  cancel(): void {
    this.#abort?.abort();
  }

  #set(state: RunState): void {
    this.#state = state;
    for (const listener of [...this.#listeners]) listener();
  }
}

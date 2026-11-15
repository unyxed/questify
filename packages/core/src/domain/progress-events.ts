/**
 * The events that progress is computed from, as the domain sees them: only the fields the rules
 * read. `domain` imports nothing from other layers, so this restates the shapes; the validated
 * `KnownEvent` type from `formats/events.ts` is assignable to it, and a new event type added there
 * fails to compile at the call site until it is handled (or ignored) here.
 */
// Every `at` is an ISO 8601 UTC string ending in `Z`, stamped by the host-side Clock via EventLog.
interface LessonRef {
  readonly courseId: string;
  readonly lessonId: string;
}

export type ProgressEvent =
  | { readonly type: "LessonOpened"; readonly at: string; readonly payload: LessonRef }
  | {
      readonly type: "TestRunFinished";
      readonly at: string;
      readonly payload: LessonRef & {
        readonly kind: "run" | "submit";
        readonly outcome: "passed" | "failed" | "error";
      };
    }
  | {
      readonly type: "LessonCompleted";
      readonly at: string;
      readonly payload: LessonRef & { readonly awardXp: number };
    }
  | {
      readonly type: "HintRequested";
      readonly at: string;
      readonly payload: LessonRef & {
        readonly costXp: number;
        readonly tier?: number | undefined;
        readonly question?: string | undefined;
      };
    }
  | {
      readonly type: "HintDelivered";
      readonly at: string;
      readonly payload: LessonRef & {
        readonly tier?: number | undefined;
        readonly source?: "authored" | "ai" | "fallback" | undefined;
        readonly text?: string | undefined;
        readonly question?: string | undefined;
        readonly leak_rejected?: boolean | undefined;
        readonly provider?: string | undefined;
      };
    }
  | { readonly type: "SolutionRevealed"; readonly at: string; readonly payload: LessonRef };

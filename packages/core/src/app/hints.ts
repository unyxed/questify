import { HintRequestError } from "../domain/errors";
import {
  canRequestTier,
  nextUnlockableTier,
  previewHintCost,
  TIER_COSTS,
  TIER_NAMES,
  type CanRequestResult,
  type HintCostPreview,
  type HintTier,
  type HintTierName,
} from "../domain/hints";
import { checkHintLeak } from "../domain/leak-guard";
import { lessonStatus } from "../domain/progress-projection";
import type { TestReport } from "../domain/test-report";
import type { AIProvider } from "../ports/ai-provider";
import { buildHintRequest, buildQuestionRequest } from "./hints-prompt";
import type { QuestRef } from "./lesson-session";
import type { HintRecordOutcome, Progress } from "./progress";

export interface HintStatusItem {
  readonly tier: HintTier;
  readonly name: HintTierName;
  readonly text: string;
  readonly source: "authored" | "ai" | "fallback";
}

export interface TutorQAItem {
  readonly question: string;
  readonly answer: string;
}

export interface HintStatus {
  readonly lessonKind: string;
  readonly unlockedTiers: readonly number[];
  readonly unlockedHints: readonly HintStatusItem[];
  readonly tutorQA: readonly TutorQAItem[];
  readonly nextTier: HintTier | null;
  readonly nextPreview: HintCostPreview | null;
  readonly canRequestNext: CanRequestResult;
  readonly revealed: boolean;
  readonly spentToday: number;
}

export interface QuestionResult {
  readonly question: string;
  readonly answer: string;
  readonly costXp: number;
  readonly actualPenalty: number;
  readonly leakRejected: boolean;
  readonly provider: string;
}

export interface AskQuestionOptions {
  readonly files?: Record<string, string> | undefined;
  readonly lastTestReport?: TestReport | null | undefined;
  readonly solutionCode?: string | null | undefined;
}

export interface UnlockedHintResult {
  readonly tier: HintTier;
  readonly name: HintTierName;
  readonly text: string;
  readonly outcome: HintRecordOutcome;
}

export interface HintServiceDeps {
  readonly progress: Progress;
  readonly provider?: AIProvider | null;
}

export class HintService {
  readonly #progress: Progress;
  #provider: AIProvider | null;
  readonly #inFlightUnlocks = new Set<string>();

  constructor(progressOrDeps: Progress | HintServiceDeps, provider?: AIProvider | null) {
    if ("snapshot" in progressOrDeps) {
      this.#progress = progressOrDeps;
      this.#provider = provider ?? null;
    } else {
      this.#progress = progressOrDeps.progress;
      this.#provider = progressOrDeps.provider ?? null;
    }
  }

  get provider(): AIProvider | null {
    return this.#provider;
  }

  setProvider(provider: AIProvider | null): void {
    this.#provider = provider;
  }

  getStatus(ref: QuestRef): HintStatus {
    const meta = ref.lesson.lesson;
    if (meta === null) {
      return {
        lessonKind: "unknown",
        unlockedTiers: [],
        unlockedHints: [],
        tutorQA: [],
        nextTier: null,
        nextPreview: null,
        canRequestNext: { allowed: false, reason: "Lesson metadata not loaded" },
        revealed: false,
        spentToday: 0,
      };
    }

    const lesson = lessonStatus(this.#progress.snapshot, ref.course, meta.id);
    const unlockedTiers = lesson.unlockedTiers;
    const unlockedHints: HintStatusItem[] = [];
    const tutorQA: TutorQAItem[] = [];

    for (const d of lesson.deliveredHints) {
      if (d.question !== undefined && d.text !== undefined) {
        tutorQA.push({ question: d.question, answer: d.text });
      }
    }

    for (const t of unlockedTiers) {
      if (t === 1 || t === 2 || t === 3) {
        const delivered = lesson.deliveredHints.find(
          (d) => d.tier === t && d.question === undefined,
        );
        const authored = meta.hints.find((h) => h.tier === t);
        const text = delivered?.text ?? authored?.text;
        if (text !== undefined) {
          unlockedHints.push({
            tier: t,
            name: TIER_NAMES[t],
            text,
            source: delivered?.source ?? "authored",
          });
        }
      }
    }

    const nextTier = nextUnlockableTier(unlockedTiers);
    const today = this.#progress.today();
    const spentToday = this.#progress.snapshot.hintPenalties.get(today) ?? 0;

    let canRequestNext: CanRequestResult;
    let nextPreview: HintCostPreview | null = null;

    if (nextTier === null) {
      canRequestNext = { allowed: false, reason: "All hints unlocked" };
    } else {
      const hasAuthored = meta.hints.some((h) => h.tier === nextTier);
      if (!hasAuthored && this.#provider === null) {
        canRequestNext = {
          allowed: false,
          reason: `No authored hint available for Tier ${String(nextTier)} (no AI provider configured)`,
        };
      } else {
        canRequestNext = canRequestTier({
          tier: nextTier,
          unlockedTiers,
          lessonKind: meta.kind,
        });
      }
      nextPreview = previewHintCost({
        tier: nextTier,
        currentXp: this.#progress.snapshot.xp,
        spentToday,
      });
    }

    return {
      lessonKind: meta.kind,
      unlockedTiers,
      unlockedHints,
      tutorQA,
      nextTier,
      nextPreview,
      canRequestNext,
      revealed: lesson.revealed,
      spentToday,
    };
  }

  async unlockHint(
    ref: QuestRef,
    courseVersion: string,
    tier?: HintTier,
    options?: {
      readonly files?: Record<string, string> | undefined;
      readonly lastTestReport?: TestReport | null | undefined;
      readonly solutionCode?: string | null | undefined;
    },
  ): Promise<UnlockedHintResult> {
    const meta = ref.lesson.lesson;
    if (meta === null) {
      throw new HintRequestError("Lesson metadata is missing");
    }

    const lesson = lessonStatus(this.#progress.snapshot, ref.course, meta.id);
    const targetTier = tier ?? nextUnlockableTier(lesson.unlockedTiers);
    if (targetTier === null) {
      throw new HintRequestError("All hints are already unlocked");
    }

    const can = canRequestTier({
      tier: targetTier,
      unlockedTiers: lesson.unlockedTiers,
      lessonKind: meta.kind,
    });
    if (!can.allowed) {
      throw new HintRequestError(can.reason);
    }

    const inFlightKey = `${ref.course}:${meta.id}:${String(targetTier)}`;
    if (this.#inFlightUnlocks.has(inFlightKey)) {
      throw new HintRequestError(
        `Hint unlock is already in progress for Tier ${String(targetTier)}`,
      );
    }
    this.#inFlightUnlocks.add(inFlightKey);

    try {
      const authored = meta.hints.find((h) => h.tier === targetTier);
      let hintText: string;
      let source: "authored" | "ai" | "fallback";
      let leakRejected = false;
      let costXp = TIER_COSTS[targetTier];

      if (authored !== undefined) {
        hintText = authored.text;
        source = "authored";
      } else {
        if (this.#provider === null) {
          throw new HintRequestError(
            `No authored hint available for Tier ${String(targetTier)} and no AI provider is configured`,
          );
        }

        // Generate AI hint using allowlisted context
        const priorHints = this.getStatus(ref).unlockedHints.map((h) => ({
          tier: h.tier,
          text: h.text,
        }));

        const req = buildHintRequest({
          courseId: ref.course,
          lessonTitle: meta.title,
          concept: meta.concept,
          readme: ref.lesson.readme,
          tier: targetTier,
          files: options?.files,
          lastTestReport: options?.lastTestReport,
          priorHints,
        });

        const response = await this.#provider.complete(req);
        const firstCheck = checkHintLeak({
          tier: targetTier,
          hintText: response.text,
          solutionCode: options?.solutionCode,
        });

        if (firstCheck.passed) {
          hintText = response.text;
          source = "ai";
        } else {
          // Retry once with stricter instruction (docs/spec/hints.md)
          const retryReq = {
            ...req,
            messages: [
              ...req.messages,
              {
                role: "system" as const,
                content:
                  "CRITICAL LEAK GUARD: Your previous hint leaked code or matched the solution. Never output the solution or code beyond tier limits. Strictly adhere to the tier definition.",
              },
              {
                role: "user" as const,
                content:
                  "Please give a high-level guiding hint following the strict tier rules without any code from the solution.",
              },
            ],
          };

          const retryResponse = await this.#provider.complete(retryReq);
          const secondCheck = checkHintLeak({
            tier: targetTier,
            hintText: retryResponse.text,
            solutionCode: options?.solutionCode,
          });

          if (secondCheck.passed) {
            hintText = retryResponse.text;
            source = "ai";
          } else {
            // On second rejection: show authored hint if exists, else generic nudge, and do not charge!
            const fallbackAuthored = meta.hints.find((h) => h.tier === targetTier);
            if (fallbackAuthored) {
              hintText = fallbackAuthored.text;
            } else {
              hintText =
                "Think about the quest requirements step by step and verify what each function needs to return.";
            }
            source = "fallback";
            leakRejected = true;
            costXp = 0; // Do not charge for the failed attempt
          }
        }
      }

      const outcome = await this.#progress.recordHint(
        {
          courseId: ref.course,
          lessonId: meta.id,
          courseVersion,
          baseXp: meta.xp,
        },
        targetTier,
        costXp,
        source,
        hintText,
        { leakRejected, provider: this.#provider?.name },
      );

      return {
        tier: targetTier,
        name: TIER_NAMES[targetTier],
        text: hintText,
        outcome,
      };
    } finally {
      this.#inFlightUnlocks.delete(inFlightKey);
    }
  }

  async revealSolution(
    ref: QuestRef,
    courseVersion: string = "1.0",
  ): Promise<{ readonly forfeited: boolean }> {
    const meta = ref.lesson.lesson;
    if (meta === null) return { forfeited: false };

    const status = lessonStatus(this.#progress.snapshot, ref.course, meta.id);
    const alreadyCompleted = status.status === "completed";

    await this.#progress.recordSolutionRevealed({
      courseId: ref.course,
      lessonId: meta.id,
      courseVersion,
      baseXp: meta.xp,
    });
    return { forfeited: !alreadyCompleted };
  }

  async askQuestion(
    ref: QuestRef,
    courseVersion: string = "1.0",
    question: string,
    options?: AskQuestionOptions,
  ): Promise<QuestionResult> {
    const meta = ref.lesson.lesson;
    if (meta === null) {
      throw new HintRequestError("Lesson metadata is missing");
    }

    const trimmed = question.trim();
    if (trimmed.length === 0) {
      throw new HintRequestError("Question cannot be empty");
    }

    if (meta.kind === "project") {
      throw new HintRequestError("Project lessons disable hints and tutor questions");
    }

    if (this.#provider === null) {
      throw new HintRequestError(
        "No AI provider is configured. Please select one in Settings to ask questions.",
      );
    }

    const req = buildQuestionRequest({
      courseId: ref.course,
      lessonTitle: meta.title,
      concept: meta.concept,
      readme: ref.lesson.readme,
      question: trimmed,
      files: options?.files,
      lastTestReport: options?.lastTestReport,
    });

    const response = await this.#provider.complete(req);
    let answer: string;
    let leakRejected = false;

    const firstCheck = checkHintLeak({
      tier: 2,
      hintText: response.text,
      solutionCode: options?.solutionCode,
    });

    if (firstCheck.passed) {
      answer = response.text;
    } else {
      const retryReq = {
        ...req,
        messages: [
          ...req.messages,
          {
            role: "system" as const,
            content:
              "CRITICAL LEAK GUARD: Your previous answer contained code from the reference solution or exceeded 3 lines of code. Explain the concept or error clearly without showing the solution.",
          },
          {
            role: "user" as const,
            content:
              "Please answer my question again following strict tutoring rules without leaking the solution.",
          },
        ],
      };

      const retryResponse = await this.#provider.complete(retryReq);
      const secondCheck = checkHintLeak({
        tier: 2,
        hintText: retryResponse.text,
        solutionCode: options?.solutionCode,
      });

      if (secondCheck.passed) {
        answer = retryResponse.text;
      } else {
        leakRejected = true;
        answer =
          "Focus on the error message and check how your function handles the specific test inputs.";
      }
    }

    const outcome = await this.#progress.recordHint(
      { courseId: ref.course, lessonId: meta.id, courseVersion, baseXp: meta.xp },
      1,
      leakRejected ? 0 : 5,
      "ai",
      answer,
      {
        leakRejected,
        provider: this.#provider.name,
        question: trimmed,
      },
    );

    return {
      question: trimmed,
      answer,
      costXp: leakRejected ? 0 : 5,
      actualPenalty: leakRejected ? 0 : outcome.actualPenalty,
      leakRejected,
      provider: this.#provider.name,
    };
  }
}

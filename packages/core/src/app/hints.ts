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
import { lessonStatus } from "../domain/progress-projection";
import type { TestReport } from "../domain/test-report";
import type { AIProvider } from "../ports/ai-provider";
import { buildHintRequest } from "./hints-prompt";
import type { QuestRef } from "./lesson-session";
import type { HintRecordOutcome, Progress } from "./progress";

export interface HintStatusItem {
  readonly tier: HintTier;
  readonly name: HintTierName;
  readonly text: string;
  readonly source: "authored" | "ai";
}

export interface HintStatus {
  readonly lessonKind: string;
  readonly unlockedTiers: readonly number[];
  readonly unlockedHints: readonly HintStatusItem[];
  readonly nextTier: HintTier | null;
  readonly nextPreview: HintCostPreview | null;
  readonly canRequestNext: CanRequestResult;
  readonly revealed: boolean;
  readonly spentToday: number;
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

    for (const t of unlockedTiers) {
      if (t === 1 || t === 2 || t === 3) {
        const delivered = lesson.deliveredHints.find((d) => d.tier === t);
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

    const authored = meta.hints.find((h) => h.tier === targetTier);
    let hintText: string;
    let source: "authored" | "ai";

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
      hintText = response.text;
      source = "ai";
    }

    const costXp = TIER_COSTS[targetTier];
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
    );

    return {
      tier: targetTier,
      name: TIER_NAMES[targetTier],
      text: hintText,
      outcome,
    };
  }

  async revealSolution(ref: QuestRef, courseVersion: string = "1.0"): Promise<void> {
    const meta = ref.lesson.lesson;
    if (meta === null) return;

    await this.#progress.recordSolutionRevealed({
      courseId: ref.course,
      lessonId: meta.id,
      courseVersion,
      baseXp: meta.xp,
    });
  }
}

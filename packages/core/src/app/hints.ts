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

export class HintService {
  readonly #progress: Progress;

  constructor(progress: Progress) {
    this.#progress = progress;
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
        const authored = meta.hints.find((h) => h.tier === t);
        if (authored !== undefined) {
          unlockedHints.push({
            tier: t,
            name: TIER_NAMES[t],
            text: authored.text,
            source: "authored",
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
      if (!hasAuthored) {
        canRequestNext = {
          allowed: false,
          reason: `No authored hint available for Tier ${String(nextTier)}`,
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
    if (authored === undefined) {
      throw new HintRequestError(`No authored hint available for Tier ${String(targetTier)}`);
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
      "authored",
      authored.text,
    );

    return {
      tier: targetTier,
      name: TIER_NAMES[targetTier],
      text: authored.text,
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

import { DAILY_HINT_PENALTY_CAP, hintPenalty, levelAt, levelThreshold } from "./progression";

export type HintTier = 1 | 2 | 3;

export type HintTierName = "Nudge" | "Pointer" | "Near-solution";

export const TIER_COSTS: Readonly<Record<HintTier, number>> = {
  1: 5,
  2: 15,
  3: 40,
};

export const TIER_NAMES: Readonly<Record<HintTier, HintTierName>> = {
  1: "Nudge",
  2: "Pointer",
  3: "Near-solution",
};

export function isTierValid(tier: number): tier is HintTier {
  return Number.isInteger(tier) && (tier === 1 || tier === 2 || tier === 3);
}

/**
 * Returns the next sequential tier that can be unlocked (1 -> 2 -> 3),
 * or `null` if all tiers have been unlocked.
 */
export function nextUnlockableTier(unlockedTiers: readonly number[]): HintTier | null {
  const unlocked = new Set(unlockedTiers);
  for (const t of [1, 2, 3] as const) {
    if (!unlocked.has(t)) return t;
  }
  return null;
}

export type CanRequestResult =
  { readonly allowed: true } | { readonly allowed: false; readonly reason: string };

/**
 * Validates whether a hint tier can be unlocked for a lesson.
 * Enforces:
 * - Projects cannot use hints
 * - Tier must be 1, 2, or 3
 * - Tier cannot already be unlocked
 * - Tier sequence (tier N requires tier N-1)
 */
export function canRequestTier(params: {
  readonly tier: number;
  readonly unlockedTiers: readonly number[];
  readonly lessonKind?: string;
}): CanRequestResult {
  if (params.lessonKind === "project") {
    return { allowed: false, reason: "Project lessons disable hints" };
  }
  if (!isTierValid(params.tier)) {
    return { allowed: false, reason: "Invalid hint tier" };
  }
  const unlocked = new Set(params.unlockedTiers);
  if (unlocked.has(params.tier)) {
    return { allowed: false, reason: `Tier ${String(params.tier)} is already unlocked` };
  }
  if (params.tier > 1 && !unlocked.has(params.tier - 1)) {
    return { allowed: false, reason: `Tier ${String(params.tier - 1)} must be unlocked first` };
  }
  return { allowed: true };
}

export interface HintCostPreview {
  readonly tier: HintTier;
  readonly nominalCost: number;
  readonly actualPenalty: number;
  readonly atLevelFloor: boolean;
  readonly atDailyCap: boolean;
  readonly remainingDailyCap: number;
  readonly levelFloorXp: number;
}

/**
 * Previews the XP cost of a hint tier, accounting for the level floor and the 100 XP daily cap.
 */
export function previewHintCost(params: {
  readonly tier: HintTier;
  readonly currentXp: number;
  readonly spentToday: number;
}): HintCostPreview {
  const nominalCost = TIER_COSTS[params.tier];
  const actualPenalty = hintPenalty({
    cost: nominalCost,
    xp: params.currentXp,
    spentToday: params.spentToday,
  });
  const levelFloorXp = levelThreshold(levelAt(params.currentXp));
  const afterXp = params.currentXp - actualPenalty;
  const atLevelFloor = actualPenalty < nominalCost && afterXp === levelFloorXp;
  const atDailyCap = params.spentToday + actualPenalty >= DAILY_HINT_PENALTY_CAP;
  const remainingDailyCap = Math.max(
    0,
    DAILY_HINT_PENALTY_CAP - (params.spentToday + actualPenalty),
  );

  return {
    tier: params.tier,
    nominalCost,
    actualPenalty,
    atLevelFloor,
    atDailyCap,
    remainingDailyCap,
    levelFloorXp,
  };
}

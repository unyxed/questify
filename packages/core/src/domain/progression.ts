/**
 * The numbers and rules of progression (docs/spec/progression.md, hints.md). Defaults live here as
 * constants; changing one is safe because every view is recomputed from the event log.
 */

/** `threshold(L) = 50 * L * (L - 1)`: total XP needed to reach level L. */
export const LEVEL_STEP = 50;
/** Hint penalties per active day are capped (hints.md). */
export const DAILY_HINT_PENALTY_CAP = 100;
/** The first two failed submits before the first pass cost nothing. */
export const AWARD_FREE_FAILURES = 2;
/** Each further failed submit reduces the award by this fraction of base... */
export const AWARD_STEP = 0.1;
/** ...down to this fraction of base. */
export const AWARD_FLOOR = 0.5;
/** Extra award, as a fraction of base, for a pass with no hints and no solution reveal. */
export const NO_HINT_BONUS = 0.2;

/** Total XP needed to reach `level` (level 1 is 0). */
export function levelThreshold(level: number): number {
  return LEVEL_STEP * level * (level - 1);
}

/** The highest level whose threshold is reached. Negative XP counts as level 1. */
export function levelAt(xp: number): number {
  if (xp <= 0) return 1;
  // Closed form, then nudge: floating point can land one level off at an exact threshold.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * xp) / LEVEL_STEP)) / 2));
  while (levelThreshold(level) > xp) level--;
  while (levelThreshold(level + 1) <= xp) level++;
  return level;
}

export interface AwardInput {
  /** The lesson's `xp` from its rubric. */
  readonly base: number;
  /** Failed submits before the first pass. */
  readonly failedSubmits: number;
  readonly hintsUsed: number;
  readonly revealed: boolean;
}

/**
 * XP for the first passing submit (progression.md "XP awards"). A revealed solution still
 * completes the lesson but earns 0. The result is recorded in `LessonCompleted.awardXp`.
 */
export function computeAward(input: AwardInput): number {
  if (input.revealed) return 0;
  const extraFailures = Math.max(0, input.failedSubmits - AWARD_FREE_FAILURES);
  const factor = Math.max(AWARD_FLOOR, 1 - AWARD_STEP * extraFailures);
  const bonus = input.hintsUsed === 0 ? Math.round(input.base * NO_HINT_BONUS) : 0;
  return Math.round(input.base * factor) + bonus;
}

export interface HintPenaltyInput {
  readonly cost: number;
  readonly xp: number;
  /** Penalties already charged on this active day. */
  readonly spentToday: number;
}

/**
 * XP actually deducted for a hint: the price, but never below the current level's floor and never
 * past the daily cap (hints.md). A hint at the floor costs 0, so a level can never be lost.
 */
export function hintPenalty(input: HintPenaltyInput): number {
  const room = Math.max(0, input.xp - levelThreshold(levelAt(input.xp)));
  const capRoom = Math.max(0, DAILY_HINT_PENALTY_CAP - input.spentToday);
  return Math.max(0, Math.min(input.cost, room, capRoom));
}

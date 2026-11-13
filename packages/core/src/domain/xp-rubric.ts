/**
 * The XP rubric (docs/spec/lesson-format.md, "Difficulty and XP rubric"; ADR 0008). A lesson's base
 * `xp` must sit in the band for its difficulty and estimated minutes, so a careless agent cannot
 * inflate rewards. Pure: the validator (rule L004) and, later, the course maker both call it.
 */

export interface XpBand {
  readonly low: number;
  readonly high: number;
}

/** XP per 10 minutes of `estimated_minutes`, by difficulty 1-5. */
const BANDS_PER_10_MIN: readonly (readonly [number, number])[] = [
  [8, 15],
  [15, 25],
  [25, 40],
  [40, 60],
  [60, 90],
];

export interface XpBandInput {
  /** Whole number 1-5. */
  readonly difficulty: number;
  /** Estimated minutes, at least 1. */
  readonly minutes: number;
  /** Lesson kind: `code` and `chapter` use the plain band, `quiz` half, `project` up to 1.5x the top. */
  readonly kind: string;
}

/** Integer division of `n / d`, halves rounding up. */
function roundDiv(n: number, d: number): number {
  return Math.floor((2 * n + d) / (2 * d));
}

/**
 * The allowed base XP for a lesson, inclusive on both ends: band x (minutes / 10), each end
 * rounded (halves up), never below 1. Throws RangeError for input the rubric does not cover, so a
 * caller cannot silently validate against a guess.
 */
export function xpBand(input: XpBandInput): XpBand {
  const { difficulty, minutes, kind } = input;
  const row = Number.isInteger(difficulty) ? BANDS_PER_10_MIN[difficulty - 1] : undefined;
  if (row === undefined)
    throw new RangeError(`difficulty must be a whole number 1-5: ${String(difficulty)}`);
  if (!Number.isInteger(minutes) || minutes < 1) {
    throw new RangeError(
      `estimated minutes must be a whole number of at least 1: ${String(minutes)}`,
    );
  }
  let factor: readonly [number, number]; // [numerator, denominator] applied to the band
  let topFactor: readonly [number, number];
  switch (kind) {
    case "code":
    case "chapter":
      factor = topFactor = [1, 1];
      break;
    case "quiz":
      factor = topFactor = [1, 2];
      break;
    case "project":
      factor = [1, 1];
      topFactor = [3, 2];
      break;
    default:
      throw new RangeError(`the XP rubric has no band for lesson kind "${kind}"`);
  }
  const low = Math.max(1, roundDiv(row[0] * minutes * factor[0], 10 * factor[1]));
  const high = Math.max(low, roundDiv(row[1] * minutes * topFactor[0], 10 * topFactor[1]));
  return { low, high };
}

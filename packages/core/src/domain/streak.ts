import { dayFromNumber, dayNumber, type Day } from "./days";

export interface StreakSummary {
  /** Consecutive active days ending today or yesterday; 0 once a whole day has been missed. */
  readonly current: number;
  /** The longest run of consecutive active days ever. */
  readonly longest: number;
  readonly lastActiveDay: Day | null;
}

/**
 * Streak from the set of active days (progression.md). No rest days yet (M4.3 adds freezes);
 * the count can only fall to 0, never below, and nothing here punishes beyond losing the count.
 */
export function summarizeStreak(activeDays: Iterable<Day>, today: Day): StreakSummary {
  const numbers = [...new Set([...activeDays].map(dayNumber))].sort((a, b) => a - b);
  const last = numbers[numbers.length - 1];
  if (last === undefined) return { current: 0, longest: 0, lastActiveDay: null };

  let longest = 0;
  let run = 0;
  let previous = Number.NaN;
  for (const n of numbers) {
    run = n === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = n;
  }
  // `run` is now the length of the run that ends at the latest active day.
  const current = dayNumber(today) - last <= 1 ? run : 0;
  return { current, longest, lastActiveDay: dayFromNumber(last) };
}

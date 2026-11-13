import { dayFromNumber, dayNumber, type Day } from "./days";

export interface FreezeRules {
  /** How many missed days may be bridged within any `windowDays` days (spec default: 2). */
  readonly freezes: number;
  /** The rolling window in days (spec default: 30). */
  readonly windowDays: number;
}

/** docs/spec/progression.md: up to 2 freezes per rolling 30 days. */
export const DEFAULT_FREEZE_RULES: FreezeRules = { freezes: 2, windowDays: 30 };

export interface StreakSummary {
  /** Active days in the run that ends today or yesterday (a bridged day does not add to it); 0 once the streak is broken. */
  readonly current: number;
  /** The longest run of active days ever, with bridged days not breaking it. */
  readonly longest: number;
  readonly lastActiveDay: Day | null;
  /**
   * Days a freeze bridged: single missed days between two active days, plus yesterday when today is
   * still open and a freeze would cover it. They keep the streak and show as rest days.
   */
  readonly restDays: readonly Day[];
  /** Freezes still available in the window that ends today. */
  readonly freezesLeft: number;
}

/**
 * Streak from the set of active days (progression.md). A single missed day between two active days
 * is bridged automatically while a freeze is available (at most `freezes` rest days in any rolling
 * `windowDays`); two or more missed days in a row always break it. Counting only active days, the
 * streak can fall to 0 but never below, and nothing here punishes beyond losing the count.
 */
export function summarizeStreak(
  activeDays: Iterable<Day>,
  today: Day,
  rules: FreezeRules = DEFAULT_FREEZE_RULES,
): StreakSummary {
  const numbers = [...new Set([...activeDays].map(dayNumber))].sort((a, b) => a - b);
  const todayNo = dayNumber(today);
  const last = numbers[numbers.length - 1];
  const rest: number[] = []; // chronological, so every earlier rest day is before the one being tested
  const canFreeze = (day: number) =>
    rest.filter((r) => r > day - rules.windowDays).length < rules.freezes;

  if (last === undefined) {
    return {
      current: 0,
      longest: 0,
      lastActiveDay: null,
      restDays: [],
      freezesLeft: rules.freezes,
    };
  }

  let longest = 0;
  let run = 0;
  let previous = Number.NaN;
  for (const n of numbers) {
    if (n === previous + 1) {
      run += 1;
    } else if (n === previous + 2 && canFreeze(n - 1)) {
      rest.push(n - 1); // one missed day, bridged
      run += 1;
    } else {
      run = 1;
    }
    longest = Math.max(longest, run);
    previous = n;
  }

  // `run` is the run that ends at the latest active day. It is still alive when that day is today or
  // yesterday, or when only yesterday was missed and a freeze would cover it (today is still open).
  // (An active day after `today` is not expected: the projection drops future-dated events.)
  let current = 0;
  if (todayNo - last <= 1) {
    current = run;
  } else if (todayNo - last === 2 && canFreeze(todayNo - 1)) {
    current = run;
    rest.push(todayNo - 1);
  }

  return {
    current,
    longest,
    lastActiveDay: dayFromNumber(last),
    restDays: rest.map(dayFromNumber),
    freezesLeft: Math.max(
      0,
      rules.freezes - rest.filter((r) => r > todayNo - rules.windowDays).length,
    ),
  };
}

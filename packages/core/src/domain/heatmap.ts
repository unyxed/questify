import { dayFromNumber, dayNumber, type Day } from "./days";

/**
 * The activity heatmap (docs/spec/progression.md, "Heatmap"): a grid of days, one column per week,
 * like a contribution graph. Pure: it reads the per-day completion counts of the progress
 * projection, so it is as reproducible as every other view of the event log.
 */

export type Intensity = 0 | 1 | 2 | 3 | 4;

/** Completed lessons (plus reviews) in a day: 0 gives 0, 1 gives 1, 2 gives 2, 3 or 4 give 3, 5 or more give 4. */
export function intensityOf(count: number): Intensity {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

export interface HeatmapDay {
  readonly day: Day;
  readonly count: number;
  readonly intensity: Intensity;
  /** A day a rest-day freeze bridged: it kept the streak but is not activity (shown as a dim marker). */
  readonly isRest: boolean;
  readonly isToday: boolean;
}

export interface HeatmapModel {
  /** One entry per week, oldest first; each has seven slots, top to bottom in `weekStart` order. A slot after today is null. */
  readonly weeks: readonly (readonly (HeatmapDay | null)[])[];
  /** Lessons completed in the shown range. */
  readonly total: number;
  /** Days with at least one completion in the shown range. */
  readonly activeDays: number;
  /** First and last day shown (the last is `today`). */
  readonly firstDay: Day;
  readonly lastDay: Day;
}

export const HEATMAP_DEFAULT_WEEKS = 26;
export const HEATMAP_MAX_WEEKS = 520;

export interface HeatmapInput {
  /** Completions per learner day (`ProgressSnapshot.activity`). */
  readonly activity: ReadonlyMap<Day, number>;
  readonly today: Day;
  /** Columns to show (default 26, at least 1, at most 520). */
  readonly weeks?: number;
  /** First row of each column: 0 for Sunday, 1 for Monday (default). */
  readonly weekStart?: 0 | 1;
  /** Days bridged by a rest-day freeze; empty until streak freezes exist (roadmap M4.3). */
  readonly restDays?: ReadonlySet<Day>;
}

/** 0 for Sunday to 6 for Saturday (1970-01-01 was a Thursday). */
function weekdayOf(dayNo: number): number {
  return (((dayNo + 4) % 7) + 7) % 7;
}

/**
 * Lays the last `weeks` weeks out as columns ending with the week that contains `today`. Days after
 * today are left empty, so the grid stays rectangular without showing the future.
 */
export function buildHeatmap(input: HeatmapInput): HeatmapModel {
  const wanted =
    input.weeks !== undefined && Number.isFinite(input.weeks) ? input.weeks : HEATMAP_DEFAULT_WEEKS;
  const weekCount = Math.min(HEATMAP_MAX_WEEKS, Math.max(1, Math.floor(wanted)));
  const weekStart = input.weekStart ?? 1;
  const todayNo = dayNumber(input.today);
  const row = (n: number) => (weekdayOf(n) - weekStart + 7) % 7;
  const lastWeekStart = todayNo - row(todayNo);
  const firstNo = lastWeekStart - (weekCount - 1) * 7;

  let total = 0;
  let activeDays = 0;
  const weeks: (HeatmapDay | null)[][] = [];
  for (let w = 0; w < weekCount; w++) {
    const column: (HeatmapDay | null)[] = [];
    for (let r = 0; r < 7; r++) {
      const n = firstNo + w * 7 + r;
      if (n > todayNo) {
        column.push(null);
        continue;
      }
      const day = dayFromNumber(n);
      const count = input.activity.get(day) ?? 0;
      total += count;
      if (count > 0) activeDays++;
      column.push({
        day,
        count,
        intensity: intensityOf(count),
        isRest: input.restDays?.has(day) ?? false,
        isToday: n === todayNo,
      });
    }
    weeks.push(column);
  }
  return { weeks, total, activeDays, firstDay: dayFromNumber(firstNo), lastDay: input.today };
}

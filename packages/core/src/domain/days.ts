/**
 * Calendar days without a clock. A "day" is the learner's local day, written `YYYY-MM-DD`, with a
 * rollover hour so a session after midnight still belongs to the evening before (progression.md).
 * Days are compared as whole-day numbers, never by subtracting instants, so a 23- or 25-hour DST
 * day still counts as one day.
 */
export type Day = string;

/** UTC offset in minutes at an instant (ISO 8601 UTC string). Supplied by the UI edge, which knows the time zone. */
export type OffsetMinutes = (isoUtc: string) => number;

export const DEFAULT_ROLLOVER_HOUR = 4;

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

/** Days since 1970-01-01 for a `YYYY-MM-DD` day (proleptic Gregorian). Throws RangeError if it is not a real day. */
export function dayNumber(day: Day): number {
  const match = /^(-?\d{4,})-(\d{2})-(\d{2})$/.exec(day);
  if (match === null) throw new RangeError(`not a day: ${day}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  if (month < 1 || month > 12 || date < 1 || date > 31) throw new RangeError(`not a day: ${day}`);
  const n = daysFromCivil(year, month, date);
  if (dayFromNumber(n) !== day) throw new RangeError(`not a day: ${day}`);
  return n;
}

/** The `YYYY-MM-DD` day that is `n` days after 1970-01-01. */
export function dayFromNumber(n: number): Day {
  const z = n + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const date = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
}

function daysFromCivil(year: number, month: number, date: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + date - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146_097 + doe - 719_468;
}

/**
 * Builds the function that names the learner's day for an instant: shift to local time with the
 * offset in force at that instant (so DST is handled), move back by the rollover hour, take the date.
 * The instant must be a valid ISO string; callers check `Date.parse` first.
 */
export function makeDayOf(
  offsetMinutes: OffsetMinutes,
  rolloverHour: number = DEFAULT_ROLLOVER_HOUR,
): (isoUtc: string) => Day {
  return (isoUtc) => {
    const local = Date.parse(isoUtc) + offsetMinutes(isoUtc) * MS_PER_MINUTE;
    return dayFromNumber(Math.floor((local - rolloverHour * MS_PER_HOUR) / MS_PER_DAY));
  };
}

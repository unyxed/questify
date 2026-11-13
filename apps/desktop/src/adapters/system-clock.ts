import { domain, type ports } from "@questify/core";

/** Core `Clock` over the system clock. The only place the desktop reads the current time for progress. */
export function createSystemClock(): ports.Clock {
  return { now: () => new Date() };
}

/**
 * The learner's local day for an instant: the UTC offset in force at that instant (so DST is right)
 * and the rollover hour, so a session after midnight still belongs to the evening before.
 */
export function createLocalDayOf(
  rolloverHour: number = domain.DEFAULT_ROLLOVER_HOUR,
): (isoUtc: string) => domain.Day {
  // getTimezoneOffset is minutes behind UTC (UTC+3:30 gives -210), so the offset is its negation.
  return domain.makeDayOf((iso) => -new Date(iso).getTimezoneOffset(), rolloverHour);
}

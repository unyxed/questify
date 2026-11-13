import { domain } from "@questify/core";

/** Cell and gap sizes in px; the same numbers are the CSS defaults in heatmap.css. */
export const HEAT_CELL = 12;
export const HEAT_GAP = 3;
export const MIN_WEEKS = 8;
export const MAX_WEEKS = 52;

/** How many week columns fit in `width` px, between the minimum and one year. */
export function weeksThatFit(
  width: number,
  cell: number = HEAT_CELL,
  gap: number = HEAT_GAP,
): number {
  if (!Number.isFinite(width) || width <= 0) return domain.HEATMAP_DEFAULT_WEEKS;
  const fit = Math.floor((width + gap) / (cell + gap));
  return Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, fit));
}

/** First day of the week for a locale: 0 for Sunday, otherwise Monday (the ISO default; Saturday-first locales also get Monday). */
export function weekStartFor(locale?: string): 0 | 1 {
  try {
    const tag = locale ?? (typeof navigator === "undefined" ? "en" : navigator.language);
    const l = new Intl.Locale(tag) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const info = l.getWeekInfo?.() ?? l.weekInfo;
    return info?.firstDay === 7 ? 0 : 1; // Intl numbers Monday 1 to Sunday 7
  } catch {
    return 1;
  }
}

const formatter = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "Fri, 13 Nov 2026" for a `YYYY-MM-DD` day, in the user's language. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return formatter.format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)));
}

import { InvalidColorError } from "./errors";

/** Normalizes `#rgb` / `#rrggbb` (any case) to lowercase `#rrggbb`; throws InvalidColorError. */
export function normalizeHex(input: string): string {
  const body = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(input)?.[1];
  if (body === undefined) throw new InvalidColorError(input);
  const full = body.length === 3 ? body.replace(/./g, "$&$&") : body; // #abc -> #aabbcc
  return `#${full.toLowerCase()}`;
}

function channels(hex: string): [number, number, number] {
  const h = normalizeHex(hex).slice(1);
  return [
    Number.parseInt(h.slice(0, 2), 16),
    Number.parseInt(h.slice(2, 4), 16),
    Number.parseInt(h.slice(4, 6), 16),
  ];
}

/** WCAG relative luminance of a color, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colors, 1 to 21 (order does not matter). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Linear mix of two colors in sRGB: t=0 gives `a`, t=1 gives `b` (t is clamped to [0, 1]). */
export function mixHex(a: string, b: string, t: number): string {
  const k = Math.min(1, Math.max(0, t));
  const ca = channels(a);
  const cb = channels(b);
  const mixed = ca.map((v, i) => Math.round(v + ((cb[i] ?? v) - v) * k));
  return `#${mixed.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

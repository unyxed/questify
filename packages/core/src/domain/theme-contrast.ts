import { contrastRatio, mixHex } from "./color";

/** The color tokens every theme must define. */
export interface ThemeColors {
  readonly bg: string;
  readonly surface: string;
  readonly line: string;
  readonly text: string;
  readonly muted: string;
  readonly accent: string;
  readonly focus: string;
  readonly success: string;
  readonly warn: string;
  readonly danger: string;
}

export type ColorToken = keyof ThemeColors;

export interface ContrastRule {
  readonly fg: ColorToken;
  readonly bg: "bg" | "surface";
  /** Minimum WCAG contrast: 4.5 for text, 3 for non-text UI such as focus rings and icons. */
  readonly min: number;
}

/** Customization spec: a theme can never drop contrast below AA or hide the focus ring. */
export const CONTRAST_RULES: readonly ContrastRule[] = [
  { fg: "text", bg: "bg", min: 4.5 },
  { fg: "text", bg: "surface", min: 4.5 },
  { fg: "muted", bg: "bg", min: 4.5 },
  { fg: "muted", bg: "surface", min: 4.5 },
  { fg: "accent", bg: "bg", min: 3 },
  { fg: "accent", bg: "surface", min: 3 },
  { fg: "focus", bg: "bg", min: 3 },
  { fg: "focus", bg: "surface", min: 3 },
  { fg: "success", bg: "bg", min: 3 },
  { fg: "warn", bg: "bg", min: 3 },
  { fg: "danger", bg: "bg", min: 3 },
];

export interface ContrastWarning {
  readonly token: ColorToken;
  readonly against: "bg" | "surface";
  readonly ratio: number;
  readonly required: number;
}

/** Moves `fg` toward white or black (whichever contrasts more with `bg`) just far enough to pass. */
function reachContrast(fg: string, bg: string, min: number): string {
  const target =
    contrastRatio("#ffffff", bg) >= contrastRatio("#000000", bg) ? "#ffffff" : "#000000";
  if (contrastRatio(target, bg) < min) return target; // cannot do better than the extreme
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (contrastRatio(mixHex(fg, target, mid), bg) >= min) hi = mid;
    else lo = mid;
  }
  return mixHex(fg, target, hi);
}

/**
 * Returns the theme colors with every foreground raised to the contrast rules, plus one warning per
 * rule that had to be fixed. Backgrounds and compliant tokens are never changed.
 */
export function clampThemeContrast(colors: ThemeColors): {
  readonly colors: ThemeColors;
  readonly warnings: readonly ContrastWarning[];
} {
  const out: { -readonly [K in ColorToken]: string } = { ...colors };
  const warnings: ContrastWarning[] = [];
  const reported = new Set<string>();
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const rule of CONTRAST_RULES) {
      const ratio = contrastRatio(out[rule.fg], out[rule.bg]);
      if (ratio >= rule.min) continue;
      const key = `${rule.fg}/${rule.bg}`;
      if (!reported.has(key)) {
        reported.add(key);
        warnings.push({ token: rule.fg, against: rule.bg, ratio, required: rule.min });
      }
      out[rule.fg] = reachContrast(out[rule.fg], out[rule.bg], rule.min);
      changed = true;
    }
    if (!changed) break;
  }
  return { colors: out, warnings };
}

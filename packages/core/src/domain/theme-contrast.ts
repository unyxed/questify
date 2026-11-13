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

/** The backgrounds text is checked against; `surface2` and `surface3` only when a theme provides them. */
export type SurfaceToken = "bg" | "surface" | "surface2" | "surface3";

export interface ContrastRule {
  readonly fg: ColorToken;
  readonly bg: "bg" | "surface";
  /** Minimum WCAG contrast: 4.5 for text, 3 for non-text UI such as focus rings and icons. */
  readonly min: number;
}

interface ExtraSurfaceRule {
  readonly fg: ColorToken;
  readonly bg: "surface2" | "surface3";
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

/** Text must also stay readable on surface steps a theme provides itself (ADR 0015). */
const EXTRA_SURFACE_RULES: readonly ExtraSurfaceRule[] = [
  { fg: "text", bg: "surface2", min: 4.5 },
  { fg: "text", bg: "surface3", min: 4.5 },
  { fg: "muted", bg: "surface2", min: 4.5 },
  { fg: "muted", bg: "surface3", min: 4.5 },
];

export interface ContrastWarning {
  readonly token: ColorToken;
  readonly against: SurfaceToken;
  readonly ratio: number;
  readonly required: number;
  /** True when the adjusted color still fails because the palette contradicts itself (for example light text on a light surface step). */
  readonly unresolved?: boolean;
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
export function clampThemeContrast(
  colors: ThemeColors,
  /** Surface steps the theme gave itself; derived steps are fitted to the colors instead (deriveSurfaces). */
  givenSurfaces?: {
    readonly surface2?: string | undefined;
    readonly surface3?: string | undefined;
  },
): {
  readonly colors: ThemeColors;
  readonly warnings: readonly ContrastWarning[];
} {
  const out: { -readonly [K in ColorToken]: string } = { ...colors };
  // Background lookup: the ten theme colors plus the extra surface steps when given.
  const backgrounds: Record<SurfaceToken, string | undefined> = {
    bg: colors.bg,
    surface: colors.surface,
    surface2: givenSurfaces?.surface2,
    surface3: givenSurfaces?.surface3,
  };
  const rules: readonly (ContrastRule | ExtraSurfaceRule)[] = [
    ...CONTRAST_RULES,
    ...EXTRA_SURFACE_RULES, // skipped below for a surface that was not given
  ];
  const warnings: ContrastWarning[] = [];
  const reported = new Set<string>();
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const rule of rules) {
      const background = backgrounds[rule.bg];
      if (background === undefined) continue;
      const ratio = contrastRatio(out[rule.fg], background);
      if (ratio >= rule.min) continue;
      const key = `${rule.fg}/${rule.bg}`;
      if (!reported.has(key)) {
        reported.add(key);
        warnings.push({ token: rule.fg, against: rule.bg, ratio, required: rule.min });
      }
      out[rule.fg] = reachContrast(out[rule.fg], background, rule.min);
      changed = true;
    }
    if (!changed) break;
  }

  // A palette can contradict itself (light text cannot be readable on both a dark background and a
  // light surface step). Whatever still fails after the passes is reported as unresolved.
  const stillFailing = new Map<string, number>();
  for (const rule of rules) {
    const background = backgrounds[rule.bg];
    if (background === undefined) continue;
    const ratio = contrastRatio(out[rule.fg], background);
    if (ratio < rule.min) stillFailing.set(`${rule.fg}/${rule.bg}`, ratio);
  }
  const final: ContrastWarning[] = warnings.map((w) => {
    const ratio = stillFailing.get(`${w.token}/${w.against}`);
    return ratio === undefined ? w : { ...w, unresolved: true };
  });
  for (const rule of rules) {
    const key = `${rule.fg}/${rule.bg}`;
    const ratio = stillFailing.get(key);
    if (ratio !== undefined && !reported.has(key)) {
      final.push({ token: rule.fg, against: rule.bg, ratio, required: rule.min, unresolved: true });
    }
  }
  return { colors: out, warnings: final };
}

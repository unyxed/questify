import { contrastRatio, mixHex } from "./color";
import type { ThemeColors } from "./theme-contrast";

/**
 * Theme format 2 tokens (ADR 0015): the optional groups, their derived defaults, and the liquid
 * glass contrast rule. Pure: the loader parses and clamps colors first, then calls these.
 */

/** Text on glass and on derived surface steps must reach this (WCAG AA for body text). */
export const GLASS_TEXT_MIN_CONTRAST = 4.5;

/**
 * What the glass check actually tests against: AA plus a small margin, because the real backdrop
 * is also blurred and saturated (`glass.saturate`), which the plain color mix does not model.
 */
export const GLASS_CHECK_CONTRAST = GLASS_TEXT_MIN_CONTRAST + 0.2;

export interface ThemeStates {
  readonly locked: string;
  readonly available: string;
  readonly in_progress: string;
  readonly done: string;
}

/** Five colors, intensity 0 (empty) to 4 (most). */
export type HeatRamp = readonly [string, string, string, string, string];

export interface GlassInput {
  /** Backdrop blur in px (0 to 40). */
  readonly blur: number;
  /** Backdrop saturation in percent (100 to 250). */
  readonly saturate: number;
  /** Surface opacity over the backdrop (0.3 to 0.95). May be raised to keep text readable. */
  readonly tint: number;
  /** Lit-rim strength (0 to 1). */
  readonly edge: number;
  /** Soft shadow strength (0 to 1). */
  readonly shadow: number;
}

export interface ResolvedGlass extends GlassInput {
  /** The tint the theme asked for; differs from `tint` when it had to be raised. */
  readonly requestedTint: number;
}

export interface BackdropInput {
  /** Two to four colors. */
  readonly stops: readonly string[];
  /** Degrees, 0 to 360. */
  readonly angle: number;
}

export interface ThemeExtrasInput {
  /** The ten colors after the contrast clamp. */
  readonly colors: ThemeColors;
  readonly surface2: string;
  readonly surface3: string;
  readonly heat?: readonly string[] | undefined;
  readonly states?: { readonly [K in keyof ThemeStates]?: string | undefined } | undefined;
  readonly glass?: GlassInput | undefined;
  readonly backdrop?: BackdropInput | undefined;
}

export interface ThemeExtras {
  readonly surface2: string;
  readonly surface3: string;
  readonly heat: HeatRamp;
  readonly states: ThemeStates;
  /** Null when the theme has no glass group. Whether it is shown is decided by settings and the OS. */
  readonly glass: ResolvedGlass | null;
  readonly backdrop: BackdropInput | null;
}

/** Text on a surface must reach AA (4.5:1), for both `text` and `muted`. */
function readableOn(colors: ThemeColors, surface: string): boolean {
  return (
    contrastRatio(colors.text, surface) >= GLASS_TEXT_MIN_CONTRAST &&
    contrastRatio(colors.muted, surface) >= GLASS_TEXT_MIN_CONTRAST
  );
}

/**
 * `surface` mixed toward `text` by `amount`, reduced in 0.5% steps until text and muted text stay
 * readable on it. A derived step therefore never needs a contrast fix and never warns.
 */
function fitSurfaceStep(colors: ThemeColors, amount: number): string {
  for (let a = amount; a > 0; a = Math.round((a - 0.005) * 1000) / 1000) {
    const candidate = mixHex(colors.surface, colors.text, a);
    if (readableOn(colors, candidate)) return candidate;
  }
  return colors.surface;
}

/**
 * Surface steps: the given color, else `surface` mixed up to 6% (step 2) or 12% (step 3) toward
 * `text`, reduced as far as needed to keep text and muted text at AA. Call it with the clamped colors.
 */
export function deriveSurfaces(
  colors: ThemeColors,
  given?: { readonly surface2?: string | undefined; readonly surface3?: string | undefined },
): { readonly surface2: string; readonly surface3: string } {
  return {
    surface2: given?.surface2 ?? fitSurfaceStep(colors, 0.06),
    surface3: given?.surface3 ?? fitSurfaceStep(colors, 0.12),
  };
}

/**
 * Heat default: `line` for 0, then `line` mixed 40/60/80/100% toward `accent`. (Mixing from `surface`
 * made level 1 nearly the same as level 0 on dark palettes, where `surface` sits just below `line`.)
 */
export function defaultHeat(colors: ThemeColors): HeatRamp {
  return [
    colors.line,
    mixHex(colors.line, colors.accent, 0.4),
    mixHex(colors.line, colors.accent, 0.6),
    mixHex(colors.line, colors.accent, 0.8),
    colors.accent,
  ];
}

/** Node-state defaults: `muted`, `accent`, `warn`, `success`. */
export function defaultStates(colors: ThemeColors): ThemeStates {
  return {
    locked: colors.muted,
    available: colors.accent,
    in_progress: colors.warn,
    done: colors.success,
  };
}

/**
 * The effective glass surface is the tint of `surface` over each backdrop color. If text or muted
 * text would fall below AA on any of them, the tint is raised just far enough (at tint 1 the glass
 * is the plain surface, which the contrast clamp already guarantees). Returns the tint to use.
 */
export function raiseGlassTint(
  colors: ThemeColors,
  backdropColors: readonly string[],
  requested: number,
): number {
  const passes = (tint: number) =>
    backdropColors.every((back) => {
      const effective = mixHex(back, colors.surface, tint);
      return (
        contrastRatio(colors.text, effective) >= GLASS_CHECK_CONTRAST &&
        contrastRatio(colors.muted, effective) >= GLASS_CHECK_CONTRAST
      );
    });
  if (passes(requested)) return requested;
  // Search upward in whole-percent steps starting above `requested` (the 1e-9 keeps an exact
  // percent from being skipped by float error); the result is a multiple of 0.01.
  for (let step = Math.floor(requested * 100 + 1e-9) + 1; step <= 100; step++) {
    if (passes(step / 100)) return step / 100;
  }
  return 1;
}

/**
 * Applies the derived defaults to every optional token and enforces contrast on glass. Returns the
 * resolved tokens plus plain-language warnings, which are all about glass (the file itself is never
 * changed); the caller shows them only while glass is not switched off.
 */
export function resolveThemeExtras(input: ThemeExtrasInput): {
  readonly extras: ThemeExtras;
  readonly warnings: readonly string[];
} {
  const { colors } = input;
  const warnings: string[] = [];

  const heat: HeatRamp =
    input.heat !== undefined && input.heat.length === 5
      ? [
          input.heat[0] ?? "",
          input.heat[1] ?? "",
          input.heat[2] ?? "",
          input.heat[3] ?? "",
          input.heat[4] ?? "",
        ]
      : defaultHeat(colors);
  const fallback = defaultStates(colors);
  const states: ThemeStates = {
    locked: input.states?.locked ?? fallback.locked,
    available: input.states?.available ?? fallback.available,
    in_progress: input.states?.in_progress ?? fallback.in_progress,
    done: input.states?.done ?? fallback.done,
  };

  let glass: ResolvedGlass | null = null;
  if (input.glass !== undefined) {
    const behind = input.backdrop?.stops ?? [colors.bg];
    const tint = raiseGlassTint(colors, behind, input.glass.tint);
    if (tint !== input.glass.tint) {
      warnings.push(
        `glass.tint is ${String(input.glass.tint)}, but text could fall below ${String(GLASS_TEXT_MIN_CONTRAST)}:1 on the glass over the backdrop; ` +
          `showing ${String(tint)} (the file is unchanged)`,
      );
    }
    glass = { ...input.glass, tint, requestedTint: input.glass.tint };
  }

  return {
    extras: {
      surface2: input.surface2,
      surface3: input.surface3,
      heat,
      states,
      glass,
      backdrop: input.backdrop ?? null,
    },
    warnings,
  };
}

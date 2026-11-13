import { clampThemeContrast, type ThemeColors } from "../domain/theme-contrast";
import { deriveSurfaces, resolveThemeExtras, type ThemeExtras } from "../domain/theme-tokens";
import type { ThemeFile } from "../formats/theme";

export interface ResolvedTheme {
  readonly name: string;
  readonly scheme: ThemeFile["scheme"];
  /** Colors after the contrast clamp: what the UI must paint with. */
  readonly colors: ThemeColors;
  /** Every font is resolved: `display` falls back to `ui`. */
  readonly font: { readonly ui: string; readonly mono: string; readonly display: string };
  /** Every radius is resolved: `lg` falls back to `md` + 4 (at most 32). */
  readonly radius: { readonly sm: number; readonly md: number; readonly lg: number };
  /** Surface steps, heat ramp, node states, glass and backdrop, with derived defaults (ADR 0015). */
  readonly extras: ThemeExtras;
}

export interface ResolveThemeResult {
  readonly theme: ResolvedTheme;
  /** Color contrast fixes: always shown. */
  readonly warnings: readonly string[];
  /** About glass only: shown while glass is not switched off in settings. */
  readonly glassWarnings: readonly string[];
}

/**
 * Turns a parsed theme file (any version, already migrated to the newest shape) into what the UI
 * paints with: contrast-clamped colors, derived defaults for every optional token, and glass whose
 * tint keeps text readable. The file itself is never changed.
 */
export function resolveTheme(name: string, file: ThemeFile): ResolveThemeResult {
  const c = file.colors;
  const base: ThemeColors = {
    bg: c.bg,
    surface: c.surface,
    line: c.line,
    text: c.text,
    muted: c.muted,
    accent: c.accent,
    focus: c.focus,
    success: c.success,
    warn: c.warn,
    danger: c.danger,
  };
  // Only surface steps the theme gives itself are clamped against; derived ones are fitted to the
  // (already clamped) colors, so a theme that sets none never gets a contrast warning from them.
  const given = { surface2: c.surface2, surface3: c.surface3 };
  const clamped = clampThemeContrast(base, given);
  const surfaces = deriveSurfaces(clamped.colors, given);
  const tokens = resolveThemeExtras({
    colors: clamped.colors,
    ...surfaces,
    heat: file.heat,
    states: file.states,
    glass: file.glass,
    backdrop: file.backdrop?.gradient,
  });
  return {
    theme: {
      name,
      scheme: file.scheme,
      colors: clamped.colors,
      font: { ui: file.font.ui, mono: file.font.mono, display: file.font.display ?? file.font.ui },
      radius: {
        sm: file.radius.sm,
        md: file.radius.md,
        lg: file.radius.lg ?? Math.min(32, file.radius.md + 4),
      },
      extras: tokens.extras,
    },
    warnings: clamped.warnings.map((w) =>
      w.unresolved === true
        ? `${w.token} has contrast ${w.ratio.toFixed(1)}:1 on ${w.against}, below ${String(w.required)}:1, and cannot be fixed without breaking another background; ` +
          `check the palette (the file is unchanged)`
        : `${w.token} has contrast ${w.ratio.toFixed(1)}:1 on ${w.against}, below ${String(w.required)}:1; ` +
          `showing an adjusted color (the file is unchanged)`,
    ),
    glassWarnings: tokens.warnings,
  };
}

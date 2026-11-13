import { domain, type app } from "@questify/core";

/**
 * The CSS custom properties a resolved theme always defines. Components use these, never literals.
 * Glass and the backdrop are separate (`glassCssVars`, `backdropCssVar`): they may be absent.
 */
export function themeToCssVars(theme: app.ResolvedTheme): Record<string, string> {
  const vars: Record<string, string> = {
    "--font-ui": theme.font.ui,
    "--font-mono": theme.font.mono,
    "--font-display": theme.font.display,
    "--radius-sm": `${String(theme.radius.sm)}px`,
    "--radius-md": `${String(theme.radius.md)}px`,
    "--radius-lg": `${String(theme.radius.lg)}px`,
    "--color-surface2": theme.extras.surface2,
    "--color-surface3": theme.extras.surface3,
    "--state-locked": theme.extras.states.locked,
    "--state-available": theme.extras.states.available,
    "--state-in-progress": theme.extras.states.in_progress,
    "--state-done": theme.extras.states.done,
  };
  for (const token of Object.keys(theme.colors) as (keyof domain.ThemeColors)[]) {
    vars[`--color-${token}`] = theme.colors[token];
  }
  theme.extras.heat.forEach((color, level) => {
    vars[`--heat-${String(level)}`] = color;
  });
  return vars;
}

/** Whether liquid glass is shown: the theme has it, the setting allows it, and the OS does not ask for less transparency. */
export function glassActive(
  theme: app.ResolvedTheme,
  setting: "auto" | "off",
  reducedTransparency: boolean,
): boolean {
  return theme.extras.glass !== null && setting !== "off" && !reducedTransparency;
}

/** Every custom property that may be absent; the binder removes the ones a theme does not set. */
export const OPTIONAL_CSS_VARS: readonly string[] = [
  "--glass-bg",
  "--glass-blur",
  "--glass-saturate",
  "--glass-edge",
  "--glass-shadow",
  "--backdrop",
];

/**
 * Percent for color-mix as a whole number, rounded UP: a tint that was checked for contrast at
 * 55.4% must never be painted at 55% (more transparent than what was verified). The tiny
 * tolerance keeps an exact percent such as 0.62 from becoming 63 through float error.
 */
const pct = (fraction: number): string => String(Math.ceil(fraction * 100 - 1e-9));

/**
 * The glass properties for a theme that has glass (empty otherwise). Colors are mixed from the
 * theme's own tokens, so a theme change restyles the glass too.
 */
export function glassCssVars(theme: app.ResolvedTheme): Record<string, string> {
  const glass = theme.extras.glass;
  if (glass === null) return {};
  const { surface, text, bg } = theme.colors;
  // A neutral dark derived from the background, so the shadow works on light and dark themes.
  const shadowColor = domain.mixHex(bg, "#000000", 0.7);
  return {
    "--glass-bg": `color-mix(in srgb, ${surface} ${pct(glass.tint)}%, transparent)`,
    "--glass-blur": `${String(glass.blur)}px`,
    "--glass-saturate": `${String(glass.saturate)}%`,
    "--glass-edge": `color-mix(in srgb, ${text} ${pct(glass.edge * 0.3)}%, transparent)`,
    "--glass-shadow": `0 10px 32px color-mix(in srgb, ${shadowColor} ${pct(glass.shadow * 0.45)}%, transparent)`,
  };
}

/** The window background gradient, or null for the flat `bg`. */
export function backdropCssVar(theme: app.ResolvedTheme): string | null {
  const backdrop = theme.extras.backdrop;
  if (backdrop === null) return null;
  return `linear-gradient(${String(backdrop.angle)}deg, ${backdrop.stops.join(", ")})`;
}

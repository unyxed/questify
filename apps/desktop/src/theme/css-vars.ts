import type { app, domain } from "@questify/core";

/** The CSS custom properties a resolved theme defines. Components use these, never literals. */
export function themeToCssVars(theme: app.ResolvedTheme): Record<string, string> {
  const vars: Record<string, string> = {
    "--font-ui": theme.font.ui,
    "--font-mono": theme.font.mono,
    "--radius-sm": `${String(theme.radius.sm)}px`,
    "--radius-md": `${String(theme.radius.md)}px`,
  };
  for (const token of Object.keys(theme.colors) as (keyof domain.ThemeColors)[]) {
    vars[`--color-${token}`] = theme.colors[token];
  }
  return vars;
}

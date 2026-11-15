import type { app } from "@questify/core";
import type { AdaptiveDegradation } from "../motion/adaptive-degradation";
import {
  OPTIONAL_CSS_VARS,
  backdropCssVar,
  glassActive,
  glassCssVars,
  themeToCssVars,
} from "./css-vars";
import { resolveReduceMotion } from "./use-reduce-motion";

/** Paints the current theme onto <html> and keeps the page's motion and glass preferences in sync. */
function apply(
  shell: app.ShellConfig,
  reducedMotionQuery: MediaQueryList,
  reducedTransparencyQuery: MediaQueryList,
  degradation?: AdaptiveDegradation,
): void {
  const { theme, settings } = shell.state;
  const root = document.documentElement;
  const glassOn =
    glassActive(theme, settings.glass, reducedTransparencyQuery.matches) &&
    (degradation ? degradation.isGlassAllowed : true);
  const vars: Record<string, string> = themeToCssVars(theme);
  if (glassOn) Object.assign(vars, glassCssVars(theme));
  const backdrop = backdropCssVar(theme);
  if (backdrop !== null) vars["--backdrop"] = backdrop;

  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  // A property the new theme does not set must not linger from the previous one.
  for (const name of OPTIONAL_CSS_VARS) {
    if (!(name in vars)) root.style.removeProperty(name);
  }
  root.dataset["theme"] = theme.scheme;
  root.dataset["glass"] = glassOn ? "on" : "off";
  root.style.colorScheme = theme.scheme;
  const reduce = resolveReduceMotion(settings.reduceMotion, reducedMotionQuery.matches);
  root.dataset["reduceMotion"] = String(reduce);
}

/**
 * Applies the theme before first paint and on every change. Also feeds OS light/dark changes to the
 * config. Returns a function that stops listening.
 */
export function bindDocument(
  shell: app.ShellConfig,
  degradation?: AdaptiveDegradation,
): () => void {
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const transparencyQuery = window.matchMedia("(prefers-reduced-transparency: reduce)");
  const update = () => {
    apply(shell, motionQuery, transparencyQuery, degradation);
  };
  const onScheme = () => {
    void shell.setOsScheme(darkQuery.matches ? "dark" : "light");
  };
  update();
  const unsubscribeShell = shell.subscribe(update);
  const unsubscribeDegradation = degradation?.subscribe(update);
  darkQuery.addEventListener("change", onScheme);
  motionQuery.addEventListener("change", update);
  transparencyQuery.addEventListener("change", update);
  return () => {
    unsubscribeShell();
    unsubscribeDegradation?.();
    darkQuery.removeEventListener("change", onScheme);
    motionQuery.removeEventListener("change", update);
    transparencyQuery.removeEventListener("change", update);
  };
}

export function currentOsScheme(): app.Scheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

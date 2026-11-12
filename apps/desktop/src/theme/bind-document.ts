import type { app } from "@questify/core";
import { themeToCssVars } from "./css-vars";
import { resolveReduceMotion } from "./use-reduce-motion";

/** Paints the current theme onto <html> and keeps the page's motion preference in sync. */
function apply(shell: app.ShellConfig, reducedMotionQuery: MediaQueryList): void {
  const { theme, settings } = shell.state;
  const root = document.documentElement;
  for (const [name, value] of Object.entries(themeToCssVars(theme))) {
    root.style.setProperty(name, value);
  }
  root.dataset["theme"] = theme.scheme;
  root.style.colorScheme = theme.scheme;
  const reduce = resolveReduceMotion(settings.reduceMotion, reducedMotionQuery.matches);
  root.dataset["reduceMotion"] = String(reduce);
}

/**
 * Applies the theme before first paint and on every change. Also feeds OS light/dark changes to the
 * config. Returns a function that stops listening.
 */
export function bindDocument(shell: app.ShellConfig): () => void {
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const update = () => {
    apply(shell, motionQuery);
  };
  const onScheme = () => {
    void shell.setOsScheme(darkQuery.matches ? "dark" : "light");
  };
  update();
  const unsubscribe = shell.subscribe(update);
  darkQuery.addEventListener("change", onScheme);
  motionQuery.addEventListener("change", update);
  return () => {
    unsubscribe();
    darkQuery.removeEventListener("change", onScheme);
    motionQuery.removeEventListener("change", update);
  };
}

export function currentOsScheme(): app.Scheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

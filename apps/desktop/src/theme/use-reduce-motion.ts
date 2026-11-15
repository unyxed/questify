import type { formats } from "@questify/core";
import { useSyncExternalStore } from "react";
import { useShellState } from "../shell/context";

/** The one rule for reduce-motion: the setting, else the operating system preference. */
export function resolveReduceMotion(
  setting: formats.Settings["reduceMotion"],
  osPrefersReduced: boolean,
): boolean {
  return setting === "system" ? osPrefersReduced : setting === "on";
}

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(listener: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", listener);
  return () => {
    query.removeEventListener("change", listener);
  };
}

/** True when animation should be replaced by instant state changes. Updates live. */
export function useReduceMotion(): boolean {
  const { settings } = useShellState();
  const os = useSyncExternalStore(
    subscribe,
    () =>
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia(QUERY).matches
        : false,
    () => false,
  );
  return resolveReduceMotion(settings.reduceMotion, os);
}

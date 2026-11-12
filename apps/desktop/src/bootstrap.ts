import { createElement, type ReactElement } from "react";
import { Shell } from "./shell/Shell";

/**
 * Composition root. The only place where adapters (Tauri-backed) are wired into core services.
 * Empty for M0.1; real wiring arrives with the steps that add ports.
 */
export function bootstrap(): ReactElement {
  return createElement(Shell);
}

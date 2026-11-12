/**
 * @questify/core: pure domain, formats, ports and app services.
 * No DOM, no Tauri, no I/O, no clock, no randomness (see docs/architecture.md).
 */
export * as domain from "./domain/index";
export * as formats from "./formats/index";
export * as ports from "./ports/index";
export * as app from "./app/index";
export * as testing from "./testing/index";

export const CORE_PACKAGE = "@questify/core" as const;

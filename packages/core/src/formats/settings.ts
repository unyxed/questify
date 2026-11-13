import { z } from "zod";
import { parseJsonWith, type ParseResult } from "./parse";

/** A theme or layout name is a file name, never a path. */
export const fileNameSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/,
    "must be a file name like my-theme (letters, digits, - and _)",
  );

/** settings.json: UI settings. Every field has a default, so `{}` is valid. Format version 1. */
export const SettingsSchema = z.strictObject({
  $schema: z.string().optional(),
  format_version: z
    .literal(1, { error: "unsupported format_version (this app reads version 1)" })
    .default(1),
  theme: z.enum(["system", "light", "dark"]).default("system"),
  themes: z
    .strictObject({
      light: fileNameSchema.default("default-light"),
      dark: fileNameSchema.default("default-dark"),
    })
    .default({ light: "default-light", dark: "default-dark" }),
  layout: fileNameSchema.default("study"),
  reduceMotion: z.enum(["system", "on", "off"]).default("system"),
  /** Liquid glass (ADR 0015): `auto` lets the theme decide (and the OS reduced-transparency preference win), `off` is always flat. */
  glass: z.enum(["auto", "off"]).default("auto"),
  /** The built-in quest editor (docs/spec/ui-screens.md). Added in M2.4; optional with defaults. */
  editor: z
    .strictObject({
      vim: z.boolean().default(false),
      /** A smooth, animated caret. Always a plain caret under reduce-motion. */
      animatedCaret: z.boolean().default(true),
    })
    .default({ vim: false, animatedCaret: true }),
});

export type Settings = z.infer<typeof SettingsSchema>;
export type EditorSettings = Settings["editor"];

export function parseSettingsFile(text: string): ParseResult<Settings> {
  return parseJsonWith(text, SettingsSchema, "settings file");
}

import { z } from "zod";
import { normalizeHex } from "../domain/color";
import { parseJsonWith, type ParseResult } from "./parse";

const hex = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "expected a color like #1a2b3c")
  .transform(normalizeHex);

/** themes/*.json: one palette for one scheme (light or dark). Format version 1. */
export const ThemeFileSchema = z.strictObject({
  $schema: z.string().optional(),
  format_version: z.literal(1, { error: "unsupported format_version (this app reads version 1)" }),
  name: z.string().min(1).max(80),
  scheme: z.enum(["light", "dark"]),
  colors: z.strictObject({
    bg: hex,
    surface: hex,
    line: hex,
    text: hex,
    muted: hex,
    accent: hex,
    focus: hex,
    success: hex,
    warn: hex,
    danger: hex,
  }),
  font: z.strictObject({ ui: z.string().min(1), mono: z.string().min(1) }),
  radius: z.strictObject({ sm: z.number().min(0).max(32), md: z.number().min(0).max(32) }),
});

export type ThemeFile = z.infer<typeof ThemeFileSchema>;

export function parseThemeFile(text: string): ParseResult<ThemeFile> {
  return parseJsonWith(text, ThemeFileSchema, "theme file");
}

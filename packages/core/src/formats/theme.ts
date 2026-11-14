import { z } from "zod";
import { normalizeHex } from "../domain/color";
import { themeAssetNameProblem } from "../domain/theme-assets";
import { fileProblem, validateWith, type ParseResult } from "./parse";

const hex = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "expected a color like #1a2b3c")
  .transform(normalizeHex);

const colors = {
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
};

const artFile = z.string().superRefine((value, ctx) => {
  const problem = themeAssetNameProblem(value);
  if (problem !== null) ctx.addIssue({ code: "custom", message: `image file name ${problem}` });
});

/** One art slot (ADR 0016): a plain file name in the theme's assets folder, required alt text, optional scrim floor. */
const artSlot = z.strictObject({
  file: artFile,
  alt: z.string().min(1).max(200),
  scrim: z.number().min(0).max(1).optional(),
});

/** themes/*.json, format version 1: one palette for one scheme (light or dark). Read and migrated, never written. */
export const ThemeFileV1Schema = z.strictObject({
  $schema: z.string().optional(),
  format_version: z.literal(1),
  name: z.string().min(1).max(80),
  scheme: z.enum(["light", "dark"]),
  colors: z.strictObject(colors),
  font: z.strictObject({ ui: z.string().min(1), mono: z.string().min(1) }),
  radius: z.strictObject({ sm: z.number().min(0).max(32), md: z.number().min(0).max(32) }),
});

/**
 * themes/*.json, format version 2 (ADR 0015). Version 1 plus optional groups, each with a derived
 * default (docs/spec/customization.md): surface steps, heat ramp, node-state colors, a display
 * font, a large radius, liquid glass and a backdrop gradient. Unknown keys stay errors.
 */
export const ThemeFileSchema = z.strictObject({
  $schema: z.string().optional(),
  format_version: z.literal(2),
  name: z.string().min(1).max(80),
  scheme: z.enum(["light", "dark"]),
  colors: z.strictObject({ ...colors, surface2: hex.optional(), surface3: hex.optional() }),
  heat: z.tuple([hex, hex, hex, hex, hex]).optional(),
  states: z
    .strictObject({
      locked: hex.optional(),
      available: hex.optional(),
      in_progress: hex.optional(),
      done: hex.optional(),
    })
    .optional(),
  font: z.strictObject({
    ui: z.string().min(1),
    mono: z.string().min(1),
    display: z.string().min(1).optional(),
  }),
  radius: z.strictObject({
    sm: z.number().min(0).max(32),
    md: z.number().min(0).max(32),
    lg: z.number().min(0).max(32).optional(),
  }),
  /** Present means liquid glass is on for this theme (unless the glass setting says off). */
  glass: z
    .strictObject({
      blur: z.number().min(0).max(40).default(24),
      saturate: z.number().min(100).max(250).default(160),
      tint: z.number().min(0.3).max(0.95).default(0.55),
      edge: z.number().min(0).max(1).default(0.35),
      shadow: z.number().min(0).max(1).default(0.35),
    })
    .optional(),
  backdrop: z
    .strictObject({
      gradient: z.strictObject({
        stops: z.array(hex).min(2).max(4),
        angle: z.number().min(0).max(360).default(135),
      }),
    })
    .optional(),
  /** Image slots; the files live in `themes/<name>/assets/` (theme folders only). */
  art: z
    .strictObject({
      portrait: artSlot.optional(),
      card: artSlot.optional(),
      background: artSlot.optional(),
    })
    .optional(),
});

/** The newest shape. Older versions are migrated to it in memory. */
export type ThemeFile = z.infer<typeof ThemeFileSchema>;

/** Version 1 to 2 is purely additive: the same content with the new groups absent (so defaults apply). */
function migrateV1(v1: z.infer<typeof ThemeFileV1Schema>): ThemeFile {
  return { ...v1, format_version: 2 };
}

function versionOf(raw: unknown): unknown {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? (raw as { format_version?: unknown }).format_version
    : undefined;
}

/**
 * Reads a theme file of version 1 or 2 (version 1 is migrated in memory; the file on disk is never
 * rewritten). Any other version is refused with a clear message.
 */
export function parseThemeFile(text: string): ParseResult<ThemeFile> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fileProblem("theme file is not valid JSON");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return fileProblem("theme file must be a JSON object");
  }
  const version = versionOf(raw);
  if (version === 1) {
    const result = validateWith(raw, ThemeFileV1Schema, "theme file");
    return result.ok ? { ok: true, value: migrateV1(result.value) } : result;
  }
  if (version === 2) return validateWith(raw, ThemeFileSchema, "theme file");
  const message = "unsupported format_version (this app reads versions 1 and 2)";
  return {
    ok: false,
    errors: [`format_version: ${message}`],
    issues: [{ field: "format_version", message }],
  };
}

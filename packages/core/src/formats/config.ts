import { parse } from "smol-toml";
import { z } from "zod";
import { validateWith, type ParseResult } from "./parse";

/** A WSL distro name such as `archlinux` or `Ubuntu-22.04`; never a path. */
const distroName = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, "must be a distro name like Ubuntu-22.04");

/** config.toml: app configuration. Every field has a default, so an empty file is valid. Version 1. */
export const ConfigSchema = z.strictObject({
  $schema: z.string().optional(),
  format_version: z
    .literal(1, { error: "unsupported format_version (this app reads version 1)" })
    .default(1),
  logging: z
    .strictObject({ level: z.enum(["debug", "info", "warn", "error"]).default("info") })
    .default({ level: "info" }),
  targets: z
    .strictObject({
      linux: z.strictObject({ distro: distroName.optional() }).default({}),
    })
    .default({ linux: {} }),
});

export type Config = z.infer<typeof ConfigSchema>;

export function parseConfigFile(text: string): ParseResult<Config> {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message.split("\n")[0] : "";
    return {
      ok: false,
      errors: [`config file is not valid TOML${detail ? `: ${detail}` : ""}`],
    };
  }
  return validateWith(raw, ConfigSchema, "config file");
}

import { z } from "zod";
import type { ParseResult } from "./parse";
import { parseTomlWith } from "./toml";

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
  library: z
    .strictObject({
      /** Folders that contain course folders. `~` means the home folder. Empty = the default. */
      roots: z.array(z.string().min(1, "must not be empty")).default([]),
    })
    .default({ roots: [] }),
});

export type Config = z.infer<typeof ConfigSchema>;

export function parseConfigFile(text: string): ParseResult<Config> {
  return parseTomlWith(text, ConfigSchema, "config file");
}

import { z } from "zod";
import type { ParseResult } from "./parse";
import { parseTomlWith, stringifyToml } from "./toml";

/** A WSL distro name such as `Ubuntu-22.04` or `Debian`; never a path. */
const distroName = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, "must be a distro name like Ubuntu-22.04");

export const AIProviderNameSchema = z.enum([
  "none",
  "claude_code_cli",
  "codex_cli",
  "opencode_cli",
  "antigravity_cli",
  "openai_compat_http",
  "anthropic_http",
]);
export type AIProviderName = z.infer<typeof AIProviderNameSchema>;

export const OpenAiCompatHttpConfigSchema = z.strictObject({
  base_url: z.url().default("http://localhost:11434/v1"),
  model: z.string().min(1).default("qwen2.5-coder:7b"),
  api_key_env: z.string().min(1).default("OPENAI_API_KEY"),
});
export type OpenAiCompatHttpConfig = z.infer<typeof OpenAiCompatHttpConfigSchema>;

export const AnthropicHttpConfigSchema = z.strictObject({
  model: z.string().min(1).default("claude-sonnet-5-5"),
  api_key_env: z.string().min(1).default("ANTHROPIC_API_KEY"),
});
export type AnthropicHttpConfig = z.infer<typeof AnthropicHttpConfigSchema>;

export const AIConfigSchema = z.strictObject({
  provider: AIProviderNameSchema.default("none"),
  timeout_seconds: z.number().int().min(1).max(300).default(60),
  openai_compat_http: OpenAiCompatHttpConfigSchema.optional(),
  anthropic_http: AnthropicHttpConfigSchema.optional(),
});
export type AIConfig = z.infer<typeof AIConfigSchema>;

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
      linux: z
        .strictObject({
          distro: distroName.optional(),
          /** Per-course distro overrides: the course folder name → the distro to run it in. */
          courses: z.record(z.string().min(1), distroName).optional(),
        })
        .default({}),
    })
    .default({ linux: {} }),
  library: z
    .strictObject({
      /** Folders that contain course folders. `~` means the home folder. Empty = the default. */
      roots: z.array(z.string().min(1, "must not be empty")).default([]),
    })
    .default({ roots: [] }),
  ai: AIConfigSchema.default({ provider: "none", timeout_seconds: 60 }),
});

export type Config = z.infer<typeof ConfigSchema>;

export function parseConfigFile(text: string): ParseResult<Config> {
  return parseTomlWith(text, ConfigSchema, "config file");
}

export function serializeConfigFile(config: Config): string {
  return stringifyToml(config);
}

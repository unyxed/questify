import { parse } from "smol-toml";
import type { z } from "zod";
import { validateWith, type ParseResult } from "./parse";

/** Parses TOML text and validates it with a zod schema. `what` names the file in messages. */
export function parseTomlWith<T>(text: string, schema: z.ZodType<T>, what: string): ParseResult<T> {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message.split("\n")[0] : "";
    return {
      ok: false,
      errors: [`${what} is not valid TOML${detail ? `: ${detail}` : ""}`],
    };
  }
  return validateWith(raw, schema, what);
}

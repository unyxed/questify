import { parse, stringify } from "smol-toml";
import type { z } from "zod";
import { fileProblem, validateWith, type ParseResult } from "./parse";

/** Parses TOML text and validates it with a zod schema. `what` names the file in messages. */
export function parseTomlWith<T>(text: string, schema: z.ZodType<T>, what: string): ParseResult<T> {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message.split("\n")[0] : "";
    return fileProblem(`${what} is not valid TOML${detail ? `: ${detail}` : ""}`);
  }
  return validateWith(raw, schema, what);
}

/** Serializes an object or record to TOML text. */
export function stringifyToml(value: unknown): string {
  return stringify(value);
}

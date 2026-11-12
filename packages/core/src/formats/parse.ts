import type { z } from "zod";

/** Result of reading a user-space file: a value, or plain-language problems (never a stack trace). */
export type ParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: readonly string[] };

/** Validates already-parsed data with a zod schema. `what` names the file in messages. */
export function validateWith<T>(raw: unknown, schema: z.ZodType<T>, what: string): ParseResult<T> {
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((issue) => {
      const where = issue.path.length > 0 ? issue.path.map(String).join(".") : what;
      return `${where}: ${issue.message}`;
    }),
  };
}

/** Parses JSON text and validates it with a zod schema. `what` names the file in messages. */
export function parseJsonWith<T>(text: string, schema: z.ZodType<T>, what: string): ParseResult<T> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: [`${what} is not valid JSON`] };
  }
  return validateWith(raw, schema, what);
}

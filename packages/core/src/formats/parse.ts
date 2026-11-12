import type { z } from "zod";

/** One problem in a file: where (a field path like `hints.0.tier`, or null) and what, in plain words. */
export interface ParseIssue {
  readonly field: string | null;
  readonly message: string;
}

/** Result of reading a file: a value, or plain-language problems (never a stack trace). */
export type ParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      /** The same problems as one line each: `field: message`. */
      readonly errors: readonly string[];
      readonly issues: readonly ParseIssue[];
    };

/** A failed result for a problem that is about the whole file (bad syntax, not a field). */
export function fileProblem(message: string): ParseResult<never> {
  return { ok: false, errors: [message], issues: [{ field: null, message }] };
}

/** Validates already-parsed data with a zod schema. `what` names the file in messages. */
export function validateWith<T>(raw: unknown, schema: z.ZodType<T>, what: string): ParseResult<T> {
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  const issues = result.error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.map(String).join(".") : null,
    message: issue.message,
  }));
  return {
    ok: false,
    errors: issues.map((i) => `${i.field ?? what}: ${i.message}`),
    issues,
  };
}

/** Parses JSON text and validates it with a zod schema. `what` names the file in messages. */
export function parseJsonWith<T>(text: string, schema: z.ZodType<T>, what: string): ParseResult<T> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fileProblem(`${what} is not valid JSON`);
  }
  return validateWith(raw, schema, what);
}

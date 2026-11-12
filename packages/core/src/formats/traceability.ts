import { z } from "zod";
import { formatVersion1, nonEmpty } from "./common";
import type { ParseResult } from "./parse";
import { parseTomlWith } from "./toml";

const behavior = z.strictObject({
  id: nonEmpty,
  text: nonEmpty,
  /** Pointer into the course source this behavior comes from, e.g. `python-docs: 5.1`. */
  source: nonEmpty,
  /** Names of the tests that check this behavior. */
  tests: z.array(nonEmpty).min(1),
});

/** traceability.toml: which test checks which behavior of the README (docs/spec/test-quality.md). */
export const TraceabilityFileSchema = z
  .strictObject({
    format_version: formatVersion1,
    behaviors: z.array(behavior).default([]),
  })
  .refine((t) => new Set(t.behaviors.map((b) => b.id)).size === t.behaviors.length, {
    message: "behavior ids must be unique",
    path: ["behaviors"],
  });

export type Traceability = z.infer<typeof TraceabilityFileSchema>;

export function parseTraceabilityFile(text: string): ParseResult<Traceability> {
  return parseTomlWith(text, TraceabilityFileSchema, "traceability file");
}

import { z } from "zod";
import {
  difficulty,
  executionTarget,
  formatVersion1,
  nonEmpty,
  provenance,
  skillId,
  slug,
} from "./common";
import type { ParseResult } from "./parse";
import { parseTomlWith } from "./toml";

/** A teaching step shown before the practice. Video steps may be bounded to a segment. */
const videoStep = z
  .strictObject({
    type: z.literal("video"),
    location: nonEmpty,
    start: z.number().min(0).optional(),
    end: z.number().min(0).optional(),
    note: z.string().optional(),
  })
  .refine((s) => (s.start === undefined) === (s.end === undefined), {
    message: "start and end must be given together",
  })
  .refine((s) => s.start === undefined || s.end === undefined || s.end > s.start, {
    message: "end must be after start",
  });

const urlStep = z.strictObject({
  type: z.literal("url"),
  location: nonEmpty,
  note: z.string().optional(),
});

const fileStep = z.strictObject({
  type: z.literal("file"),
  location: nonEmpty,
  note: z.string().optional(),
});

/** Inline reading: the text is the `note`. */
const textStep = z.strictObject({ type: z.literal("text"), note: nonEmpty });

const step = z.discriminatedUnion("type", [videoStep, urlStep, fileStep, textStep]);

const hint = z.strictObject({
  tier: z.number().int().min(1).max(3),
  text: nonEmpty,
});

const run = z.strictObject({
  preset: nonEmpty.optional(),
  language: nonEmpty.optional(),
  command: z.array(nonEmpty).min(1).optional(),
  timeout_seconds: z.number().int().min(1).max(120).default(20),
  target: executionTarget.optional(),
  edit: z.array(nonEmpty).min(1),
});

/** lesson.toml (docs/spec/lesson-format.md). Cross-file rules live in the validator (M1.3). */
export const LessonFileSchema = z.strictObject({
  format_version: formatVersion1,
  id: slug,
  title: nonEmpty.max(120),
  kind: z.enum(["code", "chapter", "quiz", "project"]),
  concept: nonEmpty.max(200),
  difficulty,
  estimated_minutes: z.number().int().positive().max(600),
  xp: z.number().int().positive(),
  xp_rationale: nonEmpty,
  provenance: z.strictObject({ teaching: provenance, practice: provenance }),
  sources: z.array(z.strictObject({ ref: slug, location: nonEmpty })).default([]),
  run: run.optional(),
  hints: z.array(hint).default([]),
  skills: z.array(z.strictObject({ id: skillId, share: z.number().gt(0).max(1) })).default([]),
  steps: z.array(step).default([]),
});

export type Lesson = z.infer<typeof LessonFileSchema>;
export type Step = Lesson["steps"][number];
export type Hint = Lesson["hints"][number];

export function parseLessonFile(text: string): ParseResult<Lesson> {
  return parseTomlWith(text, LessonFileSchema, "lesson file");
}

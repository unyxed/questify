import { z } from "zod";
import {
  executionTarget,
  folderName,
  formatVersion1,
  nonEmpty,
  provenance,
  semver,
  slug,
} from "./common";
import type { ParseResult } from "./parse";
import { parseTomlWith } from "./toml";

const tool = z.strictObject({
  name: nonEmpty,
  /** The command that proves the tool is installed: an argument list, never a shell string. */
  check: z.array(nonEmpty).min(1),
  min_version: nonEmpty.optional(),
});

/** Where the teaching comes from: a pointer plus provenance, never a copy (ADR 0005). */
const source = z.strictObject({
  id: slug,
  title: nonEmpty,
  kind: z.enum(["book", "docs", "video", "course", "notes", "other"]),
  location: nonEmpty,
  license: nonEmpty,
  provenance,
  retrieved_on: z
    .string({ error: 'must be a date in quotes like "2026-11-12"' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date like 2026-11-12 (in quotes)")
    .optional(),
});

/** A group of lessons in order, by lesson folder name. */
const courseChapter = z.strictObject({
  id: slug,
  title: nonEmpty,
  lessons: z.array(folderName).min(1),
});

/** course.toml (docs/spec/course-format.md). Cross-file rules live in the validator (M1.3). */
export const CourseFileSchema = z.strictObject({
  format_version: formatVersion1,
  id: slug,
  title: nonEmpty.max(120),
  version: semver,
  language: nonEmpty.optional(),
  summary: z.string().default(""),
  requires: z
    .strictObject({
      tools: z.array(tool).default([]),
      gpu: z.boolean().default(false),
    })
    .default({ tools: [], gpu: false }),
  run: z.strictObject({ target: executionTarget.optional() }).optional(),
  sources: z.array(source).default([]),
  chapters: z.array(courseChapter).default([]),
  prerequisites: z.strictObject({ courses: z.array(slug).default([]) }).default({ courses: [] }),
});

export type Course = z.infer<typeof CourseFileSchema>;
export type Source = Course["sources"][number];

export function parseCourseFile(text: string): ParseResult<Course> {
  return parseTomlWith(text, CourseFileSchema, "course file");
}

import { z } from "zod";
import { difficulty, formatVersion1, nonEmpty, slug } from "./common";
import type { ParseResult } from "./parse";
import { parseTomlWith } from "./toml";

const chapter = z
  .strictObject({
    id: slug,
    title: nonEmpty,
    start: z.number().min(0),
    end: z.number().min(0),
    concept: nonEmpty,
    summary: z.string().default(""),
    key_terms: z.array(nonEmpty).default([]),
    difficulty,
    estimated_practice_minutes: z.number().int().positive(),
    quest: nonEmpty,
  })
  .refine((c) => c.end > c.start, { message: "end must be after start" });

/** chapters.toml: a long video cut into chapters (docs/spec/video-chaptering.md). */
export const ChaptersFileSchema = z.strictObject({
  format_version: formatVersion1,
  video: nonEmpty,
  duration: z.number().positive(),
  chapters: z.array(chapter).default([]),
});

export type ChaptersFile = z.infer<typeof ChaptersFileSchema>;
export type Chapter = ChaptersFile["chapters"][number];

export function parseChaptersFile(text: string): ParseResult<ChaptersFile> {
  return parseTomlWith(text, ChaptersFileSchema, "chapters file");
}

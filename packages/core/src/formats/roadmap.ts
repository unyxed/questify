import { z } from "zod";
import { formatVersion1, nonEmpty, slug } from "./common";
import type { ParseResult } from "./parse";
import { parseTomlWith, stringifyToml } from "./toml";

export const NodeKindSchema = z.enum(["course", "lesson", "skill", "milestone"]);
export type NodeKind = z.infer<typeof NodeKindSchema>;

/**
 * A single goal or step in a roadmap (docs/spec/roadmap-format.md).
 */
export const RoadmapNodeSchema = z.strictObject({
  id: slug,
  title: nonEmpty.max(120),
  kind: NodeKindSchema,
  ref: nonEmpty.optional(),
  requires: z.array(slug).default([]),
  lane: slug.optional(),
  group: slug.optional(),
  hours: z.number().positive().optional(),
});
export type RoadmapNode = z.infer<typeof RoadmapNodeSchema>;

/**
 * ~/questify/roadmaps/<id>.toml format version 1 (docs/spec/roadmap-format.md).
 */
export const RoadmapFileSchema = z.strictObject({
  format_version: formatVersion1,
  id: slug,
  title: nonEmpty.max(120),
  goal: nonEmpty.max(200),
  nodes: z.array(RoadmapNodeSchema).default([]),
});
export type RoadmapFile = z.infer<typeof RoadmapFileSchema>;

/**
 * Parses roadmap TOML text and validates it against RoadmapFileSchema.
 */
export function parseRoadmapFile(text: string): ParseResult<RoadmapFile> {
  return parseTomlWith(text, RoadmapFileSchema, "roadmap file");
}

/**
 * Serializes a roadmap file object to TOML text.
 */
export function stringifyRoadmapFile(roadmap: RoadmapFile): string {
  return stringifyToml(roadmap);
}

import { z } from "zod";
import { formatVersion1, nonEmpty, skillId } from "./common";
import type { ParseResult } from "./parse";
import { parseTomlWith } from "./toml";

const skill = z
  .strictObject({
    id: skillId,
    title: nonEmpty,
    domain: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be a domain like python or systems"),
    parents: z.array(skillId).default([]),
    description: z.string().default(""),
    /** Skill XP at which the node is Master (tiers sit at 20/45/70/100%); docs/spec/skill-tree.md. */
    target_xp: z.number().int().positive(),
  })
  .refine((s) => !s.parents.includes(s.id), {
    message: "a skill cannot be its own parent",
    path: ["parents"],
  });

/** skills.toml: the skill nodes a course contributes to the global tree. */
export const SkillsFileSchema = z.strictObject({
  format_version: formatVersion1,
  skills: z.array(skill).default([]),
});

export type SkillsFile = z.infer<typeof SkillsFileSchema>;
export type Skill = SkillsFile["skills"][number];

export function parseSkillsFile(text: string): ParseResult<SkillsFile> {
  return parseTomlWith(text, SkillsFileSchema, "skills file");
}

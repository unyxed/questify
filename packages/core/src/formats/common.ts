import { z } from "zod";

/** Every on-disk format starts at version 1; a newer version is refused with this message. */
export const formatVersion1 = z.literal(1, {
  error: "unsupported format_version (this app reads version 1)",
});

export const nonEmpty = z.string().min(1, "must not be empty");

/** Lowercase letters, digits and dashes: `hello-lists`. Used for course, lesson and chapter ids. */
export const slug = z
  .string()
  .min(1)
  .max(64)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "must be a slug like my-course (lowercase letters, digits, -)",
  );

/** Dotted skill ids such as `python.lists.copying` or `systems.memory.pointer-aliasing`. */
export const skillId = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/, "must be a skill id like python.lists.copying");

export const semver = z
  .string()
  .regex(
    /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/,
    "must be a version like 1.2.3",
  );

/** A folder name inside a course (`01-grow`): never a path. */
export const folderName = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, "must be a folder name like 01-grow, not a path");

/** How a piece of content was produced (ADR 0005). */
export const provenance = z.enum(["human", "ai-assisted", "ai-written"]);

/** Where a lesson runs (ADR 0013). Courses never name a distro. */
export const executionTarget = z.enum(["host", "linux"]);

/** 1 (restates basics) to 5 (integrates several concepts): the XP rubric in lesson-format.md. */
export const difficulty = z.number().int().min(1).max(5);

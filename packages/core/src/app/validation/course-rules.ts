import type { LoadedCourse } from "../course-library";
import type { Finding } from "./types";

/** Course-level rules plus the lesson rules that look across lessons (L002 uniqueness). */
export function courseFindings(loaded: LoadedCourse): Finding[] {
  const out: Finding[] = [];
  const add = (
    rule: string,
    file: string,
    field: string | null,
    message: string,
    severity: Finding["severity"] = "error",
  ) => {
    out.push({ rule, severity, file, field, message });
  };
  const { course } = loaded;

  if (course.id !== loaded.folder) {
    add(
      "C001",
      "course.toml",
      "id",
      `id "${course.id}" must match the folder name "${loaded.folder}"`,
    );
  }

  // C002: chapters and lesson folders agree
  const folders = new Set(loaded.lessons.map((l) => l.folder));
  const listed = new Set<string>();
  course.chapters.forEach((chapter, i) => {
    chapter.lessons.forEach((name, j) => {
      const field = `chapters.${String(i)}.lessons.${String(j)}`;
      if (!folders.has(name)) {
        add("C002", "course.toml", field, `lesson folder "${name}" does not exist`);
      }
      if (listed.has(name)) {
        add("C002", "course.toml", field, `lesson "${name}" is listed more than once`);
      }
      listed.add(name);
    });
  });
  for (const folder of folders) {
    if (!listed.has(folder)) {
      add(
        "C002",
        `lessons/${folder}`,
        null,
        `lesson folder "${folder}" is not listed in any chapter`,
      );
    }
  }

  // C003 / C004: sources
  const seenSources = new Set<string>();
  course.sources.forEach((source, i) => {
    if (seenSources.has(source.id)) {
      add(
        "C003",
        "course.toml",
        `sources.${String(i)}.id`,
        `source id "${source.id}" is used twice`,
      );
    }
    seenSources.add(source.id);
    if (source.license.trim().toLowerCase() === "unknown") {
      add(
        "C004",
        "course.toml",
        `sources.${String(i)}.license`,
        `the license of "${source.title}" is unknown: do not embed long excerpts`,
        "warning",
      );
    }
  });

  // L002: lesson ids are unique within the course (the first lesson keeps the id)
  const owners = new Map<string, string>();
  for (const l of loaded.lessons) {
    if (l.lesson === null) continue;
    const owner = owners.get(l.lesson.id);
    if (owner === undefined) owners.set(l.lesson.id, l.folder);
    else {
      add(
        "L002",
        `lessons/${l.folder}/lesson.toml`,
        "id",
        `id "${l.lesson.id}" is already used by lessons/${owner}`,
      );
    }
  }
  return out;
}

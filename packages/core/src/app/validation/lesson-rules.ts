import { xpBand } from "../../domain/xp-rubric";
import type { LoadedLesson } from "../course-library";
import type { Finding } from "./types";

const PRACTICE_KINDS = new Set(["code", "chapter", "project"]);

/**
 * The longest fenced code block in `text`, in non-empty lines. Fences are ``` or ~~~; a fence that
 * is never closed runs to the end of the text, so a missing closing fence cannot hide a long block.
 */
export function longestCodeBlock(text: string): number {
  let longest = 0;
  let current = 0;
  let open = false;
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      if (open) longest = Math.max(longest, current);
      open = !open;
      current = 0;
    } else if (open && trimmed !== "") {
      current += 1;
    }
  }
  return open ? Math.max(longest, current) : longest;
}

export interface LessonContext {
  readonly sourceIds: ReadonlySet<string>;
  /** Skill ids that exist; null when skills.toml is unusable (already reported, so not checked). */
  readonly skillIds: ReadonlySet<string> | null;
}

/**
 * The structural lesson rules that need the loaded lesson and its course (L002 uniqueness is done
 * at course level). Problems found while loading are reported separately from the loader's list.
 */
export function lessonFindings(l: LoadedLesson, ctx: LessonContext): Finding[] {
  const lesson = l.lesson;
  if (lesson === null) return [];
  const base = `lessons/${l.folder}`;
  const out: Finding[] = [];
  const add = (rule: string, field: string | null, message: string, file = "lesson.toml") => {
    out.push({ rule, severity: "error", file: `${base}/${file}`, field, message });
  };
  const practice = PRACTICE_KINDS.has(lesson.kind);
  // True when reading this file or folder already failed (and was reported by the loader).
  const readProblem = (name: string) =>
    l.problems.some((p) => p.file === `${base}/${name}` || p.file.startsWith(`${base}/${name}/`));

  // L003: the files this kind of lesson needs
  if (l.readme === null && !readProblem("README.md")) {
    add("L003", null, "README.md is missing", "README.md");
  }
  if (practice) {
    for (const [dir, files] of [
      ["starter", l.files.starter],
      ["solution", l.files.solution],
      ["tests", l.files.tests],
    ] as const) {
      if (files.length === 0 && !readProblem(dir)) {
        add("L003", null, `${dir}/ is missing or empty`, dir);
      }
    }
    if (!l.hasTraceability) add("L003", null, "traceability.toml is missing", "traceability.toml");
  }

  // L004 (band): base xp must sit in the rubric band for difficulty x minutes (lesson-format.md).
  // The schema already guarantees difficulty 1-5 and whole minutes, so xpBand cannot throw here.
  const band = xpBand({
    difficulty: lesson.difficulty,
    minutes: lesson.estimated_minutes,
    kind: lesson.kind,
  });
  if (lesson.xp < band.low || lesson.xp > band.high) {
    add(
      "L004",
      "xp",
      `xp ${String(lesson.xp)} is outside ${String(band.low)}-${String(band.high)} for a ${lesson.kind} lesson of difficulty ${String(lesson.difficulty)} and ${String(lesson.estimated_minutes)} min (see the rubric in lesson-format.md)`,
    );
  }

  // L006: sources must exist in course.toml
  lesson.sources.forEach((s, i) => {
    if (!ctx.sourceIds.has(s.ref)) {
      add("L006", `sources.${String(i)}.ref`, `source "${s.ref}" is not listed in course.toml`);
    }
  });

  // L007: something to run
  if (lesson.kind === "code" || lesson.kind === "project") {
    if (lesson.run === undefined) {
      add("L007", "run", `${lesson.kind} lessons need a [run] table`);
    } else if (lesson.run.preset === undefined && lesson.run.command === undefined) {
      add("L007", "run", "[run] needs a preset or a command");
    }
  }

  // L008: edited files exist in starter/ and solution/ (unless that folder could not be read)
  if (practice && lesson.run !== undefined) {
    for (const file of lesson.run.edit) {
      if (!l.files.starter.includes(file) && !readProblem("starter")) {
        add("L008", "run.edit", `"${file}" is not in starter/`);
      }
      if (!l.files.solution.includes(file) && !readProblem("solution")) {
        add("L008", "run.edit", `"${file}" is not in solution/`);
      }
    }
  }

  // L009 / L010: hints
  if (lesson.kind === "project" && lesson.hints.length > 0) {
    add("L010", "hints", "project lessons have no hints");
  }
  let previousTier = 0;
  lesson.hints.forEach((hint, i) => {
    if (hint.tier <= previousTier) {
      add("L009", `hints.${String(i)}.tier`, "hint tiers must be unique and in increasing order");
    }
    previousTier = Math.max(previousTier, hint.tier);
    if (hint.tier <= 2 && longestCodeBlock(hint.text) > 3) {
      add(
        "L009",
        `hints.${String(i)}.text`,
        "tier 1 and 2 hints may not contain a code block longer than 3 lines",
      );
    }
  });

  // L011: a chapter lesson is built around a bounded video segment
  if (lesson.kind === "chapter") {
    const hasSegment = lesson.steps.some(
      (s) => s.type === "video" && s.start !== undefined && s.end !== undefined,
    );
    if (!hasSegment) add("L011", "steps", "a chapter lesson needs a video step with start and end");
  }

  // L012: skills exist, shares fit
  const skillIds = ctx.skillIds;
  if (skillIds !== null) {
    lesson.skills.forEach((s, i) => {
      if (!skillIds.has(s.id)) {
        add("L012", `skills.${String(i)}.id`, `skill "${s.id}" is not defined in skills.toml`);
      }
    });
  }
  const shares = lesson.skills.reduce((sum, s) => sum + s.share, 0);
  if (shares > 1 + 1e-9) {
    add("L012", "skills", `skill shares add up to ${shares.toFixed(2)}; the most allowed is 1`);
  }

  // L013: traceability must say which test checks which behavior (structure only for now)
  if (practice && l.traceability !== null && l.traceability.behaviors.length === 0) {
    add("L013", "behaviors", "traceability.toml lists no behaviors", "traceability.toml");
  }

  // L014: quiz lessons have no execution target
  if (lesson.kind === "quiz" && lesson.run?.target !== undefined) {
    add("L014", "run.target", "quiz lessons do not run code, so they have no execution target");
  }
  return out;
}

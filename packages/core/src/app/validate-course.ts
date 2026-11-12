import { CourseLoadError, CourseNotFoundError, type Problem } from "../domain/errors";
import type { CourseLibrary, LoadedCourse } from "./course-library";
import { courseFindings } from "./validation/course-rules";
import { lessonFindings } from "./validation/lesson-rules";
import { ruleForProblem } from "./validation/problem-rules";
import type { Finding, ValidationReport } from "./validation/types";

export type { Finding, Severity, ValidationReport } from "./validation/types";

function report(course: string, lessons: number, findings: Finding[]): ValidationReport {
  const sorted = [...findings].sort(
    (a, b) =>
      a.file.localeCompare(b.file) ||
      a.rule.localeCompare(b.rule) ||
      (a.field ?? "").localeCompare(b.field ?? ""),
  );
  return {
    course,
    lessons,
    findings: sorted,
    errors: sorted.filter((f) => f.severity === "error").length,
    warnings: sorted.filter((f) => f.severity === "warning").length,
  };
}

const fromProblem = (p: Problem): Finding => ({
  rule: ruleForProblem(p),
  severity: "error",
  file: p.file,
  field: p.field,
  message: p.message,
});

/** Every structural rule for an already loaded course. */
export function validateLoadedCourse(loaded: LoadedCourse): ValidationReport {
  const findings = loaded.problems.map(fromProblem);
  const skillsBroken = loaded.problems.some((p) => p.file === "skills.toml");
  const ctx = {
    sourceIds: new Set(loaded.course.sources.map((s) => s.id)),
    skillIds: skillsBroken ? null : new Set(loaded.skills?.skills.map((s) => s.id) ?? []),
  };
  for (const lesson of loaded.lessons) findings.push(...lessonFindings(lesson, ctx));
  findings.push(...courseFindings(loaded));
  return report(loaded.folder, loaded.lessons.length, findings);
}

/**
 * Loads and validates one course. Never throws for a bad course: a missing folder or an unusable
 * course.toml becomes a finding, so a caller can validate a whole library and print one report.
 */
export async function validateCourse(
  library: CourseLibrary,
  folder: string,
): Promise<ValidationReport> {
  try {
    return validateLoadedCourse(await library.loadCourse(folder));
  } catch (error) {
    if (error instanceof CourseNotFoundError) {
      return report(folder, 0, [
        { rule: "C001", severity: "error", file: folder, field: null, message: error.message },
      ]);
    }
    if (error instanceof CourseLoadError) return report(folder, 0, error.problems.map(fromProblem));
    throw error;
  }
}

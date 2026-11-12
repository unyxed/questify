import type { Problem } from "../../domain/errors";

/** Which lesson rule a lesson.toml field belongs to (the schema reports fields, the spec names rules). */
function lessonFieldRule(field: string | null): string {
  if (field === null) return "L001";
  const [head, second] = field.split(".");
  switch (head) {
    case "id":
      return "L002";
    case "kind":
      return "L003";
    case "difficulty":
    case "xp":
    case "xp_rationale":
    case "estimated_minutes":
      return "L004";
    case "provenance":
      return "L005";
    case "sources":
      return "L006";
    case "run":
      return second === "target" ? "L014" : second === "edit" ? "L008" : "L007";
    case "hints":
      return "L009";
    case "steps":
      return "L011";
    case "skills":
      return "L012";
    default:
      return "L001"; // format_version, title, concept, unknown keys: the file itself is not valid
  }
}

function courseFieldRule(field: string | null): string {
  const head = field?.split(".")[0];
  switch (head) {
    case "version":
      return "C007";
    case "run":
      return "C008";
    case "requires":
      return "C006";
    case "sources":
      return "C003";
    default:
      return "C001";
  }
}

/** The spec rule a loader problem counts against. */
export function ruleForProblem(problem: Problem): string {
  const { file, field } = problem;
  if (file === "skills.toml") return "K001";
  if (file === "course.toml") return courseFieldRule(field);
  if (file === "lessons") return "C002";
  if (file.endsWith("/lesson.toml")) return lessonFieldRule(field);
  if (file.endsWith("/traceability.toml")) return "L013";
  if (file.startsWith("lessons/")) return "L003"; // README, a required folder, or an unusable name
  return "C001";
}

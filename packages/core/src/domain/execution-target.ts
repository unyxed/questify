import type { ExecutionTarget } from "../ports/workspace";

/**
 * Where a lesson runs: the lesson's `[run] target`, else the course's default, else `host`
 * (ADR 0013 point 2). Both arguments are already schema-validated (`host` | `linux`); a course
 * never names a distro — the distro is the user's, in config.toml.
 */
export function resolveTarget(
  lessonTarget: ExecutionTarget | undefined,
  courseTarget: ExecutionTarget | undefined,
): ExecutionTarget {
  return lessonTarget ?? courseTarget ?? "host";
}

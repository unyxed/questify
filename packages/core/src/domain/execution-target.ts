/**
 * Where a lesson runs (ADR 0013): `host`, or `linux` (a WSL distro on Windows, the host on Linux).
 */
export type ExecutionTarget = "host" | "linux";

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

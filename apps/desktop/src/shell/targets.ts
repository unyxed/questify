/** One Settings > Health check for an execution target (already user-facing text). */
export interface TargetCheckResult {
  readonly id: string;
  readonly ok: boolean;
  readonly detail: string;
}

/**
 * The `linux` execution target's distros, from the host (ADR 0013). A distro is "acquired" while
 * a Linux lesson is open, so a cold start is paid once and the first test run is fast.
 */
export interface Targets {
  /** The installed distro names, in `wsl.exe -l -q` order. */
  listDistros(): Promise<readonly string[]>;
  /** Keeps the distro running until `release` (used when a Linux lesson opens). */
  acquire(distro: string): Promise<void>;
  /** Drops one hold taken by `acquire` (when the lesson closes). */
  release(distro: string): Promise<void>;
  /** The health checks; `distro` null checks only WSL itself, `gpu` adds the `nvidia-smi` check. */
  check(distro: string | null, gpu: boolean): Promise<readonly TargetCheckResult[]>;
}

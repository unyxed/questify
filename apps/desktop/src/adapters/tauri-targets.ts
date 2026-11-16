import { invoke } from "@tauri-apps/api/core";
import type { TargetCheckResult, Targets } from "../shell/targets";

/** Host adapter for the `linux` execution target: distro list, keep-alive and health checks. */
export function createTauriTargets(): Targets {
  return {
    listDistros: () => invoke<string[]>("targets_list"),
    acquire: (distro) => invoke("targets_acquire", { distro }),
    release: (distro) => invoke("targets_release", { distro }),
    check: (distro, gpu) =>
      invoke<TargetCheckResult[]>("targets_check", {
        distro: distro ?? null,
        gpu,
      }),
  };
}

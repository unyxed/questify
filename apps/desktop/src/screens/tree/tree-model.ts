import type { domain } from "@questify/core";

export type TreeViewMode = "canvas" | "list";

export interface CameraState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2.0;
export const ZOOM_STEP = 0.25;
export const ZOOM_DEFAULT = 1.0;

export function clampZoom(z: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));
}

export interface TreeStats {
  readonly totalSkills: number;
  readonly unlockedSkills: number;
  readonly inProgressSkills: number;
  readonly masteredSkills: number;
  readonly lockedSkills: number;
  readonly rustySkills: number;
  readonly totalXp: number;
  readonly targetXp: number;
  readonly completionPercent: number;
}

/**
 * Computes aggregate summary statistics from a SkillTreeSnapshot.
 */
export function computeTreeStats(snapshot: domain.SkillTreeSnapshot): TreeStats {
  let unlocked = 0;
  let inProgress = 0;
  let mastered = 0;
  let locked = 0;
  let rusty = 0;
  let totalXp = 0;
  let targetXp = 0;

  for (const node of snapshot.nodes.values()) {
    totalXp += node.xp;
    targetXp += node.targetXp;

    if (node.isRusty) {
      rusty++;
    }

    if (node.locked) {
      locked++;
    } else {
      unlocked++;
      if (node.tier === "master") {
        mastered++;
      } else if (node.xp > 0) {
        inProgress++;
      }
    }
  }

  const completionPercent =
    targetXp > 0 ? Math.min(100, Math.round((totalXp / targetXp) * 100)) : 0;

  return {
    totalSkills: snapshot.nodes.size,
    unlockedSkills: unlocked,
    inProgressSkills: inProgress,
    masteredSkills: mastered,
    lockedSkills: locked,
    rustySkills: rusty,
    totalXp,
    targetXp,
    completionPercent,
  };
}

/**
 * Finds the first unlocked, non-mastered node that has a next best quest available.
 */
export function findNextRecommendedSkill(
  nodes: ReadonlyMap<string, domain.SkillNodeState>,
): domain.SkillNodeState | null {
  for (const node of nodes.values()) {
    if (!node.locked && node.tier !== "master" && node.nextBestQuest !== null) {
      return node;
    }
  }
  // Fallback: any unlocked node with a next best quest
  for (const node of nodes.values()) {
    if (!node.locked && node.nextBestQuest !== null) {
      return node;
    }
  }
  return null;
}

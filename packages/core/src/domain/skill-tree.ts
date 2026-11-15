import type { ProgressEvent } from "./progress-events";
import type { ProgressSnapshot } from "./progress-projection";
import { replay } from "./replay";

export const SKILL_TIERS = ["none", "novice", "apprentice", "adept", "master"] as const;
export type SkillTier = (typeof SKILL_TIERS)[number];

export const SKILL_TIER_INDEX: Record<SkillTier, number> = {
  none: 0,
  novice: 1,
  apprentice: 2,
  adept: 3,
  master: 4,
};

export const SKILL_TIER_THRESHOLDS: Record<Exclude<SkillTier, "none">, number> = {
  novice: 0.2,
  apprentice: 0.45,
  adept: 0.7,
  master: 1.0,
};

/**
 * Returns the skill tier for a given XP and target XP.
 * Tiers sit at 20%, 45%, 70%, 100% of target_xp (docs/spec/skill-tree.md).
 */
export function skillTierAt(xp: number, targetXp: number): SkillTier {
  if (targetXp <= 0 || xp <= 0) return "none";
  const fraction = xp / targetXp;
  if (fraction >= 1.0) return "master";
  if (fraction >= 0.7) return "adept";
  if (fraction >= 0.45) return "apprentice";
  if (fraction >= 0.2) return "novice";
  return "none";
}

export interface SkillDefinition {
  readonly id: string;
  readonly title: string;
  readonly domain: string;
  readonly parents: readonly string[];
  readonly description?: string | undefined;
  readonly target_xp: number;
}

export interface SkillRegistryMergeFinding {
  readonly kind: "title_conflict" | "domain_conflict" | "target_xp_conflict";
  readonly skillId: string;
  readonly message: string;
  readonly courseId: string;
}

export interface MergedSkillRegistry {
  readonly skills: ReadonlyMap<string, SkillDefinition>;
  readonly findings: readonly SkillRegistryMergeFinding[];
}

/**
 * Unions all skills across courses. First-seen wins when titles or attributes conflict,
 * and findings are recorded for diagnosis (docs/spec/skill-tree.md).
 */
export function mergeSkillRegistries(
  courses: Iterable<{ readonly courseId: string; readonly skills: readonly SkillDefinition[] }>,
): MergedSkillRegistry {
  const merged = new Map<string, SkillDefinition>();
  const findings: SkillRegistryMergeFinding[] = [];

  for (const { courseId, skills } of courses) {
    for (const skill of skills) {
      const existing = merged.get(skill.id);
      if (!existing) {
        merged.set(skill.id, skill);
        continue;
      }

      if (existing.title !== skill.title) {
        findings.push({
          kind: "title_conflict",
          skillId: skill.id,
          courseId,
          message: `Skill "${skill.id}" title conflict: "${existing.title}" vs "${skill.title}" in course "${courseId}" (using first-seen)`,
        });
      }
      if (existing.domain !== skill.domain) {
        findings.push({
          kind: "domain_conflict",
          skillId: skill.id,
          courseId,
          message: `Skill "${skill.id}" domain conflict: "${existing.domain}" vs "${skill.domain}" in course "${courseId}" (using first-seen)`,
        });
      }
      if (existing.target_xp !== skill.target_xp) {
        findings.push({
          kind: "target_xp_conflict",
          skillId: skill.id,
          courseId,
          message: `Skill "${skill.id}" target_xp conflict: ${String(existing.target_xp)} vs ${String(skill.target_xp)} in course "${courseId}" (using first-seen)`,
        });
      }
    }
  }

  return { skills: merged, findings };
}

export interface SkillGraphValidation {
  readonly valid: boolean;
  readonly unknownParents: ReadonlyMap<string, readonly string[]>;
  readonly cycle?: readonly string[] | undefined;
}

/**
 * Validates the skill graph for unknown parents and cycles.
 */
export function validateSkillGraph(
  skills: ReadonlyMap<string, SkillDefinition>,
): SkillGraphValidation {
  const unknownParents = new Map<string, string[]>();

  for (const [id, skill] of skills) {
    const missing: string[] = [];
    for (const parentId of skill.parents) {
      if (!skills.has(parentId)) {
        missing.push(parentId);
      }
    }
    if (missing.length > 0) {
      unknownParents.set(id, missing);
    }
  }

  // Detect cycle via DFS
  // 0 = unvisited, 1 = visiting (in stack), 2 = visited
  const state = new Map<string, number>();
  let detectedCycle: string[] | undefined;

  function dfs(nodeId: string, path: string[]): boolean {
    state.set(nodeId, 1);
    const skill = skills.get(nodeId);
    if (skill) {
      for (const parentId of skill.parents) {
        if (!skills.has(parentId)) continue;
        const parentState = state.get(parentId) ?? 0;
        if (parentState === 1) {
          // Found cycle
          const cycleStart = path.indexOf(parentId);
          detectedCycle = cycleStart >= 0 ? path.slice(cycleStart) : [parentId, ...path];
          detectedCycle.push(parentId);
          return true;
        }
        if (parentState === 0) {
          if (dfs(parentId, [...path, parentId])) return true;
        }
      }
    }
    state.set(nodeId, 2);
    return false;
  }

  for (const id of skills.keys()) {
    if ((state.get(id) ?? 0) === 0) {
      if (dfs(id, [id])) break;
    }
  }

  return {
    valid: unknownParents.size === 0 && !detectedCycle,
    unknownParents,
    cycle: detectedCycle,
  };
}

export interface LessonSkillBinding {
  readonly courseId: string;
  readonly lessonId: string;
  readonly skills: readonly { readonly id: string; readonly share: number }[];
}

export interface SkillLessonRef {
  readonly courseId: string;
  readonly lessonId: string;
  readonly share: number;
  readonly completed: boolean;
}

export interface SkillNodeState {
  readonly id: string;
  readonly title: string;
  readonly domain: string;
  readonly description: string;
  readonly parents: readonly string[];
  readonly children: readonly string[];
  readonly targetXp: number;
  readonly xp: number;
  readonly fraction: number;
  readonly tier: SkillTier;
  readonly tierIndex: number;
  readonly locked: boolean;
  readonly lastExercisedAt: string | null;
  readonly isRusty: boolean;
  readonly lessons: readonly SkillLessonRef[];
  readonly nextBestQuest: SkillLessonRef | null;
}

export interface SkillTierReachedEvent {
  readonly skillId: string;
  readonly tier: SkillTier;
  readonly tierIndex: number;
  readonly previousTier: SkillTier;
  readonly at: string;
}

export interface SkillTreeSnapshot {
  readonly nodes: ReadonlyMap<string, SkillNodeState>;
  readonly rootIds: readonly string[];
  readonly domains: readonly string[];
  readonly tierEvents: readonly SkillTierReachedEvent[];
  readonly totalSkills: number;
  readonly unlockedSkills: number;
  readonly masteredSkills: number;
}

export interface ProjectSkillTreeOptions {
  /** The current instant as ISO UTC (ends in 'Z'). Events after it are ignored. */
  readonly now?: string | undefined;
  /** If set, marks a skill rusty if not exercised in N days. Default: undefined (off). */
  readonly freshnessDays?: number | undefined;
}

/**
 * Projects the full skill tree from the append-only event log and course/lesson definitions.
 * Pure function: identical inputs always yield identical tree snapshot.
 */
function isProgressSnapshot(v: unknown): v is ProgressSnapshot {
  return typeof v === "object" && v !== null && "lessons" in v;
}

export function projectSkillTree(
  skills: ReadonlyMap<string, SkillDefinition>,
  lessonBindings: readonly LessonSkillBinding[],
  eventsOrSnapshot: Iterable<ProgressEvent> | ProgressSnapshot,
  options?: ProjectSkillTreeOptions,
): SkillTreeSnapshot {
  const nowMs = options?.now ? Date.parse(options.now) : Number.POSITIVE_INFINITY;
  const freshnessMs = options?.freshnessDays ? options.freshnessDays * 86_400_000 : null;

  // Convert ProgressSnapshot to iterable of LessonCompleted events if needed
  let events: Iterable<ProgressEvent>;
  if (isProgressSnapshot(eventsOrSnapshot)) {
    events = Array.from(eventsOrSnapshot.lessons.entries())
      .filter(([, st]) => st.status === "completed")
      .map(([key, st]) => {
        const [courseId = "", lessonId = ""] = key.split("::");
        return {
          type: "LessonCompleted" as const,
          at: options?.now ?? "1970-01-01T00:00:00.000Z",
          payload: { courseId, lessonId, awardXp: st.xpAwarded },
        };
      });
  } else {
    events = eventsOrSnapshot;
  }

  // Build lesson index: key -> skills
  const lessonSkillsMap = new Map<
    string,
    readonly { readonly id: string; readonly share: number }[]
  >();
  for (const b of lessonBindings) {
    lessonSkillsMap.set(`${b.courseId}::${b.lessonId}`, b.skills);
  }

  // Children mapping
  const childrenMap = new Map<string, string[]>();
  for (const id of skills.keys()) {
    childrenMap.set(id, []);
  }
  for (const [id, skill] of skills) {
    for (const parentId of skill.parents) {
      const arr = childrenMap.get(parentId);
      if (arr) {
        arr.push(id);
      }
    }
  }

  // Tracking state per skill during replay
  interface SkillAcc {
    xp: number;
    tier: SkillTier;
    lastExercisedAt: string | null;
  }

  const skillAccs = new Map<string, SkillAcc>();
  for (const id of skills.keys()) {
    skillAccs.set(id, { xp: 0, tier: "none", lastExercisedAt: null });
  }

  const completedLessons = new Set<string>();
  const tierEvents: SkillTierReachedEvent[] = [];

  // Replay events
  replay(events, null, (_, event) => {
    const at = Date.parse(event.at);
    if (Number.isNaN(at) || at > nowMs) {
      return null;
    }

    if (event.type === "LessonCompleted") {
      const key = `${event.payload.courseId}::${event.payload.lessonId}`;
      if (!completedLessons.has(key)) {
        completedLessons.add(key);
        const bindings = lessonSkillsMap.get(key) ?? [];
        for (const b of bindings) {
          const acc = skillAccs.get(b.id);
          const def = skills.get(b.id);
          if (acc && def) {
            const gainedXp = Math.round(event.payload.awardXp * b.share);
            acc.xp += gainedXp;
            acc.lastExercisedAt = event.at;

            const newTier = skillTierAt(acc.xp, def.target_xp);
            if (SKILL_TIER_INDEX[newTier] > SKILL_TIER_INDEX[acc.tier]) {
              tierEvents.push({
                skillId: def.id,
                tier: newTier,
                tierIndex: SKILL_TIER_INDEX[newTier],
                previousTier: acc.tier,
                at: event.at,
              });
              acc.tier = newTier;
            }
          }
        }
      }
    }

    return null;
  });

  // Calculate unlock statuses:
  // Root nodes (no parents) start unlocked.
  // A node is unlocked if at least one parent is Novice or higher (docs/spec/skill-tree.md).
  const isUnlocked = new Map<string, boolean>();
  for (const [id, def] of skills) {
    if (def.parents.length === 0) {
      isUnlocked.set(id, true);
    } else {
      // Check if at least one parent reached Novice or higher
      const anyParentNovice = def.parents.some((parentId) => {
        const parentAcc = skillAccs.get(parentId);
        return parentAcc ? parentAcc.tier !== "none" : false;
      });
      isUnlocked.set(id, anyParentNovice);
    }
  }

  // Pre-sort lesson references per skill for "lessons that advance it" & "next best quest"
  const skillLessonRefs = new Map<string, SkillLessonRef[]>();
  for (const id of skills.keys()) {
    skillLessonRefs.set(id, []);
  }

  for (const b of lessonBindings) {
    const key = `${b.courseId}::${b.lessonId}`;
    const completed = completedLessons.has(key);
    for (const s of b.skills) {
      const refs = skillLessonRefs.get(s.id);
      if (refs) {
        refs.push({
          courseId: b.courseId,
          lessonId: b.lessonId,
          share: s.share,
          completed,
        });
      }
    }
  }

  const nodes = new Map<string, SkillNodeState>();
  const domainsSet = new Set<string>();
  const rootIds: string[] = [];
  let unlockedSkills = 0;
  let masteredSkills = 0;

  for (const [id, def] of skills) {
    domainsSet.add(def.domain);
    if (def.parents.length === 0) {
      rootIds.push(id);
    }

    const acc = skillAccs.get(id) ?? { xp: 0, tier: "none", lastExercisedAt: null };
    const unlocked = isUnlocked.get(id) ?? false;
    if (unlocked) {
      unlockedSkills++;
    }
    if (acc.tier === "master") {
      masteredSkills++;
    }

    const fraction = Math.min(1.0, Math.max(0, def.target_xp > 0 ? acc.xp / def.target_xp : 0));
    const isRusty =
      freshnessMs !== null && acc.lastExercisedAt !== null && Number.isFinite(nowMs)
        ? nowMs - Date.parse(acc.lastExercisedAt) > freshnessMs
        : false;

    const refs = skillLessonRefs.get(id) ?? [];
    const nextBestQuest = refs.find((r) => !r.completed) ?? null;

    nodes.set(id, {
      id,
      title: def.title,
      domain: def.domain,
      description: def.description ?? "",
      parents: def.parents,
      children: childrenMap.get(id) ?? [],
      targetXp: def.target_xp,
      xp: acc.xp,
      fraction,
      tier: acc.tier,
      tierIndex: SKILL_TIER_INDEX[acc.tier],
      locked: !unlocked,
      lastExercisedAt: acc.lastExercisedAt,
      isRusty,
      lessons: refs,
      nextBestQuest,
    });
  }

  return {
    nodes,
    rootIds,
    domains: [...domainsSet].sort(),
    tierEvents,
    totalSkills: skills.size,
    unlockedSkills,
    masteredSkills,
  };
}

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { completed, opened } from "../testing/progress-events";
import type { ProgressEvent } from "./progress-events";
import {
  mergeSkillRegistries,
  projectSkillTree,
  skillTierAt,
  validateSkillGraph,
  type LessonSkillBinding,
  type SkillDefinition,
} from "./skill-tree";

describe("Skill Tree Domain - Tiers", () => {
  it("computes tiers based on target_xp percentages (20/45/70/100%)", () => {
    const target = 100;
    expect(skillTierAt(0, target)).toBe("none");
    expect(skillTierAt(19, target)).toBe("none");
    expect(skillTierAt(20, target)).toBe("novice");
    expect(skillTierAt(44, target)).toBe("novice");
    expect(skillTierAt(45, target)).toBe("apprentice");
    expect(skillTierAt(69, target)).toBe("apprentice");
    expect(skillTierAt(70, target)).toBe("adept");
    expect(skillTierAt(99, target)).toBe("adept");
    expect(skillTierAt(100, target)).toBe("master");
    expect(skillTierAt(150, target)).toBe("master");
  });

  it("handles edge cases: zero or negative target_xp or xp", () => {
    expect(skillTierAt(-10, 100)).toBe("none");
    expect(skillTierAt(50, 0)).toBe("none");
    expect(skillTierAt(50, -100)).toBe("none");
  });
});

describe("Skill Tree Domain - Registry Merging", () => {
  it("unions skills from multiple courses, keeping first-seen and reporting conflicts", () => {
    const course1Skills: SkillDefinition[] = [
      {
        id: "systems.pointers",
        title: "Pointers and Addresses",
        domain: "systems",
        parents: [],
        target_xp: 100,
      },
      {
        id: "systems.aliasing",
        title: "Pointer Aliasing",
        domain: "systems",
        parents: ["systems.pointers"],
        target_xp: 120,
      },
    ];

    const course2Skills: SkillDefinition[] = [
      {
        id: "systems.pointers", // Duplicate with different title and target_xp
        title: "Raw Pointers",
        domain: "systems",
        parents: [],
        target_xp: 150,
      },
      {
        id: "systems.malloc",
        title: "Dynamic Allocation",
        domain: "systems",
        parents: ["systems.pointers"],
        target_xp: 80,
      },
    ];

    const merged = mergeSkillRegistries([
      { courseId: "course-1", skills: course1Skills },
      { courseId: "course-2", skills: course2Skills },
    ]);

    expect(merged.skills.size).toBe(3);
    expect(merged.skills.get("systems.pointers")?.title).toBe("Pointers and Addresses"); // First-seen wins
    expect(merged.skills.get("systems.pointers")?.target_xp).toBe(100);
    expect(merged.skills.has("systems.malloc")).toBe(true);

    // Merge conflicts reported
    expect(merged.findings.length).toBe(2);
    expect(merged.findings.some((f) => f.kind === "title_conflict")).toBe(true);
    expect(merged.findings.some((f) => f.kind === "target_xp_conflict")).toBe(true);
  });
});

describe("Skill Tree Domain - Graph Validation", () => {
  it("accepts a valid DAG", () => {
    const skills = new Map<string, SkillDefinition>([
      ["root", { id: "root", title: "Root", domain: "d", parents: [], target_xp: 100 }],
      ["child", { id: "child", title: "Child", domain: "d", parents: ["root"], target_xp: 100 }],
    ]);

    const res = validateSkillGraph(skills);
    expect(res.valid).toBe(true);
    expect(res.unknownParents.size).toBe(0);
    expect(res.cycle).toBeUndefined();
  });

  it("detects unknown parent IDs", () => {
    const skills = new Map<string, SkillDefinition>([
      [
        "node",
        { id: "node", title: "Node", domain: "d", parents: ["missing-parent"], target_xp: 100 },
      ],
    ]);

    const res = validateSkillGraph(skills);
    expect(res.valid).toBe(false);
    expect(res.unknownParents.get("node")).toEqual(["missing-parent"]);
  });

  it("detects cycles in parent-child relations", () => {
    const skills = new Map<string, SkillDefinition>([
      ["a", { id: "a", title: "A", domain: "d", parents: ["b"], target_xp: 100 }],
      ["b", { id: "b", title: "B", domain: "d", parents: ["a"], target_xp: 100 }],
    ]);

    const res = validateSkillGraph(skills);
    expect(res.valid).toBe(false);
    expect(res.cycle).toBeDefined();
  });
});

describe("Skill Tree Domain - Golden Event Log Replay", () => {
  const skills = new Map<string, SkillDefinition>([
    [
      "algo.complexity.big-o",
      {
        id: "algo.complexity.big-o",
        title: "Big-O Notation",
        domain: "algo",
        parents: [],
        target_xp: 50,
      },
    ],
    [
      "algo.sorting.basics",
      {
        id: "algo.sorting.basics",
        title: "Sorting Fundamentals",
        domain: "algo",
        parents: [],
        target_xp: 60,
      },
    ],
    [
      "algo.sorting.quicksort",
      {
        id: "algo.sorting.quicksort",
        title: "Quicksort Partitioning",
        domain: "algo",
        parents: ["algo.sorting.basics"],
        target_xp: 100,
      },
    ],
  ]);

  const bindings: LessonSkillBinding[] = [
    {
      courseId: "algo",
      lessonId: "l1-intro",
      skills: [
        { id: "algo.sorting.basics", share: 0.6 },
        { id: "algo.complexity.big-o", share: 0.4 },
      ],
    },
    {
      courseId: "algo",
      lessonId: "l2-partition",
      skills: [
        { id: "algo.sorting.quicksort", share: 0.8 },
        { id: "algo.complexity.big-o", share: 0.2 },
      ],
    },
    {
      courseId: "algo",
      lessonId: "l3-quicksort",
      skills: [
        { id: "algo.sorting.quicksort", share: 0.7 },
        { id: "algo.sorting.basics", share: 0.3 },
      ],
    },
  ];

  it("projects golden log: XP accumulation, unlock logic, tiers, and chronological tier events", () => {
    // Stage 0: Initial state before any completion
    const snap0 = projectSkillTree(skills, bindings, []);
    expect(snap0.totalSkills).toBe(3);
    expect(snap0.unlockedSkills).toBe(2); // 2 root nodes unlocked, child locked
    expect(snap0.nodes.get("algo.sorting.basics")?.locked).toBe(false);
    expect(snap0.nodes.get("algo.complexity.big-o")?.locked).toBe(false);
    expect(snap0.nodes.get("algo.sorting.quicksort")?.locked).toBe(true);
    expect(snap0.nodes.get("algo.sorting.basics")?.xp).toBe(0);
    expect(snap0.nodes.get("algo.sorting.basics")?.tier).toBe("none");
    expect(snap0.nodes.get("algo.sorting.basics")?.nextBestQuest?.lessonId).toBe("l1-intro");

    // Stage 1: Lesson 1 completed (awardXp: 30)
    // basics: 30 * 0.6 = 18 XP (18/60 = 30% -> novice)
    // big-o: 30 * 0.4 = 12 XP (12/50 = 24% -> novice)
    // basics reached novice -> quicksort unlocks!
    const eventsStage1: ProgressEvent[] = [
      opened("2026-11-10T09:00:00.000Z", "l1-intro", "algo"),
      completed("2026-11-10T09:15:00.000Z", "l1-intro", 30, "algo"),
    ];

    const snap1 = projectSkillTree(skills, bindings, eventsStage1);
    expect(snap1.nodes.get("algo.sorting.basics")?.xp).toBe(18);
    expect(snap1.nodes.get("algo.sorting.basics")?.tier).toBe("novice");
    expect(snap1.nodes.get("algo.complexity.big-o")?.xp).toBe(12);
    expect(snap1.nodes.get("algo.complexity.big-o")?.tier).toBe("novice");
    expect(snap1.nodes.get("algo.sorting.quicksort")?.locked).toBe(false); // Unlocked by parent reaching novice!
    expect(snap1.unlockedSkills).toBe(3);
    expect(snap1.tierEvents).toHaveLength(2);
    expect(snap1.tierEvents[0]?.skillId).toBe("algo.sorting.basics");
    expect(snap1.tierEvents[0]?.tier).toBe("novice");
    expect(snap1.tierEvents[1]?.skillId).toBe("algo.complexity.big-o");
    expect(snap1.tierEvents[1]?.tier).toBe("novice");

    // Stage 2: Lesson 2 completed (awardXp: 50)
    // quicksort: 50 * 0.8 = 40 XP (40/100 = 40% -> novice)
    // big-o: 12 + 50 * 0.2 = 22 XP (22/50 = 44% -> novice, not yet apprentice at 45%)
    const eventsStage2: ProgressEvent[] = [
      ...eventsStage1,
      completed("2026-11-11T10:00:00.000Z", "l2-partition", 50, "algo"),
    ];

    const snap2 = projectSkillTree(skills, bindings, eventsStage2);
    expect(snap2.nodes.get("algo.sorting.quicksort")?.xp).toBe(40);
    expect(snap2.nodes.get("algo.sorting.quicksort")?.tier).toBe("novice");
    expect(snap2.nodes.get("algo.complexity.big-o")?.xp).toBe(22);
    expect(snap2.nodes.get("algo.complexity.big-o")?.tier).toBe("novice");
    expect(snap2.tierEvents).toHaveLength(3);
    expect(snap2.tierEvents[2]?.skillId).toBe("algo.sorting.quicksort");
    expect(snap2.tierEvents[2]?.tier).toBe("novice");

    // Stage 3: Lesson 3 completed (awardXp: 60) + redundant replay
    // quicksort: 40 + 60 * 0.7 = 40 + 42 = 82 XP (82/100 = 82% -> adept!)
    // basics: 18 + 60 * 0.3 = 18 + 18 = 36 XP (36/60 = 60% -> apprentice!)
    const eventsStage3: ProgressEvent[] = [
      ...eventsStage2,
      completed("2026-11-12T14:00:00.000Z", "l3-quicksort", 60, "algo"),
      // Redundant completion should be ignored (idempotent)
      completed("2026-11-12T15:00:00.000Z", "l3-quicksort", 60, "algo"),
    ];

    const snap3 = projectSkillTree(skills, bindings, eventsStage3);
    const quicksort = snap3.nodes.get("algo.sorting.quicksort");
    const basics = snap3.nodes.get("algo.sorting.basics");

    expect(quicksort?.xp).toBe(82);
    expect(quicksort?.fraction).toBe(0.82);
    expect(quicksort?.tier).toBe("adept");
    expect(quicksort?.tierIndex).toBe(3);
    expect(quicksort?.nextBestQuest).toBeNull(); // All contributing lessons completed!

    expect(basics?.xp).toBe(36);
    expect(basics?.fraction).toBe(0.6);
    expect(basics?.tier).toBe("apprentice");
    expect(basics?.tierIndex).toBe(2);
    expect(basics?.nextBestQuest).toBeNull();

    // Verify freshness calculation when enabled
    const freshCheck = projectSkillTree(skills, bindings, eventsStage3, {
      now: "2026-11-20T14:00:00.000Z",
      freshnessDays: 5, // 8 days since last exercised on Nov 12
    });
    expect(freshCheck.nodes.get("algo.sorting.quicksort")?.isRusty).toBe(true);
  });

  it("projects seamlessly from a ProgressSnapshot", () => {
    const fakeSnapshot = {
      xp: 140,
      level: 2,
      levelFloorXp: 100,
      nextLevelXp: 300,
      streak: { current: 1, longest: 1, lastActiveDay: null, restDays: [], freezesLeft: 2 },
      lessons: new Map([
        [
          "algo::l1-intro",
          {
            status: "completed" as const,
            attempts: 1,
            failedSubmits: 0,
            xpAwarded: 30,
            hintsUsed: 0,
            revealed: false,
            unlockedTiers: [],
            deliveredHints: [],
          },
        ],
        [
          "algo::l2-partition",
          {
            status: "completed" as const,
            attempts: 1,
            failedSubmits: 0,
            xpAwarded: 50,
            hintsUsed: 0,
            revealed: false,
            unlockedTiers: [],
            deliveredHints: [],
          },
        ],
      ]),
      activity: new Map(),
      hintPenalties: new Map(),
      ignored: { future: 0, invalidTime: 0 },
    };

    const snap = projectSkillTree(skills, bindings, fakeSnapshot);
    expect(snap.nodes.get("algo.sorting.basics")?.xp).toBe(18);
    expect(snap.nodes.get("algo.sorting.quicksort")?.xp).toBe(40);
    expect(snap.nodes.get("algo.sorting.quicksort")?.locked).toBe(false);
  });
});

describe("Skill Tree Domain - Properties", () => {
  const skills = new Map<string, SkillDefinition>([
    ["root", { id: "root", title: "Root", domain: "core", parents: [], target_xp: 100 }],
    ["child", { id: "child", title: "Child", domain: "core", parents: ["root"], target_xp: 100 }],
  ]);

  const bindings: LessonSkillBinding[] = [
    {
      courseId: "c",
      lessonId: "l1",
      skills: [{ id: "root", share: 1.0 }],
    },
    {
      courseId: "c",
      lessonId: "l2",
      skills: [{ id: "child", share: 1.0 }],
    },
  ];

  it("XP and tiers never decrease as the log grows", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            lessonId: fc.constantFrom("l1", "l2"),
            xp: fc.integer({ min: 10, max: 200 }),
          }),
          { maxLength: 30 },
        ),
        (runs) => {
          const events: ProgressEvent[] = runs.map((r, i) =>
            completed(new Date(Date.UTC(2026, 0, 1 + i, 10)).toISOString(), r.lessonId, r.xp, "c"),
          );

          let prevRootXp = 0;
          let prevChildXp = 0;
          let prevChildUnlocked = false;

          for (let len = 0; len <= events.length; len++) {
            const snap = projectSkillTree(skills, bindings, events.slice(0, len));
            const root = snap.nodes.get("root");
            const child = snap.nodes.get("child");
            expect(root).toBeDefined();
            expect(child).toBeDefined();
            if (!root || !child) continue;

            expect(root.xp).toBeGreaterThanOrEqual(prevRootXp);
            expect(child.xp).toBeGreaterThanOrEqual(prevChildXp);

            // Once unlocked, stays unlocked
            if (prevChildUnlocked) {
              expect(child.locked).toBe(false);
            }

            prevRootXp = root.xp;
            prevChildXp = child.xp;
            prevChildUnlocked = !child.locked;
          }
        },
      ),
      { numRuns: 30 },
    );
  });
});

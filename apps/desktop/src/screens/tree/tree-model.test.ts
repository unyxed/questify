import { describe, expect, it } from "vitest";
import { clampZoom, computeTreeStats, findNextRecommendedSkill } from "./tree-model";
import type { domain } from "@questify/core";

describe("Tree Model", () => {
  it("clampZoom clamps between 0.5 and 2.0", () => {
    expect(clampZoom(0.2)).toBe(0.5);
    expect(clampZoom(2.5)).toBe(2.0);
    expect(clampZoom(1.25)).toBe(1.25);
  });

  it("computeTreeStats aggregates counts and percentages accurately", () => {
    const node1: domain.SkillNodeState = {
      id: "s1",
      title: "S1",
      domain: "d",
      description: "",
      parents: [],
      children: [],
      targetXp: 100,
      xp: 100,
      fraction: 1.0,
      tier: "master",
      tierIndex: 4,
      locked: false,
      lastExercisedAt: null,
      isRusty: false,
      lessons: [],
      nextBestQuest: null,
    };

    const node2: domain.SkillNodeState = {
      id: "s2",
      title: "S2",
      domain: "d",
      description: "",
      parents: ["s1"],
      children: [],
      targetXp: 100,
      xp: 0,
      fraction: 0,
      tier: "none",
      tierIndex: 0,
      locked: false,
      lastExercisedAt: null,
      isRusty: false,
      lessons: [],
      nextBestQuest: { courseId: "c", lessonId: "l2", share: 0.5, completed: false },
    };

    const node3: domain.SkillNodeState = {
      id: "s3",
      title: "S3",
      domain: "d",
      description: "",
      parents: ["s2"],
      children: [],
      targetXp: 100,
      xp: 0,
      fraction: 0,
      tier: "none",
      tierIndex: 0,
      locked: true,
      lastExercisedAt: null,
      isRusty: false,
      lessons: [],
      nextBestQuest: null,
    };

    const snap: domain.SkillTreeSnapshot = {
      nodes: new Map([
        ["s1", node1],
        ["s2", node2],
        ["s3", node3],
      ]),
      rootIds: ["s1"],
      domains: ["d"],
      tierEvents: [],
      totalSkills: 3,
      unlockedSkills: 2,
      masteredSkills: 1,
    };

    const stats = computeTreeStats(snap);
    expect(stats.totalSkills).toBe(3);
    expect(stats.unlockedSkills).toBe(2);
    expect(stats.masteredSkills).toBe(1);
    expect(stats.lockedSkills).toBe(1);
    expect(stats.totalXp).toBe(100);
    expect(stats.targetXp).toBe(300);
    expect(stats.completionPercent).toBe(33);

    const rec = findNextRecommendedSkill(snap.nodes);
    expect(rec?.id).toBe("s2");
  });
});

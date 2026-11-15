import { describe, expect, it } from "vitest";
import { computeTreeLayout } from "./tree-layout";
import type { domain } from "@questify/core";

describe("Tree Layout", () => {
  it("handles empty nodes gracefully", () => {
    const res = computeTreeLayout(new Map());
    expect(res.positions.size).toBe(0);
    expect(res.edges.length).toBe(0);
    expect(res.bounds.width).toBe(0);
  });

  it("places root nodes at depth 0 and children at depth 1 with edges", () => {
    const rootNode: domain.SkillNodeState = {
      id: "math.arithmetic",
      title: "Arithmetic",
      domain: "math",
      description: "",
      parents: [],
      children: ["math.algebra"],
      targetXp: 50,
      xp: 20,
      fraction: 0.4,
      tier: "novice",
      tierIndex: 1,
      locked: false,
      lastExercisedAt: null,
      isRusty: false,
      lessons: [],
      nextBestQuest: null,
    };

    const childNode: domain.SkillNodeState = {
      id: "math.algebra",
      title: "Algebra",
      domain: "math",
      description: "",
      parents: ["math.arithmetic"],
      children: [],
      targetXp: 100,
      xp: 0,
      fraction: 0,
      tier: "none",
      tierIndex: 0,
      locked: false, // unlocked because parent is novice
      lastExercisedAt: null,
      isRusty: false,
      lessons: [],
      nextBestQuest: null,
    };

    const map = new Map<string, domain.SkillNodeState>([
      [rootNode.id, rootNode],
      [childNode.id, childNode],
    ]);

    const res = computeTreeLayout(map);
    expect(res.positions.size).toBe(2);

    const rootPos = res.positions.get("math.arithmetic");
    const childPos = res.positions.get("math.algebra");
    expect(rootPos).toBeDefined();
    expect(childPos).toBeDefined();
    if (!rootPos || !childPos) throw new Error("positions missing");

    // Child should be placed further along the x axis than root
    expect(childPos.x).toBeGreaterThan(rootPos.x);

    // Edge should exist from root to child and be marked unlocked
    expect(res.edges.length).toBe(1);
    expect(res.edges[0]?.fromId).toBe("math.arithmetic");
    expect(res.edges[0]?.toId).toBe("math.algebra");
    expect(res.edges[0]?.unlocked).toBe(true);
  });
});

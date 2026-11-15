import { domain } from "@questify/core";
import { describe, expect, it } from "vitest";
import {
  clampZoom,
  computeRoadmapStats,
  findNextAvailableNode,
  navigateSelection,
  ZOOM_MAX,
  ZOOM_MIN,
} from "./map-model";

const SAMPLE_GRAPH: domain.RoadmapGraph = {
  format_version: 1,
  id: "test-map",
  title: "Test Map",
  goal: "Test Navigation",
  nodes: [
    { id: "root", title: "Root", kind: "course", ref: "root", requires: [] },
    { id: "branch-a", title: "Branch A", kind: "course", ref: "a", requires: ["root"] },
    { id: "branch-b", title: "Branch B", kind: "course", ref: "b", requires: ["root"] },
    { id: "leaf", title: "Leaf", kind: "milestone", requires: ["branch-a", "branch-b"] },
  ],
};

describe("map-model", () => {
  const placement = domain.layout(SAMPLE_GRAPH);

  describe("navigateSelection", () => {
    it("navigates right to dependents", () => {
      // From root -> branch-a or branch-b
      const next = navigateSelection("right", "root", placement, SAMPLE_GRAPH.nodes);
      expect(["branch-a", "branch-b"]).toContain(next);
    });

    it("navigates left to requirements", () => {
      // From leaf -> branch-a or branch-b
      const req = navigateSelection("left", "leaf", placement, SAMPLE_GRAPH.nodes);
      expect(["branch-a", "branch-b"]).toContain(req);

      // From branch-a -> root
      const root = navigateSelection("left", "branch-a", placement, SAMPLE_GRAPH.nodes);
      expect(root).toBe("root");
    });

    it("navigates up and down among siblings in the same layer", () => {
      // branch-a and branch-b are in layer 1
      const down = navigateSelection("down", "branch-a", placement, SAMPLE_GRAPH.nodes);
      expect(down).toBe("branch-b");

      const up = navigateSelection("up", "branch-b", placement, SAMPLE_GRAPH.nodes);
      expect(up).toBe("branch-a");
    });

    it("stays at current node if boundary reached", () => {
      const leftFromRoot = navigateSelection("left", "root", placement, SAMPLE_GRAPH.nodes);
      expect(leftFromRoot).toBe("root");

      const rightFromLeaf = navigateSelection("right", "leaf", placement, SAMPLE_GRAPH.nodes);
      expect(rightFromLeaf).toBe("leaf");
    });
  });

  describe("findNextAvailableNode", () => {
    it("selects the first available node", () => {
      const states = new Map<string, domain.NodeState>([
        ["root", "done"],
        ["branch-a", "available"],
        ["branch-b", "locked"],
        ["leaf", "locked"],
      ]);

      const next = findNextAvailableNode(SAMPLE_GRAPH.nodes, states);
      expect(next).toBe("branch-a");
    });

    it("falls back to in_progress node if no available node", () => {
      const states = new Map<string, domain.NodeState>([
        ["root", "in_progress"],
        ["branch-a", "locked"],
        ["branch-b", "locked"],
        ["leaf", "locked"],
      ]);

      const next = findNextAvailableNode(SAMPLE_GRAPH.nodes, states);
      expect(next).toBe("root");
    });
  });

  describe("computeRoadmapStats", () => {
    it("computes accurate completion percent and hours", () => {
      const states = new Map<string, domain.NodeState>([
        ["root", "done"],
        ["branch-a", "in_progress"],
        ["branch-b", "available"],
        ["leaf", "locked"],
      ]);

      const stats = computeRoadmapStats(SAMPLE_GRAPH.nodes, states);
      expect(stats.totalNodes).toBe(4);
      expect(stats.completedNodes).toBe(1);
      expect(stats.inProgressNodes).toBe(1);
      expect(stats.availableNodes).toBe(1);
      expect(stats.lockedNodes).toBe(1);
      expect(stats.progressPercent).toBe(25);
    });
  });

  describe("clampZoom", () => {
    it("clamps zoom within allowed bounds", () => {
      expect(clampZoom(0.1)).toBe(ZOOM_MIN);
      expect(clampZoom(3.5)).toBe(ZOOM_MAX);
      expect(clampZoom(1.25)).toBe(1.25);
    });
  });
});

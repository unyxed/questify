import { describe, expect, it } from "vitest";
import { SAMPLE_ROADMAP_GPU } from "../testing/sample-roadmap";
import type { RoadmapFile } from "./roadmap";
import { computeLayers, layout, orderLayers } from "./roadmap-layout";

const DIAMOND_ROADMAP: RoadmapFile = {
  format_version: 1,
  id: "diamond-roadmap",
  title: "Diamond Roadmap",
  goal: "Branch and Merge",
  nodes: [
    {
      id: "foundations",
      title: "Foundations",
      kind: "course",
      ref: "foundations",
      requires: [],
      lane: "core",
    },
    {
      id: "algebra",
      title: "Algebra",
      kind: "course",
      ref: "algebra",
      requires: ["foundations"],
      lane: "math",
    },
    {
      id: "concurrency",
      title: "Concurrency",
      kind: "course",
      ref: "concurrency",
      requires: ["foundations"],
      lane: "systems",
    },
    {
      id: "ml-systems",
      title: "ML Systems",
      kind: "course",
      ref: "ml-systems",
      requires: ["algebra", "concurrency"],
      lane: "applications",
    },
  ],
};

const MULTI_LANE_ROADMAP: RoadmapFile = {
  format_version: 1,
  id: "systems-engineer",
  title: "Systems Engineer",
  goal: "Full-stack systems mastery",
  nodes: [
    {
      id: "cs-basics",
      title: "CS Basics",
      kind: "course",
      ref: "cs-basics",
      requires: [],
      lane: "foundations",
    },
    {
      id: "c-programming",
      title: "C Programming",
      kind: "course",
      ref: "c-programming",
      requires: ["cs-basics"],
      lane: "systems",
    },
    {
      id: "discrete-math",
      title: "Discrete Math",
      kind: "course",
      ref: "discrete-math",
      requires: ["cs-basics"],
      lane: "theory",
    },
    {
      id: "os-kernel",
      title: "OS Kernel",
      kind: "course",
      ref: "os-kernel",
      requires: ["c-programming"],
      lane: "systems",
    },
    {
      id: "algorithms",
      title: "Algorithms",
      kind: "course",
      ref: "algorithms",
      requires: ["discrete-math"],
      lane: "theory",
    },
    {
      id: "capstone",
      title: "Distributed OS",
      kind: "milestone",
      requires: ["os-kernel", "algorithms"],
      lane: "capstone",
    },
  ],
};

describe("roadmap-layout (M6.2)", () => {
  describe("computeLayers", () => {
    it("assigns layer 0 to roots and longest path to dependents", () => {
      const layers = computeLayers(SAMPLE_ROADMAP_GPU.nodes);
      expect(layers.get("cpp-basics")).toBe(0);
      expect(layers.get("memory")).toBe(1);
      expect(layers.get("cuda-basics")).toBe(2);
      expect(layers.get("first-kernel-project")).toBe(3);
    });

    it("assigns diamond layers correctly", () => {
      const layers = computeLayers(DIAMOND_ROADMAP.nodes);
      expect(layers.get("foundations")).toBe(0);
      expect(layers.get("algebra")).toBe(1);
      expect(layers.get("concurrency")).toBe(1);
      expect(layers.get("ml-systems")).toBe(2);
    });
  });

  describe("orderLayers", () => {
    it("orders layers deterministically", () => {
      const layerMap = computeLayers(DIAMOND_ROADMAP.nodes);
      const ordered = orderLayers(DIAMOND_ROADMAP.nodes, layerMap);

      expect(ordered).toHaveLength(3);
      expect(ordered[0]).toEqual(["foundations"]);
      expect(ordered[1]).toEqual(["algebra", "concurrency"]);
      expect(ordered[2]).toEqual(["ml-systems"]);
    });
  });

  describe("golden tests on three fixtures (Done when: golden tests pass on three fixtures)", () => {
    it("Fixture 1: Linear chain layout (SAMPLE_ROADMAP_GPU)", () => {
      const placement = layout(SAMPLE_ROADMAP_GPU);

      expect(placement.nodes).toHaveLength(4);
      expect(placement.edges).toHaveLength(3);
      expect(placement.layers).toHaveLength(4);

      // Verify node positions
      const [cpp, mem, cuda, proj] = placement.nodes;
      expect(cpp).toMatchObject({ id: "cpp-basics", layer: 0, order: 0, x: 0, y: 0 });
      expect(mem).toMatchObject({ id: "memory", layer: 1, order: 0, x: 28, y: 0 });
      expect(cuda).toMatchObject({ id: "cuda-basics", layer: 2, order: 0, x: 56, y: 0 });
      expect(proj).toMatchObject({ id: "first-kernel-project", layer: 3, order: 0, x: 84, y: 0 });

      // Golden text representation check
      const text = placement.renderText();
      const expectedGolden = [
        "┌────────────────────┐      ┌────────────────────┐      ┌────────────────────┐      ┌────────────────────┐",
        "│ C++ basics         │──────│ Memory model       │──────│ CUDA basics        │──────│ Ship a kernel      │",
        "└────────────────────┘      └────────────────────┘      └────────────────────┘      └────────────────────┘",
      ].join("\n");

      expect(text).toBe(expectedGolden);
    });

    it("Fixture 2: Diamond DAG layout (DIAMOND_ROADMAP)", () => {
      const placement = layout(DIAMOND_ROADMAP);

      expect(placement.nodes).toHaveLength(4);
      expect(placement.edges).toHaveLength(4);
      expect(placement.layers).toHaveLength(3);

      const fnd = placement.nodes.find((n) => n.id === "foundations");
      const alg = placement.nodes.find((n) => n.id === "algebra");
      const con = placement.nodes.find((n) => n.id === "concurrency");
      const mls = placement.nodes.find((n) => n.id === "ml-systems");

      expect(fnd).toMatchObject({ layer: 0, x: 0, y: 0 });
      expect(alg).toMatchObject({ layer: 1, x: 28, y: 0 });
      expect(con).toMatchObject({ layer: 1, x: 28, y: 4 });
      expect(mls).toMatchObject({ layer: 2, x: 56, y: 0 });

      const text = placement.renderText();
      expect(text).toContain("┌────────────────────┐");
      expect(text).toContain("│ Foundations        │");
      expect(text).toContain("│ Algebra            │");
      expect(text).toContain("│ Concurrency        │");
      expect(text).toContain("│ ML Systems         │");

      // Verify orthogonal branching edge from Foundations to Concurrency
      const lines = placement.lines;
      expect(lines).toHaveLength(7);
      // Line 1: Foundations right to Algebra
      expect(lines[1]).toContain("│ Foundations        │─");
      // Gutter vertical line descending to Concurrency
      expect(lines[2]).toContain("│");
      // Line 5: Concurrency row
      expect(lines[5]).toContain("│ Concurrency        │");
    });

    it("Fixture 3: Multi-lane DAG layout (MULTI_LANE_ROADMAP)", () => {
      const placement = layout(MULTI_LANE_ROADMAP);

      expect(placement.nodes).toHaveLength(6);
      expect(placement.edges).toHaveLength(6);
      expect(placement.layers).toHaveLength(4);

      // Layer 0: cs-basics
      // Layer 1: c-programming, discrete-math
      // Layer 2: os-kernel, algorithms
      // Layer 3: capstone
      expect(placement.layers[0]).toEqual(["cs-basics"]);
      expect(placement.layers[1]).toEqual(["c-programming", "discrete-math"]);
      expect(placement.layers[2]).toEqual(["os-kernel", "algorithms"]);
      expect(placement.layers[3]).toEqual(["capstone"]);

      expect(placement.lanes).toHaveLength(4);
      const laneNames = placement.lanes.map((l) => l.lane);
      expect(laneNames).toContain("foundations");
      expect(laneNames).toContain("systems");
      expect(laneNames).toContain("theory");
      expect(laneNames).toContain("capstone");

      const text = placement.renderText();
      expect(text).toContain("CS Basics");
      expect(text).toContain("C Programming");
      expect(text).toContain("Discrete Math");
      expect(text).toContain("OS Kernel");
      expect(text).toContain("Algorithms");
      expect(text).toContain("Distributed OS");
    });
  });

  describe("empty roadmap layout", () => {
    it("handles empty roadmap gracefully", () => {
      const placement = layout({
        format_version: 1,
        id: "empty",
        title: "Empty",
        goal: "None",
        nodes: [],
      });

      expect(placement.nodes).toEqual([]);
      expect(placement.edges).toEqual([]);
      expect(placement.width).toBe(0);
      expect(placement.height).toBe(0);
      expect(placement.renderText()).toBe("");
    });
  });
});

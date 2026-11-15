import { describe, expect, it } from "vitest";
import { SAMPLE_ROADMAP_GPU } from "../testing/sample-roadmap";
import {
  findGroupCycle,
  resolveNodeState,
  topologicalSort,
  validateRoadmap,
  type RoadmapFile,
  type RoadmapNode,
} from "./roadmap";

function makeSampleRoadmap(overrides: Partial<RoadmapFile> = {}): RoadmapFile {
  return {
    format_version: 1,
    id: "gpu-engineer",
    title: "GPU Engineer",
    goal: "Write and profile fast GPU kernels",
    nodes: [
      {
        id: "cpp-basics",
        title: "C++ Basics",
        kind: "course",
        ref: "cpp-basics",
        requires: [],
        lane: "foundations",
        hours: 20,
      },
      {
        id: "memory",
        title: "Memory Model",
        kind: "course",
        ref: "cpp-memory",
        requires: ["cpp-basics"],
        lane: "foundations",
        hours: 15,
      },
      {
        id: "cuda-basics",
        title: "CUDA Basics",
        kind: "course",
        ref: "cuda-basics",
        requires: ["memory"],
        lane: "gpu",
        hours: 30,
      },
      {
        id: "first-kernel-project",
        title: "Ship a Kernel",
        kind: "milestone",
        requires: ["cuda-basics"],
        lane: "projects",
      },
    ],
    ...overrides,
  };
}

describe("roadmap domain & validation (M6.1)", () => {
  it("validates a clean roadmap with 0 findings", () => {
    const roadmap = makeSampleRoadmap();
    const result = validateRoadmap(roadmap);

    expect(result.valid).toBe(true);
    expect(result.findings).toEqual([]);
    expect(result.cycle).toBeUndefined();
  });

  describe("R001: metadata rules", () => {
    it("rejects unsupported format_version", () => {
      const roadmap = makeSampleRoadmap({
        format_version: 2 as 1,
      });
      const result = validateRoadmap(roadmap);

      expect(result.valid).toBe(false);
      expect(result.findings.some((f) => f.rule === "R001" && f.field === "format_version")).toBe(
        true,
      );
    });

    it("rejects non-slug roadmap id", () => {
      const roadmap = makeSampleRoadmap({ id: "Invalid ID!" });
      const result = validateRoadmap(roadmap);

      expect(result.valid).toBe(false);
      expect(result.findings.some((f) => f.rule === "R001" && f.field === "id")).toBe(true);
    });

    it("rejects empty title or goal", () => {
      const roadmap = makeSampleRoadmap({ title: "   ", goal: "" });
      const result = validateRoadmap(roadmap);

      expect(result.valid).toBe(false);
      expect(result.findings.some((f) => f.rule === "R001" && f.field === "title")).toBe(true);
      expect(result.findings.some((f) => f.rule === "R001" && f.field === "goal")).toBe(true);
    });
  });

  describe("R002: unique IDs and existing requirements", () => {
    it("rejects duplicate node IDs", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          { id: "node-a", title: "Node A", kind: "milestone", requires: [] },
          { id: "node-a", title: "Node A Duplicate", kind: "milestone", requires: [] },
        ],
      });
      const result = validateRoadmap(roadmap);

      expect(result.valid).toBe(false);
      expect(result.findings.some((f) => f.rule === "R002" && f.field === "nodes.node-a")).toBe(
        true,
      );
      expect(result.findings[0]?.message).toContain("duplicate node id 'node-a'");
    });

    it("rejects requirements that do not exist", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          {
            id: "node-b",
            title: "Node B",
            kind: "milestone",
            requires: ["ghost-node"],
          },
        ],
      });
      const result = validateRoadmap(roadmap);

      expect(result.valid).toBe(false);
      expect(
        result.findings.some((f) => f.rule === "R002" && f.field === "nodes.node-b.requires"),
      ).toBe(true);
      expect(result.findings[0]?.message).toContain("requires non-existent node 'ghost-node'");
    });

    it("rejects a node requiring itself", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          {
            id: "self-loop",
            title: "Self Loop",
            kind: "milestone",
            requires: ["self-loop"],
          },
        ],
      });
      const result = validateRoadmap(roadmap);

      expect(result.valid).toBe(false);
      expect(
        result.findings.some((f) => f.rule === "R002" && f.field === "nodes.self-loop.requires"),
      ).toBe(true);
    });
  });

  describe("R003: cycle detection (Done when: a cyclic fixture is rejected)", () => {
    it("rejects a 2-node direct cycle and reports the cycle path", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          { id: "alpha", title: "Alpha", kind: "milestone", requires: ["beta"] },
          { id: "beta", title: "Beta", kind: "milestone", requires: ["alpha"] },
        ],
      });

      const result = validateRoadmap(roadmap);
      expect(result.valid).toBe(false);

      const cycleFinding = result.findings.find((f) => f.rule === "R003");
      expect(cycleFinding).toBeDefined();
      expect(cycleFinding?.message).toContain("cycle detected: alpha -> beta -> alpha");
      expect(result.cycle).toEqual(["alpha", "beta", "alpha"]);
    });

    it("rejects a 3-node cyclic fixture (cpp-basics -> memory -> cuda-basics -> cpp-basics)", () => {
      const roadmap: RoadmapFile = {
        format_version: 1,
        id: "cyclic-roadmap",
        title: "Cyclic Roadmap",
        goal: "Test cycle detection",
        nodes: [
          {
            id: "cpp-basics",
            title: "C++ Basics",
            kind: "course",
            ref: "cpp-basics",
            requires: ["cuda-basics"], // creates cycle!
          },
          {
            id: "memory",
            title: "Memory",
            kind: "course",
            ref: "cpp-memory",
            requires: ["cpp-basics"],
          },
          {
            id: "cuda-basics",
            title: "CUDA Basics",
            kind: "course",
            ref: "cuda-basics",
            requires: ["memory"],
          },
        ],
      };

      const result = validateRoadmap(roadmap);
      expect(result.valid).toBe(false);
      expect(result.cycle).toEqual(["cpp-basics", "cuda-basics", "memory", "cpp-basics"]);

      const finding = result.findings.find((f) => f.rule === "R003");
      expect(finding).toBeDefined();
      expect(finding?.message).toContain(
        "cycle detected: cpp-basics -> cuda-basics -> memory -> cpp-basics",
      );
    });

    it("accepts a diamond DAG without falsely flagging a cycle", () => {
      //   root
      //  /    \
      // left  right
      //  \    /
      //   join
      const roadmap = makeSampleRoadmap({
        nodes: [
          { id: "root", title: "Root", kind: "milestone", requires: [] },
          { id: "left", title: "Left Branch", kind: "milestone", requires: ["root"] },
          { id: "right", title: "Right Branch", kind: "milestone", requires: ["root"] },
          { id: "join", title: "Join Point", kind: "milestone", requires: ["left", "right"] },
        ],
      });

      const result = validateRoadmap(roadmap);
      expect(result.valid).toBe(true);
      expect(result.cycle).toBeUndefined();
    });

    it("finds a cycle even in disconnected components", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          // Component 1: valid
          { id: "valid-1", title: "Valid 1", kind: "milestone", requires: [] },
          { id: "valid-2", title: "Valid 2", kind: "milestone", requires: ["valid-1"] },
          // Component 2: cycle
          { id: "cycle-x", title: "X", kind: "milestone", requires: ["cycle-y"] },
          { id: "cycle-y", title: "Y", kind: "milestone", requires: ["cycle-x"] },
        ],
      });

      const result = validateRoadmap(roadmap);
      expect(result.valid).toBe(false);
      expect(result.cycle).toEqual(["cycle-x", "cycle-y", "cycle-x"]);
    });
  });

  describe("R004: ref requirements for course and lesson nodes", () => {
    it("rejects course or lesson node missing ref", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          { id: "course-no-ref", title: "Course", kind: "course", requires: [] },
          { id: "lesson-empty-ref", title: "Lesson", kind: "lesson", ref: "  ", requires: [] },
        ],
      });

      const result = validateRoadmap(roadmap);
      expect(result.valid).toBe(false);
      expect(
        result.findings.some((f) => f.rule === "R004" && f.field === "nodes.course-no-ref.ref"),
      ).toBe(true);
      expect(
        result.findings.some((f) => f.rule === "R004" && f.field === "nodes.lesson-empty-ref.ref"),
      ).toBe(true);
    });

    it("allows skill and milestone nodes without ref", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          { id: "my-skill", title: "Skill Node", kind: "skill", requires: [] },
          { id: "my-milestone", title: "Milestone Node", kind: "milestone", requires: [] },
        ],
      });

      const result = validateRoadmap(roadmap);
      expect(result.findings.filter((f) => f.rule === "R004")).toHaveLength(0);
    });
  });

  describe("R005: 200 node limit", () => {
    it("rejects roadmaps exceeding 200 nodes", () => {
      const nodes: RoadmapNode[] = [];
      for (let i = 0; i < 201; i++) {
        nodes.push({
          id: `node-${String(i)}`,
          title: `Node ${String(i)}`,
          kind: "milestone",
          requires: [],
        });
      }
      const roadmap = makeSampleRoadmap({ nodes });
      const result = validateRoadmap(roadmap);

      expect(result.valid).toBe(false);
      expect(result.findings.some((f) => f.rule === "R005")).toBe(true);
      expect(result.findings.find((f) => f.rule === "R005")?.message).toContain("201 nodes");
    });
  });

  describe("R006: lane and group slug validation", () => {
    it("rejects non-slug lane or group", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          {
            id: "bad-lane",
            title: "Bad Lane",
            kind: "milestone",
            requires: [],
            lane: "Invalid Lane!",
            group: "Not_A_Slug",
          },
        ],
      });

      const result = validateRoadmap(roadmap);
      expect(result.valid).toBe(false);
      expect(
        result.findings.some((f) => f.rule === "R006" && f.field === "nodes.bad-lane.lane"),
      ).toBe(true);
      expect(
        result.findings.some((f) => f.rule === "R006" && f.field === "nodes.bad-lane.group"),
      ).toBe(true);
    });
  });

  describe("R007: group hierarchy cycles", () => {
    it("detects and rejects group cycles", () => {
      const nodes: RoadmapNode[] = [
        { id: "grp-a", title: "Group A", kind: "milestone", requires: [], group: "grp-b" },
        { id: "grp-b", title: "Group B", kind: "milestone", requires: [], group: "grp-a" },
      ];
      expect(findGroupCycle(nodes)).toEqual(["grp-a", "grp-b", "grp-a"]);

      const roadmap = makeSampleRoadmap({ nodes });
      const result = validateRoadmap(roadmap);
      expect(result.valid).toBe(false);
      expect(result.findings.some((f) => f.rule === "R007")).toBe(true);
    });
  });

  describe("R008: hours must be positive", () => {
    it("rejects non-positive hours", () => {
      const roadmap = makeSampleRoadmap({
        nodes: [
          {
            id: "zero-hours",
            title: "Zero Hours",
            kind: "milestone",
            requires: [],
            hours: 0,
          },
        ],
      });

      const result = validateRoadmap(roadmap);
      expect(result.valid).toBe(false);
      expect(
        result.findings.some((f) => f.rule === "R008" && f.field === "nodes.zero-hours.hours"),
      ).toBe(true);
    });
  });

  describe("topologicalSort", () => {
    it("sorts nodes in dependency order (roots first)", () => {
      const roadmap = makeSampleRoadmap();
      const sorted = topologicalSort(roadmap.nodes);

      expect(sorted).not.toBeNull();
      const ids = sorted?.map((n) => n.id);
      expect(ids).toEqual(["cpp-basics", "memory", "cuda-basics", "first-kernel-project"]);
    });

    it("returns null if graph has a cycle", () => {
      const cyclicNodes: RoadmapNode[] = [
        { id: "x", title: "X", kind: "milestone", requires: ["y"] },
        { id: "y", title: "Y", kind: "milestone", requires: ["x"] },
      ];
      expect(topologicalSort(cyclicNodes)).toBeNull();
    });
  });

  describe("resolveNodeState", () => {
    it("resolves node states correctly based on requirements and progress", () => {
      const roadmap = makeSampleRoadmap();

      // Case 1: Fresh start (nothing completed)
      // cpp-basics: roots with no requirements -> available
      // memory: requires cpp-basics which is not done -> locked
      expect(resolveNodeState("cpp-basics", roadmap, {})).toBe("available");
      expect(resolveNodeState("memory", roadmap, {})).toBe("locked");
      expect(resolveNodeState("cuda-basics", roadmap, {})).toBe("locked");
      expect(resolveNodeState("first-kernel-project", roadmap, {})).toBe("locked");

      // Case 2: cpp-basics partially started (1 completed lesson)
      const inProgressContext = {
        isCourseCompleted: () => false,
        courseCompletedLessons: (c: string) => (c === "cpp-basics" ? 1 : 0),
      };
      expect(resolveNodeState("cpp-basics", roadmap, inProgressContext)).toBe("in_progress");
      expect(resolveNodeState("memory", roadmap, inProgressContext)).toBe("locked");

      // Case 3: cpp-basics is done
      const cppDoneContext = {
        isCourseCompleted: (c: string) => c === "cpp-basics",
        courseCompletedLessons: (c: string) => (c === "cpp-basics" ? 5 : 0),
      };
      expect(resolveNodeState("cpp-basics", roadmap, cppDoneContext)).toBe("done");
      // memory is now available!
      expect(resolveNodeState("memory", roadmap, cppDoneContext)).toBe("available");
      expect(resolveNodeState("cuda-basics", roadmap, cppDoneContext)).toBe("locked");

      // Case 4: cpp-basics and memory are done
      const memoryDoneContext = {
        isCourseCompleted: (c: string) => c === "cpp-basics" || c === "cpp-memory",
      };
      expect(resolveNodeState("memory", roadmap, memoryDoneContext)).toBe("done");
      expect(resolveNodeState("cuda-basics", roadmap, memoryDoneContext)).toBe("available");

      // Case 5: all courses done, milestone marked started vs done
      const allCoursesDone = {
        isCourseCompleted: () => true,
        markedNodeStates: new Map<string, "started" | "done">([
          ["first-kernel-project", "started"],
        ]),
      };
      expect(resolveNodeState("first-kernel-project", roadmap, allCoursesDone)).toBe("in_progress");

      const milestoneDone = {
        isCourseCompleted: () => true,
        markedNodeStates: new Map<string, "started" | "done">([["first-kernel-project", "done"]]),
      };
      expect(resolveNodeState("first-kernel-project", roadmap, milestoneDone)).toBe("done");
    });
  });

  describe("roadmap fixture acceptance", () => {
    it("accepts SAMPLE_ROADMAP_GPU fixture", () => {
      const result = validateRoadmap(SAMPLE_ROADMAP_GPU);
      expect(result.valid).toBe(true);
      expect(result.findings).toHaveLength(0);
    });
  });
});

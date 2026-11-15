import { describe, expect, it } from "vitest";
import { validateRoadmap } from "../domain/roadmap";
import { SAMPLE_ROADMAP_CYCLIC_TOML, SAMPLE_ROADMAP_DIAMOND_TOML } from "../testing/sample-roadmap";
import { parseRoadmapFile, stringifyRoadmapFile } from "./roadmap";

const VALID_ROADMAP_TOML = `format_version = 1
id = "gpu-engineer"
title = "GPU engineer"
goal = "Write and profile fast GPU kernels"

[[nodes]]
id = "cpp-basics"
title = "C++ basics"
kind = "course"
ref = "cpp-basics"
requires = []
lane = "foundations"
hours = 20

[[nodes]]
id = "memory"
title = "Memory model"
kind = "course"
ref = "cpp-memory"
requires = ["cpp-basics"]

[[nodes]]
id = "cuda-basics"
title = "CUDA basics"
kind = "course"
ref = "cuda-basics"
requires = ["memory"]

[[nodes]]
id = "first-kernel-project"
title = "Ship a kernel"
kind = "milestone"
requires = ["cuda-basics"]
`;

describe("roadmap format", () => {
  it("parses a valid roadmap TOML file", () => {
    const result = parseRoadmapFile(VALID_ROADMAP_TOML);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.format_version).toBe(1);
    expect(result.value.id).toBe("gpu-engineer");
    expect(result.value.title).toBe("GPU engineer");
    expect(result.value.goal).toBe("Write and profile fast GPU kernels");
    expect(result.value.nodes).toHaveLength(4);

    expect(result.value.nodes[0]).toEqual({
      id: "cpp-basics",
      title: "C++ basics",
      kind: "course",
      ref: "cpp-basics",
      requires: [],
      lane: "foundations",
      hours: 20,
    });

    expect(result.value.nodes[3]).toEqual({
      id: "first-kernel-project",
      title: "Ship a kernel",
      kind: "milestone",
      requires: ["cuda-basics"],
    });
  });

  it("rejects invalid TOML syntax", () => {
    const result = parseRoadmapFile("format_version = 1\n[invalid toml");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toContain("not valid TOML");
  });

  it("rejects unsupported format_version", () => {
    const result = parseRoadmapFile(
      VALID_ROADMAP_TOML.replace("format_version = 1", "format_version = 2"),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.includes("unsupported format_version"))).toBe(true);
  });

  it("rejects non-slug roadmap id", () => {
    const result = parseRoadmapFile(
      VALID_ROADMAP_TOML.replace('id = "gpu-engineer"', 'id = "GPU Engineer!"'),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.includes("slug"))).toBe(true);
  });

  it("rejects empty title or goal", () => {
    const result = parseRoadmapFile(
      VALID_ROADMAP_TOML.replace('title = "GPU engineer"', 'title = ""'),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.includes("title"))).toBe(true);
  });

  it("rejects invalid node kind", () => {
    const toml = VALID_ROADMAP_TOML.replace('kind = "milestone"', 'kind = "super-quest"');
    const result = parseRoadmapFile(toml);
    expect(result.ok).toBe(false);
  });

  it("rejects negative or zero hours", () => {
    const toml = VALID_ROADMAP_TOML.replace("hours = 20", "hours = -5");
    const result = parseRoadmapFile(toml);
    expect(result.ok).toBe(false);
  });

  it("round-trips through stringifyRoadmapFile", () => {
    const parsed = parseRoadmapFile(VALID_ROADMAP_TOML);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const toml = stringifyRoadmapFile(parsed.value);
    const reparsed = parseRoadmapFile(toml);
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;
    expect(reparsed.value).toEqual(parsed.value);
  });

  it("rejects cyclic fixture with cycle path finding (Done when: a cyclic fixture is rejected)", () => {
    const parsed = parseRoadmapFile(SAMPLE_ROADMAP_CYCLIC_TOML);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const validated = validateRoadmap(parsed.value);
    expect(validated.valid).toBe(false);
    expect(validated.cycle).toEqual(["cpp-basics", "cuda-basics", "memory", "cpp-basics"]);
    expect(validated.findings.some((f) => f.rule === "R003")).toBe(true);
  });

  it("accepts diamond DAG fixture", () => {
    const parsed = parseRoadmapFile(SAMPLE_ROADMAP_DIAMOND_TOML);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const validated = validateRoadmap(parsed.value);
    expect(validated.valid).toBe(true);
    expect(validated.findings).toHaveLength(0);
  });
});

import { describe, expect, it } from "vitest";
import { layoutIssues, parseLayoutFile, type KnownIds } from "./layout";

const known: KnownIds = {
  views: new Set(["lesson", "editor", "tests", "inspector", "map"]),
  rail: new Set(["home", "quest", "map", "settings"]),
  dock: new Set(["xpRing", "level", "streak"]),
};

const study = {
  format_version: 1,
  name: "Study",
  rail: ["home", "quest", "map", "settings"],
  dock: ["xpRing", "level", "streak"],
  root: {
    type: "split",
    direction: "row",
    sizes: [30, 70],
    children: [
      { type: "view", id: "lesson" },
      {
        type: "split",
        direction: "column",
        children: [
          { type: "view", id: "editor" },
          { type: "tabs", views: ["tests", "inspector"], active: "tests" },
        ],
      },
    ],
  },
};

const t = (v: unknown) => JSON.stringify(v);

describe("parseLayoutFile", () => {
  it("accepts a nested split/tabs/view tree", () => {
    const r = parseLayoutFile(t(study));
    expect(r.ok).toBe(true);
  });

  it("rejects a split with fewer than two children", () => {
    const r = parseLayoutFile(
      t({
        ...study,
        root: { type: "split", direction: "row", children: [{ type: "view", id: "lesson" }] },
      }),
    );
    expect(r.ok).toBe(false);
  });

  it("rejects sizes that do not match the children or do not add up to 100", () => {
    const wrongLength = { ...study.root, sizes: [100] };
    const wrongSum = { ...study.root, sizes: [30, 30] };
    expect(parseLayoutFile(t({ ...study, root: wrongLength })).ok).toBe(false);
    expect(parseLayoutFile(t({ ...study, root: wrongSum })).ok).toBe(false);
  });

  it("rejects an active tab that is not one of the tabs", () => {
    const root = { type: "tabs", views: ["tests", "inspector"], active: "map" };
    expect(parseLayoutFile(t({ ...study, root })).ok).toBe(false);
  });

  it("rejects trees nested deeper than 6 levels", () => {
    let node: unknown = { type: "view", id: "lesson" };
    for (let i = 0; i < 8; i++) {
      node = { type: "split", direction: "row", children: [node, { type: "view", id: "editor" }] };
    }
    expect(parseLayoutFile(t({ ...study, root: node })).ok).toBe(false);
  });

  it("reports invalid JSON in plain words", () => {
    const r = parseLayoutFile("[1,");
    expect(!r.ok && r.errors[0]).toMatch(/not valid JSON/i);
  });
});

describe("layoutIssues (semantic checks against the app's known ids)", () => {
  const parsed = (v: unknown) => {
    const r = parseLayoutFile(t(v));
    if (!r.ok) throw new Error(r.errors.join("; "));
    return r.value;
  };

  it("has no issues for a valid layout", () => {
    expect(layoutIssues(parsed(study), known)).toEqual([]);
  });

  it("flags unknown view, rail and dock ids by name", () => {
    const bad = parsed({
      ...study,
      rail: ["home", "nope"],
      dock: ["xpRing", "ghost"],
      root: { type: "view", id: "missing" },
    });
    const issues = layoutIssues(bad, known).join("\n");
    expect(issues).toContain("missing");
    expect(issues).toContain("nope");
    expect(issues).toContain("ghost");
  });

  it("flags duplicate rail or dock items", () => {
    const bad = parsed({ ...study, rail: ["home", "home"] });
    expect(layoutIssues(bad, known).join("\n")).toMatch(/home/);
  });
});

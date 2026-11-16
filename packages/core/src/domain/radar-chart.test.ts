import { describe, expect, it } from "vitest";
import type { ProgressSnapshot } from "./progress-projection";
import { computeRadarChart, deriveRpgStats, deriveRpgVitals } from "./radar-chart";

const AXES = [
  { key: "intel", label: "Intel", value: 50, maxValue: 100 },
  { key: "craft", label: "Craft", value: 100, maxValue: 100 },
  { key: "psyche", label: "Psyche", value: 0, maxValue: 100 },
  { key: "physical", label: "Physical", value: 25, maxValue: 100 },
  { key: "core", label: "Core", value: 75, maxValue: 100 },
  { key: "spiritual", label: "Spiritual", value: 100, maxValue: 100 },
];

function snapshotOf(overrides: Partial<ProgressSnapshot> = {}): ProgressSnapshot {
  return {
    xp: 450,
    level: 4,
    levelFloorXp: 300,
    nextLevelXp: 600,
    streak: {
      current: 5,
      longest: 8,
      lastActiveDay: "2026-11-15",
      restDays: [],
      freezesLeft: 2,
    },
    lessons: new Map([
      [
        "c::l1",
        {
          status: "completed",
          attempts: 1,
          failedSubmits: 0,
          xpAwarded: 50,
          hintsUsed: 0,
          revealed: false,
          unlockedTiers: [],
          deliveredHints: [],
        },
      ],
      [
        "c::l2",
        {
          status: "completed",
          attempts: 3,
          failedSubmits: 2,
          xpAwarded: 50,
          hintsUsed: 1,
          revealed: false,
          unlockedTiers: [1],
          deliveredHints: [],
        },
      ],
    ]),
    activity: new Map(),
    hintPenalties: new Map(),
    ignored: { future: 0, invalidTime: 0 },
    ...overrides,
  };
}

describe("Radar Chart Domain Math", () => {
  it("rejects less than 3 axes", () => {
    expect(() =>
      computeRadarChart([
        { key: "a", label: "A", value: 10, maxValue: 20 },
        { key: "b", label: "B", value: 5, maxValue: 20 },
      ]),
    ).toThrow(/requires at least 3 axes/);
  });

  it("computes symmetrical web rings and coordinates for 6 axes", () => {
    const model = computeRadarChart(AXES, { size: 300, rings: 5, labelOffset: 20 });
    expect(model.size).toBe(300);
    expect(model.center).toEqual({ x: 150, y: 150 });
    expect(model.axes.length).toBe(6);
    expect(model.webRings.length).toBe(5);

    // Top-center axis starts at angle -PI/2
    const firstAxis = model.axes[0];
    expect(firstAxis?.key).toBe("intel");
    expect(firstAxis?.angleRad).toBeCloseTo(-Math.PI / 2, 5);
    // When angle is -PI/2, cos is 0 and sin is -1 (directly above center)
    expect(firstAxis?.axisEndpoint.x).toBeCloseTo(150, 2);
    expect(firstAxis?.axisEndpoint.y).toBeLessThan(150);

    // Fraction check (no normalization: each axis uses its own maxValue)
    expect(firstAxis?.fraction).toBe(0.5);
    expect(model.axes[1]?.fraction).toBe(1.0);
    expect(model.axes[2]?.fraction).toBe(0.0);

    // Web ring strings formatted properly
    expect(model.webRings[0]?.polygonPointsString).toContain(",");
    expect(model.dataPolygonPointsString).toContain(",");
  });

  it("draws a normalized profile with the strongest axis on the outer ring", () => {
    const model = computeRadarChart(
      [
        { key: "a", label: "A", value: 10, maxValue: 100 }, // .1
        { key: "b", label: "B", value: 50, maxValue: 100 }, // .5 (strongest)
        { key: "c", label: "C", value: 100, maxValue: 1000 }, // .1
      ],
      { normalize: true },
    );

    expect(model.axes[1]?.rawFraction).toBe(0.5);
    expect(model.axes[1]?.fraction).toBe(1);
    expect(model.axes[0]?.fraction).toBeCloseTo(0.2, 6);
    expect(model.axes[2]?.fraction).toBeCloseTo(0.2, 6);
  });

  it("keeps every axis at the center when a profile is empty", () => {
    const model = computeRadarChart(
      [
        { key: "a", label: "A", value: 0, maxValue: 100 },
        { key: "b", label: "B", value: 0, maxValue: 100 },
        { key: "c", label: "C", value: 0, maxValue: 100 },
      ],
      { normalize: true },
    );

    expect(model.axes.map((axis) => axis.fraction)).toEqual([0, 0, 0]);
    expect(model.dataPolygonPointsString).toContain(",");
  });

  it("derives RPG stats against fixed targets, not against their own values", () => {
    const stats = deriveRpgStats(snapshotOf());
    const byKey = new Map(stats.map((stat) => [stat.key, stat]));

    expect(stats.length).toBe(6);
    expect(byKey.get("intel")).toMatchObject({ value: 450, maxValue: 5000 });
    expect(byKey.get("craft")).toMatchObject({ value: 2, maxValue: 60 });
    expect(byKey.get("psyche")).toMatchObject({ value: 1, maxValue: 40 }); // 1 clean pass
    expect(byKey.get("spiritual")).toMatchObject({ value: 1, maxValue: 40 }); // 1 without hints
    expect(byKey.get("physical")).toMatchObject({ value: 5, maxValue: 30 });
    expect(byKey.get("core")).toMatchObject({ value: 4, maxValue: 20 });
  });

  it("gives two different profiles two different shapes", () => {
    const early = computeRadarChart(deriveRpgStats(snapshotOf({ xp: 0, level: 1 })), {
      normalize: true,
    });
    const later = computeRadarChart(
      deriveRpgStats(
        snapshotOf({
          xp: 4000,
          level: 9,
          streak: {
            current: 25,
            longest: 25,
            lastActiveDay: "2026-11-15",
            restDays: [],
            freezesLeft: 0,
          },
        }),
      ),
      { normalize: true },
    );

    const earlyShape = early.axes.map((axis) => Math.round(axis.fraction * 100));
    const laterShape = later.axes.map((axis) => Math.round(axis.fraction * 100));
    expect(earlyShape).not.toEqual(laterShape);
    // Every axis used to sit at two thirds of its own max, so the polygon never moved.
    expect(new Set(earlyShape).size).toBeGreaterThan(1);
    expect(new Set(laterShape).size).toBeGreaterThan(1);
  });

  it("derives vitals from the rest-day allowance and clean submit rate", () => {
    expect(deriveRpgVitals(snapshotOf()).energy).toBe(100); // 2 of 2 rest days left

    const noRestDays = snapshotOf({
      streak: {
        current: 5,
        longest: 8,
        lastActiveDay: "2026-11-15",
        restDays: ["2026-11-10", "2026-11-11"],
        freezesLeft: 0,
      },
    });
    expect(deriveRpgVitals(noRestDays).energy).toBe(0);

    // 1 of the 2 completed lessons passed with no failed submit.
    expect(deriveRpgVitals(snapshotOf()).focus).toBe(50);
  });

  it("reads 0% on a fresh profile instead of inventing a floor", () => {
    const fresh = snapshotOf({
      xp: 0,
      level: 1,
      levelFloorXp: 0,
      nextLevelXp: 100,
      streak: {
        current: 0,
        longest: 0,
        lastActiveDay: null,
        restDays: [],
        freezesLeft: 2,
      },
      lessons: new Map(),
    });

    const vitals = deriveRpgVitals(fresh);
    expect(vitals.energy).toBe(100);
    expect(vitals.focus).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import type { ProgressSnapshot } from "./progress-projection";
import { computeRadarChart, deriveRpgStats, deriveRpgVitals } from "./radar-chart";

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
    const axes = [
      { key: "intel", label: "Intel", value: 50, maxValue: 100 },
      { key: "craft", label: "Craft", value: 100, maxValue: 100 },
      { key: "psyche", label: "Psyche", value: 0, maxValue: 100 },
      { key: "physical", label: "Physical", value: 25, maxValue: 100 },
      { key: "core", label: "Core", value: 75, maxValue: 100 },
      { key: "spiritual", label: "Spiritual", value: 100, maxValue: 100 },
    ];

    const model = computeRadarChart(axes, { size: 300, rings: 5, labelOffset: 20 });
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

    // Fraction check
    expect(firstAxis?.fraction).toBe(0.5);
    expect(model.axes[1]?.fraction).toBe(1.0);
    expect(model.axes[2]?.fraction).toBe(0.0);

    // Web ring strings formatted properly
    expect(model.webRings[0]?.polygonPointsString).toContain(",");
    expect(model.dataPolygonPointsString).toContain(",");
  });

  it("derives RPG stats and vitals from progress snapshot", () => {
    const fakeSnapshot: ProgressSnapshot = {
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
    };

    const stats = deriveRpgStats(fakeSnapshot);
    expect(stats.length).toBe(6);
    expect(stats.find((s) => s.key === "intel")?.value).toBe(450);
    expect(stats.find((s) => s.key === "craft")?.value).toBe(2);
    expect(stats.find((s) => s.key === "psyche")?.value).toBe(1); // 1 clean pass
    expect(stats.find((s) => s.key === "spiritual")?.value).toBe(1); // 1 without hints
    expect(stats.find((s) => s.key === "core")?.value).toBe(4); // level 4

    const vitals = deriveRpgVitals(fakeSnapshot);
    expect(vitals.hp).toBe(100); // active today
    expect(vitals.focus).toBeGreaterThanOrEqual(50);
  });
});

import type { ProgressSnapshot } from "./progress-projection";
import { DEFAULT_FREEZE_RULES } from "./streak";

export interface RadarAxisInput {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly maxValue: number;
}

export interface RadarPoint {
  readonly x: number;
  readonly y: number;
}

export interface RadarAxisModel {
  readonly key: string;
  readonly label: string;
  readonly angleRad: number;
  readonly axisEndpoint: RadarPoint;
  readonly labelPoint: RadarPoint;
  readonly value: number;
  readonly maxValue: number;
  /** How far along this axis's own scale the value is (0 to 1). */
  readonly rawFraction: number;
  /**
   * Where the point is drawn. Equal to `rawFraction` unless the chart normalizes to the strongest
   * axis, in which case the best axis is 1 and the rest are their share of it.
   */
  readonly fraction: number;
  readonly dataPoint: RadarPoint;
}

export interface RadarWebRing {
  readonly fraction: number;
  readonly points: readonly RadarPoint[];
  readonly polygonPointsString: string;
}

export interface RadarChartModel {
  readonly size: number;
  readonly center: RadarPoint;
  readonly radius: number;
  readonly axes: readonly RadarAxisModel[];
  readonly webRings: readonly RadarWebRing[];
  readonly dataPolygonPointsString: string;
}

export interface RadarOptions {
  readonly size?: number;
  readonly rings?: number;
  readonly labelOffset?: number;
  /**
   * Draw the axes relative to the strongest one instead of to each axis's own `maxValue`: the best
   * axis reaches the outer ring and the others show their share of it. This is a profile (how your
   * attributes compare to each other), not an absolute reading; `value`, `maxValue` and
   * `rawFraction` keep the absolute numbers for the tags.
   */
  readonly normalize?: boolean;
}

/**
 * Computes deterministic geometric coordinates for an N-axis spider/radar chart.
 * Uses pure trigonometry with top-center alignment (angle -PI/2 at index 0).
 */
export function computeRadarChart(
  axes: readonly RadarAxisInput[],
  options?: RadarOptions,
): RadarChartModel {
  const size = options?.size ?? 280;
  const ringCount = Math.max(1, options?.rings ?? 5);
  const labelOffset = options?.labelOffset ?? 24;

  const center: RadarPoint = { x: size / 2, y: size / 2 };
  const radius = size / 2 - labelOffset - 8;
  const count = axes.length;

  if (count < 3) {
    throw new Error("A radar chart requires at least 3 axes");
  }

  const axisModels: RadarAxisModel[] = [];
  const dataPoints: RadarPoint[] = [];

  const rawFractions = axes.map((axis) =>
    axis.maxValue > 0 ? Math.min(1, Math.max(0, axis.value / axis.maxValue)) : 0,
  );
  // With `normalize` the strongest axis defines the outer ring; without it every axis uses its own
  // `maxValue` and `scale` stays 1.
  const strongest = rawFractions.reduce((max, f) => (f > max ? f : max), 0);
  const scale = options?.normalize === true && strongest > 0 ? strongest : 1;

  for (let i = 0; i < count; i++) {
    const axis = axes[i];
    if (!axis) {
      continue;
    }
    // Top-center start (-PI/2), moving clockwise
    const angleRad = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    const axisEndpoint: RadarPoint = {
      x: center.x + radius * cos,
      y: center.y + radius * sin,
    };

    const labelPoint: RadarPoint = {
      x: center.x + (radius + labelOffset) * cos,
      y: center.y + (radius + labelOffset) * sin,
    };

    const rawFraction = rawFractions[i] ?? 0;
    const fraction = Math.min(1, rawFraction / scale);

    const dataPoint: RadarPoint = {
      x: center.x + radius * fraction * cos,
      y: center.y + radius * fraction * sin,
    };

    dataPoints.push(dataPoint);
    axisModels.push({
      key: axis.key,
      label: axis.label,
      angleRad,
      axisEndpoint,
      labelPoint,
      value: axis.value,
      maxValue: axis.maxValue,
      rawFraction,
      fraction,
      dataPoint,
    });
  }

  // Concentric polygon web rings (levels 1/N to 1.0)
  const webRings: RadarWebRing[] = [];
  for (let r = 1; r <= ringCount; r++) {
    const ringFraction = r / ringCount;
    const ringRadius = radius * ringFraction;
    const ringPoints: RadarPoint[] = [];

    for (let i = 0; i < count; i++) {
      const angleRad = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      ringPoints.push({
        x: center.x + ringRadius * Math.cos(angleRad),
        y: center.y + ringRadius * Math.sin(angleRad),
      });
    }

    const polygonPointsString = ringPoints
      .map((p) => `${String(Math.round(p.x * 10) / 10)},${String(Math.round(p.y * 10) / 10)}`)
      .join(" ");

    webRings.push({
      fraction: ringFraction,
      points: ringPoints,
      polygonPointsString,
    });
  }

  const dataPolygonPointsString = dataPoints
    .map((p) => `${String(Math.round(p.x * 10) / 10)},${String(Math.round(p.y * 10) / 10)}`)
    .join(" ");

  return {
    size,
    center,
    radius,
    axes: axisModels,
    webRings,
    dataPolygonPointsString,
  };
}

/**
 * The top of each attribute axis: what counts as a full bar. Round numbers, chosen to outlast a
 * personal course library (5000 XP is about level 10), not promises the app makes. Only the ratio
 * to the value matters, so changing one retunes the axis instead of breaking it.
 */
export const RPG_AXIS_TARGETS = {
  xp: 5000,
  lessons: 60,
  cleanPasses: 40,
  streakDays: 30,
  level: 20,
  hintlessCompletions: 40,
} as const;

export interface RpgVitals {
  /** Rest days left as a share of the allowance (progression.md): how much slack the streak has. */
  readonly energy: number;
  /** Share of completed lessons passed with no failed submit, as a percentage. */
  readonly focus: number;
}

/**
 * Derives the 6 RPG attributes from the event log's projection. Each axis carries the real value and
 * the target it is measured against, so a reader can always see the absolute progress behind the
 * shape:
 * - Intel: total XP
 * - Craft: lessons completed
 * - Psyche: clean passes (no failed submits)
 * - Physical: current streak
 * - Core: level
 * - Spiritual: lessons completed without a hint
 */
export function deriveRpgStats(snapshot: ProgressSnapshot): readonly RadarAxisInput[] {
  let completedCount = 0;
  let cleanPassCount = 0;
  let noHintCount = 0;

  for (const status of snapshot.lessons.values()) {
    if (status.status === "completed") {
      completedCount++;
      if (status.failedSubmits === 0) cleanPassCount++;
      if (status.hintsUsed === 0) noHintCount++;
    }
  }

  return [
    {
      key: "intel",
      label: "Intel",
      value: snapshot.xp,
      maxValue: RPG_AXIS_TARGETS.xp,
    },
    {
      key: "craft",
      label: "Craft",
      value: completedCount,
      maxValue: RPG_AXIS_TARGETS.lessons,
    },
    {
      key: "psyche",
      label: "Psyche",
      value: cleanPassCount,
      maxValue: RPG_AXIS_TARGETS.cleanPasses,
    },
    {
      key: "physical",
      label: "Physical",
      value: snapshot.streak.current,
      maxValue: RPG_AXIS_TARGETS.streakDays,
    },
    {
      key: "core",
      label: "Core",
      value: snapshot.level,
      maxValue: RPG_AXIS_TARGETS.level,
    },
    {
      key: "spiritual",
      label: "Spiritual",
      value: noHintCount,
      maxValue: RPG_AXIS_TARGETS.hintlessCompletions,
    },
  ];
}

/**
 * Derives the two vitals that the event log can actually answer: how much rest-day allowance is
 * left, and how often a completed lesson was passed on the first clean submit. Both read 0 for a
 * fresh profile rather than inventing a floor.
 */
export function deriveRpgVitals(snapshot: ProgressSnapshot): RpgVitals {
  const allowances = DEFAULT_FREEZE_RULES.freezes;
  const energy =
    allowances > 0
      ? Math.round(
          (Math.max(0, Math.min(allowances, snapshot.streak.freezesLeft)) / allowances) * 100,
        )
      : 0;

  let completedCount = 0;
  let cleanPassCount = 0;
  for (const status of snapshot.lessons.values()) {
    if (status.status !== "completed") continue;
    completedCount++;
    if (status.failedSubmits === 0) cleanPassCount++;
  }

  const focus = completedCount > 0 ? Math.round((cleanPassCount / completedCount) * 100) : 0;
  return { energy, focus };
}

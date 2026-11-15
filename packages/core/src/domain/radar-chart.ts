import type { ProgressSnapshot } from "./progress-projection";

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

    const fraction = axis.maxValue > 0 ? Math.min(1, Math.max(0, axis.value / axis.maxValue)) : 0;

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

export interface RpgVitals {
  readonly hp: number; // Health/energy percentage (0-100)
  readonly focus: number; // Focus percentage (0-100)
  readonly motivation: number; // Motivation percentage (0-100)
}

/**
 * Derives 6 dark anime RPG stats from the player's event-log progress projection:
 * - Intel: Total XP earned
 * - Craft: Lessons completed
 * - Psyche: Clean passes (no failed submits)
 * - Physical: Streak momentum
 * - Core: Level reached
 * - Spiritual: Hint mastery (lessons completed without hints)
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

  const streakDays = snapshot.streak.current;

  return [
    {
      key: "intel",
      label: "Intel",
      value: snapshot.xp,
      maxValue: Math.max(1000, snapshot.xp * 1.5),
    },
    {
      key: "craft",
      label: "Craft",
      value: completedCount,
      maxValue: Math.max(20, completedCount * 1.5),
    },
    {
      key: "psyche",
      label: "Psyche",
      value: cleanPassCount,
      maxValue: Math.max(20, cleanPassCount * 1.5),
    },
    {
      key: "physical",
      label: "Physical",
      value: streakDays,
      maxValue: Math.max(30, streakDays * 1.5),
    },
    {
      key: "core",
      label: "Core",
      value: snapshot.level,
      maxValue: Math.max(10, snapshot.level * 1.5),
    },
    {
      key: "spiritual",
      label: "Spiritual",
      value: noHintCount,
      maxValue: Math.max(20, noHintCount * 1.5),
    },
  ];
}

/**
 * Derives vitals/energy bars from streak and daily activity.
 */
export function deriveRpgVitals(snapshot: ProgressSnapshot): RpgVitals {
  const hasStreak = snapshot.streak.current > 0;
  const hp = hasStreak ? 100 : Math.max(30, 100 - (snapshot.streak.freezesLeft === 0 ? 35 : 0));
  const focus = Math.min(100, Math.max(20, snapshot.streak.current * 10 + (hasStreak ? 20 : 0)));
  const motivation = Math.min(100, Math.max(40, snapshot.level * 8 + (hasStreak ? 30 : 0)));

  return { hp, focus, motivation };
}

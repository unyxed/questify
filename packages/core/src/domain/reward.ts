import { levelAt, levelThreshold } from "./progression";

/**
 * Computes how far (0 to 1) a given total XP is through its current level.
 */
export function levelFractionAt(xp: number): number {
  if (xp <= 0) return 0;
  const level = levelAt(xp);
  const floor = levelThreshold(level);
  const ceiling = levelThreshold(level + 1);
  const span = ceiling - floor;
  return span > 0 ? Math.min(1, Math.max(0, (xp - floor) / span)) : 0;
}

export interface RewardSegment {
  readonly startXp: number;
  readonly targetXp: number;
  readonly startFraction: number;
  readonly targetFraction: number;
  readonly level: number;
  /** Whether completing this segment triggers a Level-Up fanfare! */
  readonly isLevelUp: boolean;
}

export interface RewardSequencePlan {
  readonly xpBefore: number;
  readonly xpAfter: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly levelUp: boolean;
  readonly levelsGained: number;
  readonly segments: readonly RewardSegment[];
}

export function computeRewardPlan(params: {
  readonly xpBefore: number;
  readonly awardXp: number;
}): RewardSequencePlan {
  const xpBefore = Math.max(0, params.xpBefore);
  const awardXp = Math.max(0, params.awardXp);
  const xpAfter = xpBefore + awardXp;

  const levelBefore = levelAt(xpBefore);
  const levelAfter = levelAt(xpAfter);
  const levelUp = levelAfter > levelBefore;
  const levelsGained = Math.max(0, levelAfter - levelBefore);

  const segments: RewardSegment[] = [];

  if (!levelUp || awardXp === 0) {
    segments.push({
      startXp: xpBefore,
      targetXp: xpAfter,
      startFraction: levelFractionAt(xpBefore),
      targetFraction: levelFractionAt(xpAfter),
      level: levelBefore,
      isLevelUp: false,
    });
  } else {
    // Multi-segment plan: fills to ceiling of each intermediate level
    let currentXp = xpBefore;
    for (let lvl = levelBefore; lvl < levelAfter; lvl++) {
      const capXp = levelThreshold(lvl + 1);
      segments.push({
        startXp: currentXp,
        targetXp: capXp,
        startFraction: levelFractionAt(currentXp),
        targetFraction: 1.0,
        level: lvl,
        isLevelUp: true,
      });
      currentXp = capXp;
    }

    // Final segment in target level
    segments.push({
      startXp: currentXp,
      targetXp: xpAfter,
      startFraction: 0.0,
      targetFraction: levelFractionAt(xpAfter),
      level: levelAfter,
      isLevelUp: false,
    });
  }

  return {
    xpBefore,
    xpAfter,
    levelBefore,
    levelAfter,
    levelUp,
    levelsGained,
    segments,
  };
}

export interface ConfettiParticle {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly rotation: number;
  readonly size: number;
  readonly opacity: number;
  readonly color: string;
}

const CONFETTI_COLORS = [
  "#fbbf24", // gold
  "#ffffff", // crisp white
  "#f472b6", // pink
  "#38bdf8", // cyan
  "#818cf8", // periwinkle
  "#a78bfa", // purple
];

/**
 * Pure, deterministic celebration particle generator (confetti burst / starburst).
 * Lifetime: 1500ms. Respects reduceMotion and adaptive degradation density factor.
 */
export function getConfettiParticles(
  elapsedMs: number,
  count = 24,
  seed = 42,
  reduceMotion = false,
  density = 1.0,
): readonly ConfettiParticle[] {
  if (reduceMotion || density <= 0 || elapsedMs < 0 || elapsedMs >= 1500) {
    return [];
  }

  const effectiveCount = Math.max(1, Math.round(count * Math.min(1, Math.max(0, density))));
  const dt = elapsedMs / 1000; // seconds

  // Opacity: fade in quickly 0-100ms, stay, fade out 1000-1500ms
  let opacity = 1;
  if (elapsedMs < 100) {
    opacity = elapsedMs / 100;
  } else if (elapsedMs > 1000) {
    opacity = Math.max(0, 1 - (elapsedMs - 1000) / 500);
  }

  const particles: ConfettiParticle[] = [];

  for (let i = 0; i < effectiveCount; i++) {
    // Simple deterministic pseudo-random generator from seed & index
    const s = Math.sin(seed * 9301 + i * 49297) * 233280;
    const rnd1 = s - Math.floor(s);
    const s2 = Math.cos(seed * 7321 + i * 31415) * 233280;
    const rnd2 = s2 - Math.floor(s2);

    // Initial radial explosion
    const angle = (i / effectiveCount) * Math.PI * 2 + (rnd1 - 0.5) * 0.4;
    const speed = 120 + rnd2 * 140; // px/sec
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    // Gravity: pulls downward over time
    const gravity = 180; // px/sec^2
    const x = vx * dt;
    const y = vy * dt + 0.5 * gravity * dt * dt;

    const rotation = (i * 45 + elapsedMs * (rnd1 > 0.5 ? 0.3 : -0.3)) % 360;
    const size = 3 + Math.floor(rnd2 * 4); // 3 to 6 px
    const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length] ?? "#fbbf24";

    particles.push({
      id: i,
      x,
      y,
      vx,
      vy,
      rotation,
      size,
      opacity,
      color,
    });
  }

  return particles;
}

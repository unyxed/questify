/**
 * Motion tokens: durations, easings, and spring configurations (docs/spec/motion.md).
 * Shared by DOM transitions, Canvas animations, and reward sequences.
 */

export const MOTION_DURATIONS = {
  instant: 0,
  fast: 150,
  base: 300,
  slow: 500,
  slower: 800,
} as const;

export type DurationToken = keyof typeof MOTION_DURATIONS;

export type EasingFn = (t: number) => number;

export interface SpringConfig {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

export const SPRING_CONFIGS = {
  springSoft: { stiffness: 100, damping: 20, mass: 1 },
  springSnappy: { stiffness: 300, damping: 25, mass: 1 },
  springBouncy: { stiffness: 200, damping: 15, mass: 1 },
} as const;

export type SpringToken = keyof typeof SPRING_CONFIGS;

/**
 * Solves a damped harmonic oscillator analytically for any elapsed time in seconds.
 * Starts at 0 with 0 initial velocity and settles at 1.0.
 */
export function evaluateSpring(config: SpringConfig, tSec: number): number {
  if (tSec <= 0) return 0;
  const { stiffness: k, damping: c, mass: m } = config;
  const omega0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));

  if (Math.abs(zeta - 1) < 1e-4) {
    // Critically damped
    return 1 - (1 + omega0 * tSec) * Math.exp(-omega0 * tSec);
  } else if (zeta < 1) {
    // Underdamped (oscillates and settles)
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const envelope = Math.exp(-zeta * omega0 * tSec);
    return (
      1 -
      envelope * (Math.cos(omegaD * tSec) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * tSec))
    );
  } else {
    // Overdamped
    const s = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega0 * (zeta - s);
    const r2 = -omega0 * (zeta + s);
    return 1 - (r2 * Math.exp(r1 * tSec) - r1 * Math.exp(r2 * tSec)) / (r2 - r1);
  }
}

/**
 * Estimates the time in milliseconds for a spring to settle within a given tolerance (default 0.1%).
 */
export function estimateSpringDuration(config: SpringConfig, tolerance = 0.001): number {
  const { stiffness: k, damping: c, mass: m } = config;
  const omega0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  const rate = zeta <= 1 ? zeta * omega0 : omega0 * (zeta - Math.sqrt(zeta * zeta - 1));
  const tSec = (-Math.log(tolerance) + 2) / Math.max(rate, 0.001);
  return Math.round(tSec * 1000);
}

/**
 * Wraps a spring config as a normalized easing curve from progress 0 to 1.
 */
export function createSpringEasing(config: SpringConfig): EasingFn {
  const durationMs = estimateSpringDuration(config);
  return (progress: number): number => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    const tSec = (progress * durationMs) / 1000;
    return evaluateSpring(config, tSec);
  };
}

export const MOTION_EASINGS = {
  linear: (t: number): number => t,
  easeIn: (t: number): number => t * t * t,
  easeOut: (t: number): number => 1 - Math.pow(1 - t, 3),
  easeInOut: (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  springSoft: createSpringEasing(SPRING_CONFIGS.springSoft),
  springSnappy: createSpringEasing(SPRING_CONFIGS.springSnappy),
  springBouncy: createSpringEasing(SPRING_CONFIGS.springBouncy),
} as const;

export type EasingToken = keyof typeof MOTION_EASINGS;

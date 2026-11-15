import { describe, expect, it } from "vitest";
import {
  estimateSpringDuration,
  evaluateSpring,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  SPRING_CONFIGS,
} from "./tokens";

describe("motion tokens", () => {
  it("defines standard duration hierarchy matching spec", () => {
    expect(MOTION_DURATIONS.instant).toBe(0);
    expect(MOTION_DURATIONS.fast).toBe(150);
    expect(MOTION_DURATIONS.base).toBe(300);
    expect(MOTION_DURATIONS.slow).toBe(500);
    expect(MOTION_DURATIONS.slower).toBe(800);
    expect(MOTION_DURATIONS.fast).toBeLessThan(MOTION_DURATIONS.base);
    expect(MOTION_DURATIONS.base).toBeLessThan(MOTION_DURATIONS.slow);
  });

  it("evaluates linear easing identically from 0 to 1", () => {
    expect(MOTION_EASINGS.linear(0)).toBe(0);
    expect(MOTION_EASINGS.linear(0.5)).toBe(0.5);
    expect(MOTION_EASINGS.linear(1)).toBe(1);
  });

  it("evaluates cubic ease curves correctly at boundaries and midpoints", () => {
    expect(MOTION_EASINGS.easeIn(0)).toBe(0);
    expect(MOTION_EASINGS.easeIn(1)).toBe(1);
    expect(MOTION_EASINGS.easeIn(0.5)).toBeLessThan(0.5);

    expect(MOTION_EASINGS.easeOut(0)).toBe(0);
    expect(MOTION_EASINGS.easeOut(1)).toBe(1);
    expect(MOTION_EASINGS.easeOut(0.5)).toBeGreaterThan(0.5);

    expect(MOTION_EASINGS.easeInOut(0)).toBe(0);
    expect(MOTION_EASINGS.easeInOut(0.5)).toBe(0.5);
    expect(MOTION_EASINGS.easeInOut(1)).toBe(1);
  });

  it("solves damped harmonic oscillator springs analytically", () => {
    const { springSoft, springSnappy, springBouncy } = SPRING_CONFIGS;

    // Zero time means zero position
    expect(evaluateSpring(springSoft, 0)).toBe(0);
    expect(evaluateSpring(springSnappy, 0)).toBe(0);
    expect(evaluateSpring(springBouncy, 0)).toBe(0);

    // Negative time clamped to 0
    expect(evaluateSpring(springSoft, -1)).toBe(0);

    // Settle duration estimates are positive and reasonable for UI (< 2s)
    const softDuration = estimateSpringDuration(springSoft);
    const snappyDuration = estimateSpringDuration(springSnappy);
    const bouncyDuration = estimateSpringDuration(springBouncy);

    expect(softDuration).toBeGreaterThan(200);
    expect(softDuration).toBeLessThan(1500);
    expect(snappyDuration).toBeGreaterThan(200);
    expect(snappyDuration).toBeLessThan(1500);
    expect(bouncyDuration).toBeGreaterThan(200);
    expect(bouncyDuration).toBeLessThan(1500);

    // Position after settling time is practically 1.0 (within tolerance)
    expect(evaluateSpring(springSoft, softDuration / 1000)).toBeCloseTo(1, 2);
    expect(evaluateSpring(springSnappy, snappyDuration / 1000)).toBeCloseTo(1, 2);
    expect(evaluateSpring(springBouncy, bouncyDuration / 1000)).toBeCloseTo(1, 2);
  });

  it("spring easing functions clamp cleanly at 0 and 1 boundaries", () => {
    expect(MOTION_EASINGS.springSoft(0)).toBe(0);
    expect(MOTION_EASINGS.springSoft(1)).toBe(1);
    expect(MOTION_EASINGS.springSnappy(0)).toBe(0);
    expect(MOTION_EASINGS.springSnappy(1)).toBe(1);
    expect(MOTION_EASINGS.springBouncy(0)).toBe(0);
    expect(MOTION_EASINGS.springBouncy(1)).toBe(1);
  });
});

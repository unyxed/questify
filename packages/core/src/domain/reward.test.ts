import { describe, expect, it } from "vitest";
import { computeRewardPlan, getConfettiParticles, levelFractionAt } from "./reward";

describe("Reward Domain", () => {
  describe("levelFractionAt", () => {
    it("returns 0 for 0 XP", () => {
      expect(levelFractionAt(0)).toBe(0);
    });

    it("computes accurate fraction for level 1 (0 to 100 XP)", () => {
      // Level 1: 0 to 100 XP (floor 0, ceiling 100)
      expect(levelFractionAt(50)).toBeCloseTo(0.5, 5);
      expect(levelFractionAt(100)).toBeCloseTo(0.0, 5); // At 100, level is 2, floor is 100, ceiling 300
    });

    it("computes accurate fraction for level 2 (100 to 300 XP)", () => {
      // Level 2: 100 to 300 XP (span 200)
      expect(levelFractionAt(150)).toBeCloseTo(0.25, 5);
      expect(levelFractionAt(200)).toBeCloseTo(0.5, 5);
    });
  });

  describe("computeRewardPlan", () => {
    it("computes single segment plan when no level up occurs", () => {
      const plan = computeRewardPlan({ xpBefore: 20, awardXp: 30 });
      expect(plan.xpBefore).toBe(20);
      expect(plan.xpAfter).toBe(50);
      expect(plan.levelBefore).toBe(1);
      expect(plan.levelAfter).toBe(1);
      expect(plan.levelUp).toBe(false);
      expect(plan.levelsGained).toBe(0);
      expect(plan.segments.length).toBe(1);

      const seg = plan.segments[0];
      expect(seg).toBeDefined();
      if (!seg) return;
      expect(seg.startXp).toBe(20);
      expect(seg.targetXp).toBe(50);
      expect(seg.startFraction).toBeCloseTo(0.2, 5);
      expect(seg.targetFraction).toBeCloseTo(0.5, 5);
      expect(seg.level).toBe(1);
      expect(seg.isLevelUp).toBe(false);
    });

    it("computes multi-segment plan when leveling up once", () => {
      // Start at 80 XP (Level 1, floor 0, ceiling 100). Earn 40 XP -> 120 XP (Level 2, floor 100, ceiling 300)
      const plan = computeRewardPlan({ xpBefore: 80, awardXp: 40 });
      expect(plan.xpBefore).toBe(80);
      expect(plan.xpAfter).toBe(120);
      expect(plan.levelBefore).toBe(1);
      expect(plan.levelAfter).toBe(2);
      expect(plan.levelUp).toBe(true);
      expect(plan.levelsGained).toBe(1);
      expect(plan.segments.length).toBe(2);

      // Segment 1: fills to level 1 cap (100 XP)
      const seg1 = plan.segments[0];
      expect(seg1).toBeDefined();
      if (!seg1) return;
      expect(seg1.startXp).toBe(80);
      expect(seg1.targetXp).toBe(100);
      expect(seg1.startFraction).toBeCloseTo(0.8, 5);
      expect(seg1.targetFraction).toBe(1.0);
      expect(seg1.level).toBe(1);
      expect(seg1.isLevelUp).toBe(true);

      // Segment 2: starts at 0% of Level 2 and fills to 120 XP (span 200 -> 20/200 = 0.1)
      const seg2 = plan.segments[1];
      expect(seg2).toBeDefined();
      if (!seg2) return;
      expect(seg2.startXp).toBe(100);
      expect(seg2.targetXp).toBe(120);
      expect(seg2.startFraction).toBe(0.0);
      expect(seg2.targetFraction).toBeCloseTo(0.1, 5);
      expect(seg2.level).toBe(2);
      expect(seg2.isLevelUp).toBe(false);
    });

    it("handles zero award gracefully", () => {
      const plan = computeRewardPlan({ xpBefore: 50, awardXp: 0 });
      expect(plan.levelUp).toBe(false);
      expect(plan.segments.length).toBe(1);
      const seg = plan.segments[0];
      expect(seg?.startXp).toBe(50);
      expect(seg?.targetXp).toBe(50);
    });
  });

  describe("getConfettiParticles", () => {
    it("returns empty array under reduceMotion", () => {
      const particles = getConfettiParticles(200, 20, 123, true, 1.0);
      expect(particles).toEqual([]);
    });

    it("returns empty array when density is 0", () => {
      const particles = getConfettiParticles(200, 20, 123, false, 0);
      expect(particles).toEqual([]);
    });

    it("returns empty array past lifetime (> 1500ms)", () => {
      const particles = getConfettiParticles(1600, 20, 123, false, 1.0);
      expect(particles).toEqual([]);
    });

    it("returns particles with valid properties within lifetime", () => {
      const particles = getConfettiParticles(300, 20, 123, false, 1.0);
      expect(particles.length).toBe(20);
      for (const p of particles) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
        expect(p.opacity).toBeGreaterThanOrEqual(0);
        expect(p.opacity).toBeLessThanOrEqual(1);
        expect(typeof p.color).toBe("string");
      }
    });

    it("scales particle count by density", () => {
      const full = getConfettiParticles(300, 20, 123, false, 1.0);
      const half = getConfettiParticles(300, 20, 123, false, 0.5);
      expect(full.length).toBe(20);
      expect(half.length).toBe(10);
    });
  });
});

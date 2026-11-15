import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  canRequestTier,
  isTierValid,
  nextUnlockableTier,
  previewHintCost,
  TIER_COSTS,
  TIER_NAMES,
  type HintTier,
} from "./hints";
import { DAILY_HINT_PENALTY_CAP, levelAt, levelThreshold } from "./progression";

describe("hint tiers and costs", () => {
  it("defines standard tiers and default XP costs", () => {
    expect(TIER_COSTS[1]).toBe(5);
    expect(TIER_COSTS[2]).toBe(15);
    expect(TIER_COSTS[3]).toBe(40);

    expect(TIER_NAMES[1]).toBe("Nudge");
    expect(TIER_NAMES[2]).toBe("Pointer");
    expect(TIER_NAMES[3]).toBe("Near-solution");
  });

  it("validates tiers 1, 2, and 3", () => {
    expect(isTierValid(1)).toBe(true);
    expect(isTierValid(2)).toBe(true);
    expect(isTierValid(3)).toBe(true);

    expect(isTierValid(0)).toBe(false);
    expect(isTierValid(4)).toBe(false);
    expect(isTierValid(-1)).toBe(false);
    expect(isTierValid(1.5)).toBe(false);
    expect(isTierValid(NaN)).toBe(false);
  });
});

describe("nextUnlockableTier", () => {
  it("determines the next sequential tier", () => {
    expect(nextUnlockableTier([])).toBe(1);
    expect(nextUnlockableTier([1])).toBe(2);
    expect(nextUnlockableTier([1, 2])).toBe(3);
    expect(nextUnlockableTier([1, 2, 3])).toBe(null);
  });

  it("handles unordered or duplicate tier lists", () => {
    expect(nextUnlockableTier([1, 1])).toBe(2);
    expect(nextUnlockableTier([2, 1])).toBe(3);
  });
});

describe("canRequestTier", () => {
  it("disallows hints on project lessons", () => {
    const result = canRequestTier({
      tier: 1,
      unlockedTiers: [],
      lessonKind: "project",
    });
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toMatch(/project/i);
    }
  });

  it("rejects invalid tier numbers", () => {
    const result = canRequestTier({
      tier: 4,
      unlockedTiers: [],
      lessonKind: "code",
    });
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toMatch(/invalid/i);
    }
  });

  it("rejects tiers that are already unlocked", () => {
    const result = canRequestTier({
      tier: 1,
      unlockedTiers: [1],
      lessonKind: "code",
    });
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toMatch(/already unlocked/i);
    }
  });

  it("enforces sequential tier order", () => {
    // Cannot jump straight to tier 2 without tier 1
    const t2 = canRequestTier({
      tier: 2,
      unlockedTiers: [],
      lessonKind: "code",
    });
    expect(t2.allowed).toBe(false);
    if (!t2.allowed) {
      expect(t2.reason).toMatch(/tier 1 must be unlocked first/i);
    }

    // Cannot jump straight to tier 3 without tier 2
    const t3 = canRequestTier({
      tier: 3,
      unlockedTiers: [1],
      lessonKind: "code",
    });
    expect(t3.allowed).toBe(false);
    if (!t3.allowed) {
      expect(t3.reason).toMatch(/tier 2 must be unlocked first/i);
    }
  });

  it("allows valid sequential unlocks", () => {
    expect(canRequestTier({ tier: 1, unlockedTiers: [], lessonKind: "code" })).toEqual({
      allowed: true,
    });
    expect(canRequestTier({ tier: 2, unlockedTiers: [1], lessonKind: "code" })).toEqual({
      allowed: true,
    });
    expect(canRequestTier({ tier: 3, unlockedTiers: [1, 2], lessonKind: "code" })).toEqual({
      allowed: true,
    });
  });
});

describe("previewHintCost", () => {
  it("calculates nominal and actual penalty with plenty of XP", () => {
    // Level 2 floor is 100; at 250 XP there is 150 XP of room
    const preview = previewHintCost({
      tier: 2,
      currentXp: 250,
      spentToday: 0,
    });
    expect(preview.nominalCost).toBe(15);
    expect(preview.actualPenalty).toBe(15);
    expect(preview.atLevelFloor).toBe(false);
    expect(preview.atDailyCap).toBe(false);
    expect(preview.remainingDailyCap).toBe(85);
  });

  it("respects level floor when XP room is limited", () => {
    // Level 2 floor is 100; at 105 XP there is only 5 XP room
    const preview = previewHintCost({
      tier: 2,
      currentXp: 105,
      spentToday: 0,
    });
    expect(preview.nominalCost).toBe(15);
    expect(preview.actualPenalty).toBe(5);
    expect(preview.atLevelFloor).toBe(true);
    expect(preview.atDailyCap).toBe(false);
  });

  it("charges 0 when exactly at level floor", () => {
    // Level 2 floor is 100; at 100 XP room is 0
    const preview = previewHintCost({
      tier: 1,
      currentXp: 100,
      spentToday: 0,
    });
    expect(preview.nominalCost).toBe(5);
    expect(preview.actualPenalty).toBe(0);
    expect(preview.atLevelFloor).toBe(true);
  });

  it("respects daily penalty cap", () => {
    const preview = previewHintCost({
      tier: 3,
      currentXp: 5000,
      spentToday: DAILY_HINT_PENALTY_CAP - 10,
    });
    expect(preview.nominalCost).toBe(40);
    expect(preview.actualPenalty).toBe(10);
    expect(preview.atDailyCap).toBe(true);
    expect(preview.remainingDailyCap).toBe(0);
  });
});

describe("hint property checks", () => {
  it("never deducts more than nominal cost, never drops below level floor, never exceeds daily cap", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<HintTier>(1, 2, 3),
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 0, max: 200 }),
        (tier, currentXp, spentToday) => {
          const preview = previewHintCost({ tier, currentXp, spentToday });

          expect(preview.actualPenalty).toBeGreaterThanOrEqual(0);
          expect(preview.actualPenalty).toBeLessThanOrEqual(preview.nominalCost);

          const afterXp = currentXp - preview.actualPenalty;
          const floor = levelThreshold(levelAt(currentXp));
          expect(afterXp).toBeGreaterThanOrEqual(floor);

          if (spentToday <= DAILY_HINT_PENALTY_CAP) {
            expect(spentToday + preview.actualPenalty).toBeLessThanOrEqual(DAILY_HINT_PENALTY_CAP);
          }
        },
      ),
    );
  });
});

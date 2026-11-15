import { domain } from "@questify/core";
import { describe, expect, it } from "vitest";
import { RewardSequence } from "./reward-sequence";
import { createScheduler, type FrameSource } from "./scheduler";

function createFakeFrames() {
  let next = 1;
  const pending = new Map<number, (now: number) => void>();
  const source: FrameSource = {
    request(cb) {
      const id = next++;
      pending.set(id, cb);
      return id;
    },
    cancel(id) {
      pending.delete(id);
    },
  };
  return {
    source,
    get pending() {
      return pending.size;
    },
    step(now: number) {
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach((cb) => {
        cb(now);
      });
    },
  };
}

describe("RewardSequence", () => {
  it("immediately finishes in 0 frames under reduceMotion", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    const plan = domain.computeRewardPlan({ xpBefore: 100, awardXp: 50 });

    let completed = false;
    let levelUpLevel: number | null = null;

    const seq = new RewardSequence({
      plan,
      scheduler,
      reduceMotion: true,
      onLevelUp: (lvl) => {
        levelUpLevel = lvl;
      },
      onComplete: () => {
        completed = true;
      },
    });

    seq.start();

    // No scheduler frames should have been scheduled
    expect(fake.pending).toBe(0);
    expect(seq.state.isDone).toBe(true);
    expect(seq.state.isSkipped).toBe(true);
    expect(seq.state.currentXp).toBe(150);
    expect(seq.state.fraction).toBe(domain.levelFractionAt(150));
    expect(completed).toBe(true);
    expect(levelUpLevel).toBeNull();
  });

  it("plays smooth XP count-up and ring fill for within-level reward", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    // Level 1 threshold 0, level 2 threshold 100.
    // xpBefore: 20 -> fraction 0.2
    // awardXp: 30 -> xpAfter: 50 -> fraction 0.5
    const plan = domain.computeRewardPlan({ xpBefore: 20, awardXp: 30 });
    expect(plan.levelUp).toBe(false);

    let completed = false;
    const seq = new RewardSequence({
      plan,
      scheduler,
      reduceMotion: false,
      onComplete: () => {
        completed = true;
      },
    });

    seq.start();
    expect(fake.pending).toBe(1);

    // Initial state
    expect(seq.state.currentXp).toBe(20);
    expect(seq.state.fraction).toBeCloseTo(0.2, 2);
    expect(seq.state.isDone).toBe(false);

    // Step 250ms (halfway through 500ms segment) in 50ms increments
    for (let t = 0; t < 5; t++) {
      seq.step(50);
    }
    expect(seq.state.currentXp).toBeGreaterThan(20);
    expect(seq.state.currentXp).toBeLessThanOrEqual(50);
    expect(seq.state.fraction).toBeGreaterThan(0.2);

    // Step remaining 300ms
    for (let t = 0; t < 6; t++) {
      seq.step(50);
    }
    expect(seq.state.isDone).toBe(true);
    expect(seq.state.currentXp).toBe(50);
    expect(seq.state.fraction).toBeCloseTo(0.5, 2);
    expect(completed).toBe(true);
  });

  it("plays level-up fanfare, spawns confetti, and triggers onLevelUp", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    // Level 1: 0..100. xpBefore: 80, awardXp: 40 -> xpAfter: 120 (Level 2: 100..220)
    const plan = domain.computeRewardPlan({ xpBefore: 80, awardXp: 40 });
    expect(plan.levelUp).toBe(true);
    expect(plan.levelBefore).toBe(1);
    expect(plan.levelAfter).toBe(2);

    const levelUps: number[] = [];
    let completed = false;

    const seq = new RewardSequence({
      plan,
      scheduler,
      reduceMotion: false,
      density: 1.0,
      onLevelUp: (lvl) => {
        levelUps.push(lvl);
      },
      onComplete: () => {
        completed = true;
      },
    });

    seq.start();

    // Step through first segment (500ms: fills to 100 XP / Level 2 threshold)
    for (let t = 0; t < 10; t++) {
      seq.step(50);
    }

    // Level-up fanfare is now active!
    expect(levelUps).toEqual([2]);
    expect(seq.state.fanfareActive).toBe(true);
    expect(seq.state.level).toBe(2);
    expect(seq.state.particles.length).toBeGreaterThan(0);

    // Step through fanfare duration (600ms)
    for (let t = 0; t < 12; t++) {
      seq.step(50);
    }

    // Fanfare has settled and second segment begins
    expect(seq.state.fanfareActive).toBe(false);

    // Step through second segment (500ms) to completion
    for (let t = 0; t < 10; t++) {
      seq.step(50);
    }

    expect(seq.state.isDone).toBe(true);
    expect(seq.state.currentXp).toBe(120);
    expect(seq.state.level).toBe(2);
    expect(completed).toBe(true);
  });

  it("allows skipping at any moment to immediately arrive at the target", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    const plan = domain.computeRewardPlan({ xpBefore: 50, awardXp: 150 });

    let completed = false;
    let levelUps = 0;

    const seq = new RewardSequence({
      plan,
      scheduler,
      reduceMotion: false,
      onLevelUp: () => {
        levelUps++;
      },
      onComplete: () => {
        completed = true;
      },
    });

    seq.start();
    // Step just 100ms
    seq.step(50);
    seq.step(50);
    expect(seq.state.isDone).toBe(false);

    // User skips!
    seq.skip();

    expect(seq.state.isDone).toBe(true);
    expect(seq.state.isSkipped).toBe(true);
    expect(seq.state.currentXp).toBe(200);
    expect(seq.state.fraction).toBe(domain.levelFractionAt(200));
    expect(seq.state.level).toBe(plan.levelAfter);
    expect(levelUps).toBe(1);
    expect(completed).toBe(true);
  });

  it("scales particle density with adaptive degradation", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    const plan = domain.computeRewardPlan({ xpBefore: 90, awardXp: 20 });

    const seq = new RewardSequence({
      plan,
      scheduler,
      reduceMotion: false,
      density: 0.5, // degraded tier 2/3
    });

    seq.start();
    // Step 500ms to trigger level up
    for (let t = 0; t < 10; t++) {
      seq.step(50);
    }
    // Fanfare active: step 50ms into fanfare
    seq.step(50);

    // Count should be halved from standard 24 to 12
    expect(seq.state.particles.length).toBe(12);
  });
});

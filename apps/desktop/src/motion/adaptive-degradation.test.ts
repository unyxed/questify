import { describe, expect, it } from "vitest";
import { AdaptiveDegradation, type DegradationStorage, WINDOW_SIZE } from "./adaptive-degradation";
import { createScheduler, type FrameSource } from "./scheduler";

function createMemoryStorage(): DegradationStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, val) => {
      store.set(key, val);
    },
  };
}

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

describe("AdaptiveDegradation", () => {
  it("starts at Tier 0 with liquid glass allowed, full particles (1.0), and 60fps target", () => {
    const monitor = new AdaptiveDegradation(createMemoryStorage());
    expect(monitor.state.tier).toBe(0);
    expect(monitor.state.glassAllowed).toBe(true);
    expect(monitor.state.particleDensity).toBe(1.0);
    expect(monitor.state.fpsCap).toBe(60);
    expect(monitor.effectiveParticleDensity).toBe(1.0);
  });

  it("does not degrade when p95 frame time stays within 20ms over 30 frames", () => {
    const monitor = new AdaptiveDegradation(createMemoryStorage());
    for (let i = 0; i < WINDOW_SIZE; i++) {
      // 16.6ms (60 fps standard)
      monitor.recordFrame(16.6);
    }
    expect(monitor.state.tier).toBe(0);
    expect(monitor.state.glassAllowed).toBe(true);
  });

  it("degrades step-by-step from tier 0 to tier 4 under slow frame benchmark", () => {
    const monitor = new AdaptiveDegradation(createMemoryStorage());

    // Step 1: 30 frames of 25ms (> 20ms) -> drops to Tier 1: liquid glass off
    for (let i = 0; i < WINDOW_SIZE; i++) {
      monitor.recordFrame(25);
    }
    expect(monitor.state.tier).toBe(1);
    expect(monitor.state.glassAllowed).toBe(false);
    expect(monitor.state.particleDensity).toBe(1.0);
    expect(monitor.state.fpsCap).toBe(60);

    // Step 2: another 30 frames of 25ms -> drops to Tier 2: reduce particle count (0.5)
    for (let i = 0; i < WINDOW_SIZE; i++) {
      monitor.recordFrame(25);
    }
    expect(monitor.state.tier).toBe(2);
    expect(monitor.state.glassAllowed).toBe(false);
    expect(monitor.state.particleDensity).toBe(0.5);
    expect(monitor.state.fpsCap).toBe(60);

    // Step 3: another 30 frames of 25ms -> drops to Tier 3: cap at 30 fps
    for (let i = 0; i < WINDOW_SIZE; i++) {
      monitor.recordFrame(25);
    }
    expect(monitor.state.tier).toBe(3);
    expect(monitor.state.glassAllowed).toBe(false);
    expect(monitor.state.particleDensity).toBe(0.5);
    expect(monitor.state.fpsCap).toBe(30);

    // Step 4: another 30 frames of 25ms -> drops to Tier 4: disable particles (0.0)
    for (let i = 0; i < WINDOW_SIZE; i++) {
      monitor.recordFrame(25);
    }
    expect(monitor.state.tier).toBe(4);
    expect(monitor.state.glassAllowed).toBe(false);
    expect(monitor.state.particleDensity).toBe(0.0);
    expect(monitor.state.fpsCap).toBe(30);
    expect(monitor.effectiveParticleDensity).toBe(0.0);

    // Further slow frames stay clamped at MAX_TIER (4)
    for (let i = 0; i < WINDOW_SIZE; i++) {
      monitor.recordFrame(35);
    }
    expect(monitor.state.tier).toBe(4);
  });

  it("persists tier to storage and restores on a new instance", () => {
    const storage = createMemoryStorage();
    const monitor1 = new AdaptiveDegradation(storage);
    monitor1.setTier(2);
    expect(storage.getItem("questify_motion_tier")).toBe("2");

    const monitor2 = new AdaptiveDegradation(storage);
    expect(monitor2.state.tier).toBe(2);
    expect(monitor2.state.glassAllowed).toBe(false);
    expect(monitor2.state.particleDensity).toBe(0.5);
  });

  it("suspends non-essential effects (effective density 0) while video is playing", () => {
    const monitor = new AdaptiveDegradation(createMemoryStorage());
    expect(monitor.effectiveParticleDensity).toBe(1.0);

    monitor.setVideoPlaying(true);
    expect(monitor.state.videoPlaying).toBe(true);
    expect(monitor.effectiveParticleDensity).toBe(0);

    monitor.setVideoPlaying(false);
    expect(monitor.state.videoPlaying).toBe(false);
    expect(monitor.effectiveParticleDensity).toBe(1.0);
  });

  it("throttles frames when fpsCap is 30 (minimum ~32ms interval)", () => {
    const monitor = new AdaptiveDegradation(createMemoryStorage());
    monitor.setTier(3); // fpsCap = 30
    expect(monitor.state.fpsCap).toBe(30);

    // Frame at t=100: allowed
    expect(monitor.shouldThrottleFrame(100)).toBe(false);
    // Frame at t=116 (only 16ms later): throttled!
    expect(monitor.shouldThrottleFrame(116)).toBe(true);
    // Frame at t=135 (35ms later): allowed!
    expect(monitor.shouldThrottleFrame(135)).toBe(false);
  });

  it("benchmark: scheduler throttled benchmark triggers degradation and throttles ticks", () => {
    const fake = createFakeFrames();
    const storage = createMemoryStorage();
    const degradation = new AdaptiveDegradation(storage);
    const scheduler = createScheduler(fake.source, degradation);

    let tickCount = 0;
    scheduler.subscribe(() => {
      tickCount++;
      return true;
    });

    // First tick establishes baseline time (dt = 0)
    let currentTime = 1000;
    fake.step(currentTime);

    // Run 30 slow frames (dt = 25ms each)
    for (let i = 0; i < WINDOW_SIZE; i++) {
      currentTime += 25;
      fake.step(currentTime);
    }

    // Degradation should have stepped from Tier 0 to Tier 1
    expect(degradation.state.tier).toBe(1);
    expect(degradation.state.glassAllowed).toBe(false);

    // Run another 30 slow frames -> Tier 2
    for (let i = 0; i < WINDOW_SIZE; i++) {
      currentTime += 25;
      fake.step(currentTime);
    }
    expect(degradation.state.tier).toBe(2);
    expect(degradation.state.particleDensity).toBe(0.5);

    // Run another 30 slow frames -> Tier 3 (30fps cap active)
    for (let i = 0; i < WINDOW_SIZE; i++) {
      currentTime += 25;
      fake.step(currentTime);
    }
    expect(degradation.state.tier).toBe(3);
    expect(degradation.state.fpsCap).toBe(30);

    // Now test that rapid frames (< 32ms) get throttled by the scheduler
    const countBefore = tickCount;
    currentTime += 10;
    fake.step(currentTime); // should be throttled
    expect(tickCount).toBe(countBefore);

    currentTime += 35;
    fake.step(currentTime); // should pass
    expect(tickCount).toBe(countBefore + 1);
  });
});

import { describe, expect, it } from "vitest";
import { createScheduler, type FrameSource } from "./scheduler";
import { MOTION_EASINGS } from "./tokens";
import { createTween } from "./tween";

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

describe("createTween", () => {
  it("interpolates smoothly across steps and ends exactly at target", () => {
    const updates: number[] = [];
    let completed = false;

    const tween = createTween({
      from: 0,
      to: 100,
      durationMs: 300,
      easing: MOTION_EASINGS.linear,
      onUpdate: (val) => {
        updates.push(val);
      },
      onComplete: () => {
        completed = true;
      },
    });

    expect(updates).toEqual([0]);
    expect(tween.isDone).toBe(false);

    expect(tween.step(100)).toBe(true);
    expect(tween.progress).toBeCloseTo(0.333, 2);
    expect(tween.current).toBeCloseTo(33.33, 1);

    expect(tween.step(100)).toBe(true);
    expect(tween.progress).toBeCloseTo(0.666, 2);
    expect(tween.current).toBeCloseTo(66.66, 1);

    expect(tween.step(100)).toBe(false);
    expect(tween.progress).toBe(1);
    expect(tween.current).toBe(100);
    expect(tween.isDone).toBe(true);
    expect(completed).toBe(true);
    expect(updates[updates.length - 1]).toBe(100);
  });

  it("subscribes to scheduler and leaves no loop when finished", () => {
    const frames = createFakeFrames();
    const scheduler = createScheduler(frames.source);
    let completed = false;

    expect(scheduler.active).toBe(0);
    expect(frames.pending).toBe(0);

    const tween = createTween(
      {
        from: 10,
        to: 50,
        durationMs: 200,
        easing: MOTION_EASINGS.linear,
        onUpdate: () => undefined,
        onComplete: () => {
          completed = true;
        },
      },
      scheduler,
    );

    expect(scheduler.active).toBe(1);
    expect(frames.pending).toBe(1);

    // Step scheduler frames
    frames.step(0);
    frames.step(50);
    expect(tween.isDone).toBe(false);
    expect(scheduler.active).toBe(1);

    let now = 50;
    while (scheduler.active > 0 && now < 300) {
      now += 16;
      frames.step(now);
    }
    expect(tween.isDone).toBe(true);
    expect(completed).toBe(true);
    expect(tween.current).toBe(50);

    // Idle means no loop!
    expect(scheduler.active).toBe(0);
    expect(frames.pending).toBe(0);
  });

  it("stops immediately and removes scheduler subscription on stop()", () => {
    const frames = createFakeFrames();
    const scheduler = createScheduler(frames.source);
    let completed = false;

    const tween = createTween(
      {
        from: 0,
        to: 100,
        durationMs: 400,
        onUpdate: () => undefined,
        onComplete: () => {
          completed = true;
        },
      },
      scheduler,
    );

    expect(scheduler.active).toBe(1);
    frames.step(0);
    frames.step(100);

    tween.stop();

    expect(tween.isDone).toBe(true);
    expect(completed).toBe(false);
    expect(scheduler.active).toBe(0);
    expect(frames.pending).toBe(0);
  });

  it("completes immediately without scheduler subscription under reduceMotion", () => {
    const frames = createFakeFrames();
    const scheduler = createScheduler(frames.source);
    let updatedVal = -1;
    let completed = false;

    const tween = createTween(
      {
        from: 0,
        to: 80,
        durationMs: 500,
        reduceMotion: true,
        onUpdate: (v) => {
          updatedVal = v;
        },
        onComplete: () => {
          completed = true;
        },
      },
      scheduler,
    );

    expect(tween.isDone).toBe(true);
    expect(updatedVal).toBe(80);
    expect(completed).toBe(true);
    // Never requested any frame!
    expect(scheduler.active).toBe(0);
    expect(frames.pending).toBe(0);
  });
});

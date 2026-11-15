import { describe, expect, it } from "vitest";
import { createScheduler, type FrameSource } from "./scheduler";
import { action, createTimeline, delay, parallel, sequence } from "./timeline";
import { MOTION_EASINGS } from "./tokens";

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

describe("createTimeline", () => {
  it("orchestrates sequences, tweens, delays and callbacks deterministically", () => {
    const events: string[] = [];
    const values: number[] = [];

    const tl = createTimeline()
      .action(() => {
        events.push("start");
      })
      .tween({
        from: 0,
        to: 10,
        durationMs: 100,
        easing: MOTION_EASINGS.linear,
        onUpdate: (v) => {
          values.push(v);
        },
      })
      .delay(50)
      .action(() => {
        events.push("after-delay");
      });

    expect(tl.durationMs).toBe(150);
    expect(tl.isDone).toBe(false);

    // Initial step
    tl.step(0);
    expect(events).toEqual(["start"]);
    expect(values).toEqual([0]);

    // Step 50ms into tween
    tl.step(50);
    expect(values[values.length - 1]).toBe(5);

    // Step to end of tween (100ms total)
    tl.step(50);
    expect(values[values.length - 1]).toBe(10);
    expect(events).toEqual(["start"]);

    // Step 50ms through delay (150ms total)
    tl.step(50);
    expect(events).toEqual(["start", "after-delay"]);
    expect(tl.isDone).toBe(true);
    expect(tl.progress).toBe(1);
  });

  it("calculates parallel duration as maximum child duration and fires all actions", () => {
    const fired: string[] = [];
    const tl = createTimeline({
      steps: [
        parallel([
          sequence(
            delay(100),
            action(() => {
              fired.push("branch-a");
            }),
          ),
          sequence(
            delay(200),
            action(() => {
              fired.push("branch-b");
            }),
          ),
        ]),
      ],
    });

    expect(tl.durationMs).toBe(200);

    tl.step(100);
    expect(fired).toEqual(["branch-a"]);

    tl.step(100);
    expect(fired).toEqual(["branch-a", "branch-b"]);
    expect(tl.isDone).toBe(true);
  });

  it("integrates with scheduler, advances over frames and unregisters when finished", () => {
    const frames = createFakeFrames();
    const scheduler = createScheduler(frames.source);
    let completed = false;
    const actions: string[] = [];

    const tl = createTimeline({
      scheduler,
      onComplete: () => {
        completed = true;
      },
    })
      .action(() => actions.push("one"))
      .delay(100)
      .action(() => actions.push("two"));

    expect(scheduler.active).toBe(0);

    tl.play();
    expect(scheduler.active).toBe(1);
    expect(frames.pending).toBe(1);

    // Step frames
    frames.step(0);
    expect(actions).toEqual(["one"]);

    frames.step(50);
    expect(actions).toEqual(["one"]);

    frames.step(100);
    expect(actions).toEqual(["one", "two"]);
    expect(tl.isDone).toBe(true);
    expect(completed).toBe(true);

    // Scheduler returns to completely idle
    expect(scheduler.active).toBe(0);
    expect(frames.pending).toBe(0);
  });

  it("executes immediately under reduceMotion with no scheduler frame loop", () => {
    const frames = createFakeFrames();
    const scheduler = createScheduler(frames.source);
    const trace: string[] = [];
    let completed = false;

    const tl = createTimeline({
      scheduler,
      reduceMotion: true,
      onComplete: () => {
        completed = true;
      },
    })
      .action(() => trace.push("a"))
      .delay(500)
      .tween({
        from: 0,
        to: 100,
        durationMs: 300,
        onUpdate: (v) => trace.push(`tween:${String(v)}`),
      })
      .action(() => trace.push("b"));

    tl.play();

    expect(tl.isDone).toBe(true);
    expect(completed).toBe(true);
    expect(trace).toEqual(["a", "tween:100", "b"]);
    // Idle means no loop!
    expect(scheduler.active).toBe(0);
    expect(frames.pending).toBe(0);
  });

  it("stops and cleans up scheduler without leaving hanging timers on stop()", () => {
    const frames = createFakeFrames();
    const scheduler = createScheduler(frames.source);
    const actions: string[] = [];

    const tl = createTimeline({ scheduler })
      .delay(100)
      .action(() => actions.push("never"));

    tl.play();
    expect(scheduler.active).toBe(1);

    tl.stop();
    expect(tl.isDone).toBe(true);
    expect(scheduler.active).toBe(0);
    expect(frames.pending).toBe(0);

    frames.step(200);
    expect(actions).toEqual([]);
  });
});

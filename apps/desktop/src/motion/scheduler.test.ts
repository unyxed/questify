import { describe, expect, it } from "vitest";
import { createScheduler, FIRST_FRAME_MS, smoothToward, type FrameSource } from "./scheduler";

/** A frame source the test steps by hand. */
function fakeFrames() {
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

describe("createScheduler", () => {
  it("requests no frame while nothing is subscribed (idle means no loop)", () => {
    const f = fakeFrames();
    const s = createScheduler(f.source);
    expect(f.pending).toBe(0);
    expect(s.active).toBe(0);
  });

  it("runs one loop for every subscriber and reports the time since the last frame", () => {
    const f = fakeFrames();
    const s = createScheduler(f.source);
    const a: number[] = [];
    const b: number[] = [];
    s.subscribe((dt) => void a.push(dt));
    s.subscribe((dt) => void b.push(dt));
    expect(f.pending).toBe(1);
    f.step(100);
    f.step(116);
    f.step(133);
    expect(a).toEqual([FIRST_FRAME_MS, 16, 17]);
    expect(b).toEqual([FIRST_FRAME_MS, 16, 17]);
  });

  it("stops the loop when the last tick returns false", () => {
    const f = fakeFrames();
    const s = createScheduler(f.source);
    let frames = 0;
    s.subscribe(() => {
      frames += 1;
      return frames < 3;
    });
    f.step(0);
    f.step(16);
    f.step(32);
    expect(frames).toBe(3);
    expect(s.active).toBe(0);
    expect(f.pending).toBe(0);
  });

  it("cancels the pending frame when the last subscriber leaves", () => {
    const f = fakeFrames();
    const s = createScheduler(f.source);
    const stop = s.subscribe(() => undefined);
    expect(f.pending).toBe(1);
    stop();
    expect(f.pending).toBe(0);
    expect(s.active).toBe(0);
  });

  it("keeps running for the others when one subscriber leaves", () => {
    const f = fakeFrames();
    const s = createScheduler(f.source);
    const stop = s.subscribe(() => undefined);
    let n = 0;
    s.subscribe(() => void (n += 1));
    stop();
    expect(f.pending).toBe(1);
    f.step(10);
    expect(n).toBe(1);
  });

  it("clamps a long gap (a background tab) so animations do not jump", () => {
    const f = fakeFrames();
    const s = createScheduler(f.source);
    const dts: number[] = [];
    s.subscribe((dt) => void dts.push(dt));
    f.step(0);
    f.step(5000);
    expect(dts).toEqual([FIRST_FRAME_MS, 64]);
  });

  it("moves on the first frame of a restarted loop instead of wasting it", () => {
    const f = fakeFrames();
    const s = createScheduler(f.source);
    const stop = s.subscribe(() => undefined);
    f.step(0);
    stop();

    let position = 0;
    const dts: number[] = [];
    s.subscribe((dt) => {
      dts.push(dt);
      position = smoothToward(position, 100, dt, 42);
      return false;
    });
    f.step(9999);

    // A zero step would leave the caret exactly where it was and look like a dropped frame.
    expect(dts).toEqual([FIRST_FRAME_MS]);
    expect(position).toBeGreaterThan(10);
  });
});

describe("smoothToward", () => {
  it("lands exactly on the target for a zero time constant", () => {
    expect(smoothToward(0, 10, 16, 0)).toBe(10);
  });
  it("never overshoots and approaches the target", () => {
    let x = 0;
    for (let i = 0; i < 40; i++) {
      const next = smoothToward(x, 100, 16, 60);
      expect(next).toBeGreaterThanOrEqual(x);
      expect(next).toBeLessThanOrEqual(100);
      x = next;
    }
    expect(x).toBeGreaterThan(99);
  });
  it("covers about 63% of the distance after one time constant", () => {
    expect(smoothToward(0, 100, 60, 60)).toBeCloseTo(63.2, 0);
  });
});

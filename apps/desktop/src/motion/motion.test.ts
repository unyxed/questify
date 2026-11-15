import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createScheduler, type FrameSource } from "./scheduler";
import { createTimeline, delay, parallel, sequence } from "./timeline";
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

describe("motion property tests (M7.1)", () => {
  it("property: tweens always end exactly at target value with progress 1 and complete once", () => {
    fc.assert(
      fc.property(
        fc.float({ min: -10000, max: 10000, noNaN: true }),
        fc.float({ min: -10000, max: 10000, noNaN: true }),
        fc.integer({ min: 1, max: 5000 }),
        fc.array(fc.integer({ min: 1, max: 200 }), { minLength: 1, maxLength: 50 }),
        (from, to, durationMs, stepDts) => {
          let completeCount = 0;
          let lastValue = from;

          const t = createTween({
            from,
            to,
            durationMs,
            easing: MOTION_EASINGS.easeInOut,
            onUpdate: (val) => {
              lastValue = val;
            },
            onComplete: () => {
              completeCount++;
            },
          });

          for (const dt of stepDts) {
            t.step(dt);
          }

          // Step past the remaining duration if not reached yet
          t.step(durationMs + 100);

          expect(t.isDone).toBe(true);
          expect(t.progress).toBe(1);
          expect(t.current).toBe(to);
          expect(lastValue).toBe(to);
          expect(completeCount).toBe(1);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("property: timelines fire each callback exactly once and in chronological order", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 20 }),
        (delays) => {
          const callCounts = new Map<number, number>();
          const invocationOrder: number[] = [];
          const tl = createTimeline();

          delays.forEach((delayMs, index) => {
            tl.delay(delayMs);
            tl.action(() => {
              callCounts.set(index, (callCounts.get(index) ?? 0) + 1);
              invocationOrder.push(index);
            });
          });

          // Step all the way past the total duration
          const totalMs = tl.durationMs;
          tl.step(totalMs + 50);

          expect(tl.isDone).toBe(true);
          expect(invocationOrder).toEqual(delays.map((_, i) => i));
          delays.forEach((_, index) => {
            expect(callCounts.get(index)).toBe(1);
          });
        },
      ),
      { numRuns: 50 },
    );
  });

  it("property: stopping leaves no active frame loop or timers (idle means no loop)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 10, max: 300 }),
        fc.integer({ min: 20, max: 300 }),
        (elapsedBeforeStop, remainingAfterStop) => {
          const frames = createFakeFrames();
          const scheduler = createScheduler(frames.source);
          let ranAfterStop = false;

          const totalDuration = elapsedBeforeStop + remainingAfterStop;
          const tl = createTimeline({ scheduler })
            .delay(totalDuration)
            .action(() => {
              ranAfterStop = true;
            });

          tl.play();
          expect(scheduler.active).toBe(1);

          tl.step(elapsedBeforeStop);
          tl.stop();

          expect(tl.isDone).toBe(true);
          expect(scheduler.active).toBe(0);
          expect(frames.pending).toBe(0);

          // Additional frames do not run anything
          frames.step(totalDuration * 2);
          expect(ranAfterStop).toBe(false);
          expect(scheduler.active).toBe(0);
        },
      ),
      { numRuns: 50 },
    );
  });

  it("property: sequence duration is exactly sum(steps), parallel duration is exactly max(steps)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 1, maxLength: 10 }),
        (delays) => {
          const seqStep = sequence(...delays.map((d) => delay(d)));
          const parStep = parallel(...delays.map((d) => delay(d)));

          const seqTl = createTimeline({ steps: [seqStep] });
          const parTl = createTimeline({ steps: [parStep] });

          const expectedSum = delays.reduce((acc, curr) => acc + curr, 0);
          const expectedMax = Math.max(...delays, 0);

          expect(seqTl.durationMs).toBe(expectedSum);
          expect(parTl.durationMs).toBe(expectedMax);
        },
      ),
      { numRuns: 50 },
    );
  });

  it("property: under reduceMotion, timeline completes immediately with 0 active loops", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 500 }), { minLength: 1, maxLength: 10 }),
        (delays) => {
          const frames = createFakeFrames();
          const scheduler = createScheduler(frames.source);
          let completed = false;
          let actionsFired = 0;

          const tl = createTimeline({
            scheduler,
            reduceMotion: true,
            onComplete: () => {
              completed = true;
            },
          });

          for (const d of delays) {
            tl.delay(d);
            tl.action(() => {
              actionsFired++;
            });
            tl.tween({
              from: 0,
              to: 100,
              durationMs: d,
              onUpdate: () => undefined,
            });
          }

          tl.play();

          expect(tl.isDone).toBe(true);
          expect(completed).toBe(true);
          expect(actionsFired).toBe(delays.length);
          // Never registered or ran any frame loop
          expect(scheduler.active).toBe(0);
          expect(frames.pending).toBe(0);
        },
      ),
      { numRuns: 50 },
    );
  });
});

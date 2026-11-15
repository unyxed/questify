import { describe, expect, it } from "vitest";
import { createScheduler } from "../motion/scheduler";
import { PetStore } from "./pet-store";

function createFakeFrames() {
  let callback: ((now: number) => void) | null = null;
  let nextId = 1;
  return {
    source: {
      request: (cb: (now: number) => void) => {
        callback = cb;
        return nextId++;
      },
      cancel: () => {
        callback = null;
      },
    },
    step: (ms: number) => {
      const cb = callback;
      callback = null;
      cb?.(ms);
    },
    get hasPending() {
      return callback !== null;
    },
  };
}

describe("PetStore", () => {
  it("starts in idle state with no speech or particles", () => {
    const store = new PetStore();
    expect(store.state).toEqual({
      state: "idle",
      speech: null,
      particles: false,
    });
  });

  it("celebrates on passing submit with speech and particles", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    const store = new PetStore({
      scheduler,
      rng: () => 0, // picks first speech item deterministically
    });

    store.dispatch({
      type: "run_finished",
      kind: "submit",
      outcome: "passed",
    });

    expect(store.state.state).toBe("celebrate");
    expect(store.state.speech).toBe("Quest complete!");
    expect(store.state.particles).toBe(true);
    expect(scheduler.active).toBe(1);

    // Step scheduler initial frame then past 3500ms duration
    fake.step(0);
    fake.step(3600);

    expect(store.state.state).toBe("idle");
    expect(store.state.speech).toBeNull();
    expect(store.state.particles).toBe(false);
    expect(scheduler.active).toBe(0);
  });

  it("becomes happy on passing run without particles", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    const store = new PetStore({
      scheduler,
      rng: () => 0,
    });

    store.dispatch({
      type: "run_finished",
      kind: "run",
      outcome: "passed",
    });

    expect(store.state.state).toBe("happy");
    expect(store.state.speech).toBe("Test passed!");
    expect(store.state.particles).toBe(false);

    fake.step(0);
    fake.step(2600);
    expect(store.state.state).toBe("idle");
  });

  it("reacts with encouraging oops on failing test run", () => {
    const store = new PetStore({ rng: () => 0 });
    store.dispatch({
      type: "run_finished",
      kind: "run",
      outcome: "failed",
    });

    expect(store.state.state).toBe("oops");
    expect(store.state.speech).toBe("Let's check the error.");
    expect(store.state.particles).toBe(false);
  });

  it("enters thinking during test execution and returns to idle when done", () => {
    const store = new PetStore({ rng: () => 0 });

    store.dispatch({ type: "tests_running", running: true });
    expect(store.state.state).toBe("thinking");
    expect(store.state.speech).toBe("Checking code...");

    store.dispatch({ type: "tests_running", running: false });
    expect(store.state.state).toBe("idle");
    expect(store.state.speech).toBeNull();
  });

  it("disables particles under reduceMotion even on celebrate", () => {
    const store = new PetStore({
      reduceMotion: true,
      rng: () => 0,
    });

    store.dispatch({
      type: "run_finished",
      kind: "submit",
      outcome: "passed",
    });

    expect(store.state.state).toBe("celebrate");
    expect(store.state.particles).toBe(false);
  });

  it("responds to poke with happy reaction and cheerful speech", () => {
    const fake = createFakeFrames();
    const scheduler = createScheduler(fake.source);
    const store = new PetStore({
      scheduler,
      rng: () => 0,
    });

    store.poke();
    expect(store.state.state).toBe("happy");
    expect(store.state.speech).toBe("Test passed!");

    fake.step(0);
    fake.step(2600);
    expect(store.state.state).toBe("idle");
    expect(store.state.speech).toBeNull();
  });
});

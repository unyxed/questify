import { describe, expect, it } from "vitest";
import { PET_STATES } from "./pet";
import { getPetSpeech, getSparkles, PET_SPEECH_POOLS, petReactionForEvent } from "./pet-reactions";

describe("pet reactions", () => {
  it("covers every documented pet state in the speech pools", () => {
    for (const state of PET_STATES) {
      expect(PET_SPEECH_POOLS[state]).toBeDefined();
      expect(PET_SPEECH_POOLS[state].length).toBeGreaterThan(0);
    }
  });

  it("ensures every speech line in every pool is at most 28 characters", () => {
    for (const state of PET_STATES) {
      for (const line of PET_SPEECH_POOLS[state]) {
        expect(line.length).toBeLessThanOrEqual(28);
      }
    }
  });

  it("selects speech deterministically with an injected RNG", () => {
    const idlePool = PET_SPEECH_POOLS.idle;
    expect(getPetSpeech("idle", () => 0)).toBe(idlePool[0]);
    expect(getPetSpeech("idle", () => 0.999)).toBe(idlePool[idlePool.length - 1]);
  });

  describe("petReactionForEvent mapping table", () => {
    it("maps passing submit to celebrate with particles", () => {
      const reaction = petReactionForEvent({
        type: "run_finished",
        kind: "submit",
        outcome: "passed",
      });
      expect(reaction).toEqual({
        state: "celebrate",
        durationMs: 3500,
        particles: true,
      });
    });

    it("maps passing run to happy without particles", () => {
      const reaction = petReactionForEvent({
        type: "run_finished",
        kind: "run",
        outcome: "passed",
      });
      expect(reaction).toEqual({
        state: "happy",
        durationMs: 2500,
        particles: false,
      });
    });

    it("maps failing run or submit to encouraging oops", () => {
      expect(
        petReactionForEvent({
          type: "run_finished",
          kind: "run",
          outcome: "failed",
        }),
      ).toEqual({
        state: "oops",
        durationMs: 2500,
        particles: false,
      });

      expect(
        petReactionForEvent({
          type: "run_finished",
          kind: "submit",
          outcome: "failed",
        }),
      ).toEqual({
        state: "oops",
        durationMs: 2500,
        particles: false,
      });
    });

    it("maps lesson completed to celebrate with particles", () => {
      expect(petReactionForEvent({ type: "lesson_completed" })).toEqual({
        state: "celebrate",
        durationMs: 3500,
        particles: true,
      });
    });

    it("maps hint taken to hint state", () => {
      expect(petReactionForEvent({ type: "hint_taken" })).toEqual({
        state: "hint",
        durationMs: 3000,
        particles: false,
      });
    });

    it("maps level up to levelup with particles", () => {
      expect(petReactionForEvent({ type: "level_up", level: 5 })).toEqual({
        state: "levelup",
        durationMs: 4500,
        particles: true,
      });
    });

    it("maps streak milestone to proud", () => {
      expect(petReactionForEvent({ type: "streak_milestone", days: 7 })).toEqual({
        state: "proud",
        durationMs: 3500,
        particles: false,
      });
    });

    it("maps tests running to thinking when active and idle when stopped", () => {
      expect(petReactionForEvent({ type: "tests_running", running: true })).toEqual({
        state: "thinking",
        durationMs: 0,
        particles: false,
      });
      expect(petReactionForEvent({ type: "tests_running", running: false })).toEqual({
        state: "idle",
        durationMs: 0,
        particles: false,
      });
    });

    it("maps AI busy to thinking and idle", () => {
      expect(petReactionForEvent({ type: "ai_busy", busy: true })).toEqual({
        state: "thinking",
        durationMs: 0,
        particles: false,
      });
      expect(petReactionForEvent({ type: "ai_busy", busy: false })).toEqual({
        state: "idle",
        durationMs: 0,
        particles: false,
      });
    });

    it("maps editor activity to focus", () => {
      expect(petReactionForEvent({ type: "editor_activity" })).toEqual({
        state: "focus",
        durationMs: 3000,
        particles: false,
      });
    });

    it("maps idle timeout and late night to sleepy", () => {
      expect(petReactionForEvent({ type: "idle_timeout" })).toEqual({
        state: "sleepy",
        durationMs: 0,
        particles: false,
      });
      expect(petReactionForEvent({ type: "late_night" })).toEqual({
        state: "sleepy",
        durationMs: 0,
        particles: false,
      });
    });
  });

  describe("getSparkles", () => {
    it("returns empty array when reduceMotion is enabled", () => {
      expect(getSparkles(300, true)).toEqual([]);
    });

    it("returns empty array past the 800ms duration or before 0ms", () => {
      expect(getSparkles(-1)).toEqual([]);
      expect(getSparkles(800)).toEqual([]);
      expect(getSparkles(900)).toEqual([]);
    });

    it("returns 4 rising particles during active playback", () => {
      const at100 = getSparkles(100);
      const at500 = getSparkles(500);

      expect(at100).toHaveLength(4);
      expect(at500).toHaveLength(4);

      // Verify that particles rise (y coordinate decreases over time)
      for (let i = 0; i < 4; i++) {
        const p500 = at500[i];
        const p100 = at100[i];
        expect(p500 && p100 && p500.y < p100.y).toBe(true);
      }
    });
  });
});

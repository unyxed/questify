import type { PetState } from "./pet";

export type PetReactionEvent =
  | {
      readonly type: "run_finished";
      readonly kind: "run" | "submit";
      readonly outcome: "passed" | "failed" | "error";
    }
  | { readonly type: "lesson_completed" }
  | { readonly type: "hint_taken" }
  | { readonly type: "level_up"; readonly level: number }
  | { readonly type: "streak_milestone"; readonly days: number }
  | { readonly type: "tests_running"; readonly running: boolean }
  | { readonly type: "ai_busy"; readonly busy: boolean }
  | { readonly type: "editor_activity" }
  | { readonly type: "idle_timeout" }
  | { readonly type: "late_night" };

export interface PetReaction {
  readonly state: PetState;
  /** Transient duration in milliseconds before returning to idle. 0 means persistent until changed. */
  readonly durationMs: number;
  /** Whether celebration/level-up particles should emit. */
  readonly particles: boolean;
}

/**
 * Pure mapping table from app events to pet state reactions (docs/spec/pet-and-animation.md).
 * Not driven by polling the store, but by explicit app events.
 */
export function petReactionForEvent(event: PetReactionEvent): PetReaction | null {
  switch (event.type) {
    case "run_finished": {
      if (event.kind === "submit" && event.outcome === "passed") {
        return { state: "celebrate", durationMs: 3500, particles: true };
      }
      if (event.kind === "run" && event.outcome === "passed") {
        return { state: "happy", durationMs: 2500, particles: false };
      }
      return { state: "oops", durationMs: 2500, particles: false };
    }
    case "lesson_completed":
      return { state: "celebrate", durationMs: 3500, particles: true };
    case "hint_taken":
      return { state: "hint", durationMs: 3000, particles: false };
    case "level_up":
      return { state: "levelup", durationMs: 4500, particles: true };
    case "streak_milestone":
      return { state: "proud", durationMs: 3500, particles: false };
    case "tests_running":
      return event.running
        ? { state: "thinking", durationMs: 0, particles: false }
        : { state: "idle", durationMs: 0, particles: false };
    case "ai_busy":
      return event.busy
        ? { state: "thinking", durationMs: 0, particles: false }
        : { state: "idle", durationMs: 0, particles: false };
    case "editor_activity":
      return { state: "focus", durationMs: 3000, particles: false };
    case "idle_timeout":
    case "late_night":
      return { state: "sleepy", durationMs: 0, particles: false };
    default:
      return null;
  }
}

/**
 * Short lines (max ~28 chars) from a per-state message pool (docs/spec/pet-and-animation.md).
 * Never negative or guilt-based text.
 */
export const PET_SPEECH_POOLS: Readonly<Record<PetState, readonly string[]>> = {
  idle: [
    "Ready when you are!",
    "Take your time.",
    "Another quest?",
    "Good day to learn!",
    "Let's write code!",
  ],
  focus: [
    "In the zone...",
    "Code flowing!",
    "You've got this.",
    "Deep breath.",
    "Focus mode engaged.",
  ],
  thinking: ["Checking code...", "Running tests...", "Crunching bits...", "Almost there..."],
  happy: ["Test passed!", "Green lights!", "Nice work!", "Looking sharp!", "Clean test run!"],
  celebrate: [
    "Quest complete!",
    "Boom! Nailed it!",
    "All tests green!",
    "Level cleared!",
    "Magnificent!",
  ],
  levelup: ["LEVEL UP!!", "New power unlocked!", "Knowledge grew!", "So strong now!"],
  oops: [
    "Let's check the error.",
    "Small fix needed!",
    "Bugs happen!",
    "Almost! Try again.",
    "Closer every time.",
  ],
  hint: ["Hints help us learn.", "A little nudge!", "Fresh perspective.", "Step by step."],
  sleepy: ["Zzz... *yawn*", "Rest is learning too.", "Night owl?", "Taking a quick nap..."],
  proud: ["Streak milestone!", "Consistency wins!", "Unstoppable!", "Legendary pace!"],
};

/**
 * Returns a speech line for the given state, deterministically picked via injectable RNG.
 */
export function getPetSpeech(state: PetState, rng: () => number = () => 0): string {
  const pool = PET_SPEECH_POOLS[state];
  const clamped = Math.max(0, Math.min(0.999999, rng()));
  const index = Math.floor(clamped * pool.length);
  const fallback = pool[0] ?? "";
  return pool[index] ?? fallback;
}

export interface Sparkle {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly opacity: number;
  readonly color: string;
}

/**
 * Pure particle generator for celebration / level-up sparkles (docs/spec/pet-and-animation.md).
 * Rises for under a second (< 800ms). Seeded and deterministic.
 * Returns empty array when reduceMotion is true or when elapsedMs >= 800.
 */
export function getSparkles(elapsedMs: number, reduceMotion = false): readonly Sparkle[] {
  if (reduceMotion || elapsedMs < 0 || elapsedMs >= 800) {
    return [];
  }

  const t = elapsedMs / 800; // 0 to 1

  // Rise curve: fast start, slow settle
  const rise = 1 - Math.pow(1 - t, 2);

  // Opacity: fade in 0-150ms, stay 150-550ms, fade out 550-800ms
  let opacity = 1;
  if (elapsedMs < 150) {
    opacity = elapsedMs / 150;
  } else if (elapsedMs > 550) {
    opacity = Math.max(0, 1 - (elapsedMs - 550) / 250);
  }

  // 4 sparkles around the 8x8 sprite bounds
  return [
    {
      id: 0,
      x: 1 + Math.sin(t * Math.PI * 2) * 0.5,
      y: 6 - rise * 7,
      opacity,
      color: "#fbbf24", // gold
    },
    {
      id: 1,
      x: 3 - Math.sin(t * Math.PI) * 0.8,
      y: 5.5 - rise * 6.5,
      opacity,
      color: "#ffffff", // white
    },
    {
      id: 2,
      x: 5 + Math.cos(t * Math.PI * 1.5) * 0.6,
      y: 6 - rise * 7.2,
      opacity,
      color: "#fbbf24", // gold
    },
    {
      id: 3,
      x: 6.5 - Math.sin(t * Math.PI * 2) * 0.5,
      y: 5 - rise * 6,
      opacity,
      color: "#ffffff", // white
    },
  ];
}

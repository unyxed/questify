import { domain } from "@questify/core";
import type { Scheduler } from "../motion/scheduler";

export interface PetStateView {
  readonly state: domain.PetState;
  readonly speech: string | null;
  readonly particles: boolean;
}

export interface PetStoreDeps {
  readonly scheduler?: Scheduler | undefined;
  readonly rng?: (() => number) | undefined;
  readonly reduceMotion?: boolean | undefined;
}

/**
 * Manages the reactive state of the pet companion (docs/spec/pet-and-animation.md).
 * Driven by app events through domain reaction mapping, not by polling the store.
 * Transient reactions and speech bubbles auto-revert using the shared scheduler (no pet-specific timers).
 */
export class PetStore {
  #state: PetStateView = { state: "idle", speech: null, particles: false };
  #listeners = new Set<() => void>();
  #scheduler: Scheduler | undefined;
  #rng: () => number;
  #reduceMotion: boolean;
  #unsubscribeTransient: (() => void) | null = null;

  constructor(deps?: PetStoreDeps) {
    this.#scheduler = deps?.scheduler;
    this.#rng = deps?.rng ?? Math.random;
    this.#reduceMotion = deps?.reduceMotion ?? false;
  }

  get state(): PetStateView {
    return this.#state;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /**
   * Dispatches an app event to trigger pet reactions according to the domain mapping table.
   */
  dispatch(event: domain.PetReactionEvent): void {
    const reaction = domain.petReactionForEvent(event);
    if (!reaction) return;

    this.#clearTransient();

    if (event.type === "tests_running" && !event.running) {
      if (this.#state.state === "thinking") {
        this.#set({ state: "idle", speech: null, particles: false });
      }
      return;
    }

    if (event.type === "ai_busy" && !event.busy) {
      if (this.#state.state === "thinking") {
        this.#set({ state: "idle", speech: null, particles: false });
      }
      return;
    }

    const speech = domain.getPetSpeech(reaction.state, this.#rng);
    const particles = this.#reduceMotion ? false : reaction.particles;

    this.#set({
      state: reaction.state,
      speech,
      particles,
    });

    if (reaction.durationMs > 0 && this.#scheduler) {
      let startMs: number | null = null;
      this.#unsubscribeTransient = this.#scheduler.subscribe((_dtMs, nowMs) => {
        startMs ??= nowMs;
        if (nowMs - startMs >= reaction.durationMs) {
          this.#unsubscribeTransient = null;
          this.#set({ state: "idle", speech: null, particles: false });
          return false;
        }
        return true;
      });
    }
  }

  /**
   * Pokes the pet (e.g. user click in dock), responding with a cheerful animation and speech.
   */
  poke(): void {
    this.#clearTransient();
    const speech = domain.getPetSpeech("happy", this.#rng);
    this.#set({ state: "happy", speech, particles: false });
    if (this.#scheduler) {
      let startMs: number | null = null;
      this.#unsubscribeTransient = this.#scheduler.subscribe((_dtMs, nowMs) => {
        startMs ??= nowMs;
        if (nowMs - startMs >= 2500) {
          this.#unsubscribeTransient = null;
          this.#set({ state: "idle", speech: null, particles: false });
          return false;
        }
        return true;
      });
    }
  }

  /**
   * Sets custom speech text that auto-hides after durationMs.
   */
  say(speech: string, durationMs = 3000): void {
    this.#clearTransient();
    this.#set({ ...this.#state, speech });
    if (this.#scheduler && durationMs > 0) {
      let startMs: number | null = null;
      this.#unsubscribeTransient = this.#scheduler.subscribe((_dtMs, nowMs) => {
        startMs ??= nowMs;
        if (nowMs - startMs >= durationMs) {
          this.#unsubscribeTransient = null;
          this.#set({ ...this.#state, speech: null });
          return false;
        }
        return true;
      });
    }
  }

  setReduceMotion(reduce: boolean): void {
    this.#reduceMotion = reduce;
    if (reduce && this.#state.particles) {
      this.#set({ ...this.#state, particles: false });
    }
  }

  reset(): void {
    this.#clearTransient();
    this.#set({ state: "idle", speech: null, particles: false });
  }

  dispose(): void {
    this.#clearTransient();
    this.#listeners.clear();
  }

  #clearTransient(): void {
    if (this.#unsubscribeTransient) {
      this.#unsubscribeTransient();
      this.#unsubscribeTransient = null;
    }
  }

  #set(next: PetStateView): void {
    this.#state = next;
    for (const listener of [...this.#listeners]) {
      listener();
    }
  }
}

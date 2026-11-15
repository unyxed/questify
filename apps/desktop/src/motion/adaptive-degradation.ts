/**
 * Adaptive motion degradation (docs/spec/motion.md & ADR 0015):
 * Frame-time monitor over a 30-frame sliding window. If p95 frame time > 20ms:
 * Tier 0: full effects (liquid glass allowed, particle density 1.0, 60 fps).
 * Tier 1: turn liquid glass off (falls back to flat solid surfaces).
 * Tier 2: reduce particle count (particle density 0.5).
 * Tier 3: cap at 30 fps.
 * Tier 4: disable particles (particle density 0.0).
 * Choice persists per machine. Video playback suspends non-essential effects.
 */

export type DegradationTier = 0 | 1 | 2 | 3 | 4;

export const MAX_TIER: DegradationTier = 4;
export const WINDOW_SIZE = 30;
export const P95_THRESHOLD_MS = 20;
export const STORAGE_KEY = "questify_motion_tier";

export interface DegradationStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DegradationState {
  readonly tier: DegradationTier;
  readonly glassAllowed: boolean;
  readonly particleDensity: number;
  readonly fpsCap: number;
  readonly videoPlaying: boolean;
  /** Effective particle density: 0 when video is playing or tier is 4. */
  readonly effectiveParticleDensity: number;
}

const TIER_CONFIG: Record<
  DegradationTier,
  { readonly glassAllowed: boolean; readonly particleDensity: number; readonly fpsCap: number }
> = {
  0: { glassAllowed: true, particleDensity: 1.0, fpsCap: 60 },
  1: { glassAllowed: false, particleDensity: 1.0, fpsCap: 60 },
  2: { glassAllowed: false, particleDensity: 0.5, fpsCap: 60 },
  3: { glassAllowed: false, particleDensity: 0.5, fpsCap: 30 },
  4: { glassAllowed: false, particleDensity: 0.0, fpsCap: 30 },
};

export class AdaptiveDegradation {
  #tier: DegradationTier = 0;
  #videoPlaying = false;
  readonly #samples: number[] = [];
  readonly #storage: DegradationStorage;
  readonly #listeners = new Set<() => void>();
  #lastDispatchedMs = 0;

  constructor(storage?: DegradationStorage) {
    this.#storage =
      storage ??
      (typeof localStorage !== "undefined"
        ? localStorage
        : {
            getItem: () => null,
            setItem: () => {},
          });
    this.#loadPersistedTier();
  }

  get state(): DegradationState {
    const config = TIER_CONFIG[this.#tier];
    return {
      tier: this.#tier,
      glassAllowed: config.glassAllowed,
      particleDensity: config.particleDensity,
      fpsCap: config.fpsCap,
      videoPlaying: this.#videoPlaying,
      effectiveParticleDensity: this.#videoPlaying ? 0 : config.particleDensity,
    };
  }

  get isGlassAllowed(): boolean {
    return this.state.glassAllowed;
  }

  get effectiveParticleDensity(): number {
    return this.state.effectiveParticleDensity;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /**
   * Records a frame time sample (dtMs). When 30 samples are recorded,
   * calculates the 95th percentile. If p95 > 20ms, degrades to the next tier.
   * Returns true if degradation was triggered.
   */
  recordFrame(dtMs: number): boolean {
    if (this.#tier >= MAX_TIER) return false;
    this.#samples.push(dtMs);
    if (this.#samples.length < WINDOW_SIZE) return false;

    const sorted = [...this.#samples].sort((a, b) => a - b);
    this.#samples.length = 0;

    // 95th percentile rank: ceil(0.95 * 30) - 1 = 28 (29th of 30)
    const p95Index = Math.ceil(0.95 * WINDOW_SIZE) - 1;
    const p95 = sorted[p95Index] ?? 0;

    if (p95 > P95_THRESHOLD_MS) {
      this.#setTier((this.#tier + 1) as DegradationTier);
      return true;
    }
    return false;
  }

  /**
   * Checks whether the current frame should be throttled/skipped for 30fps capping.
   */
  shouldThrottleFrame(nowMs: number): boolean {
    if (this.state.fpsCap === 30) {
      if (this.#lastDispatchedMs > 0 && nowMs - this.#lastDispatchedMs < 32) {
        return true;
      }
      this.#lastDispatchedMs = nowMs;
    }
    return false;
  }

  /**
   * Sets whether video is playing. While playing, non-essential effects (e.g. particles)
   * are suspended to reserve decoding and rendering budget.
   */
  setVideoPlaying(playing: boolean): void {
    if (this.#videoPlaying === playing) return;
    this.#videoPlaying = playing;
    this.#notify();
  }

  /**
   * Manually sets the degradation tier and persists it.
   */
  setTier(tier: DegradationTier): void {
    this.#setTier(tier);
  }

  /**
   * Resets degradation back to tier 0 and clears storage.
   */
  reset(): void {
    this.#samples.length = 0;
    this.#lastDispatchedMs = 0;
    this.#setTier(0);
  }

  #setTier(tier: DegradationTier): void {
    const clamped = Math.min(MAX_TIER, Math.max(0, tier)) as DegradationTier;
    if (this.#tier === clamped) return;
    this.#tier = clamped;
    this.#persistTier();
    this.#notify();
  }

  #loadPersistedTier(): void {
    try {
      const stored = this.#storage.getItem(STORAGE_KEY);
      if (stored !== null) {
        const parsed = parseInt(stored, 10);
        if (parsed >= 0 && parsed <= MAX_TIER) {
          this.#tier = parsed as DegradationTier;
        }
      }
    } catch {
      // Storage access failed; retain default tier 0
    }
  }

  #persistTier(): void {
    try {
      this.#storage.setItem(STORAGE_KEY, String(this.#tier));
    } catch {
      // Storage access failed
    }
  }

  #notify(): void {
    for (const listener of [...this.#listeners]) {
      listener();
    }
  }
}

import { contrastRatio, mixHex } from "./color";
import { GLASS_CHECK_CONTRAST } from "./theme-tokens";

/**
 * Art scrim (ADR 0016 point 6). Text over art sits on a scrim of the surface color. The worst case
 * for the theme's text is full white or full black art, so the minimum opacity keeps `text` at AA
 * (checked with the same margin as glass) over both. The theme's own scrim can only raise it.
 */

const WORST_CASE_ART = ["#ffffff", "#000000"] as const;

export interface ArtScrimInput {
  readonly text: string;
  /** The color the scrim is painted in (the theme's surface). */
  readonly scrimColor: string;
  /** The theme's `scrim`, when it gave one. */
  readonly requested?: number | undefined;
}

export interface ResolvedArtScrim {
  /** What the UI paints: never below `minimum`, never below `requested`. */
  readonly opacity: number;
  /** The lowest opacity that keeps the text readable on this theme. */
  readonly minimum: number;
  /** True when the theme asked for a scrim lower than `minimum` and it was raised. */
  readonly raised: boolean;
}

/** Smallest whole-percent opacity at which text passes over white and black art (1 as the last resort). */
export function minArtScrim(text: string, scrimColor: string): number {
  const passes = (s: number) =>
    WORST_CASE_ART.every(
      (art) => contrastRatio(text, mixHex(art, scrimColor, s)) >= GLASS_CHECK_CONTRAST,
    );
  for (let step = 0; step <= 100; step++) {
    if (passes(step / 100)) return step / 100;
  }
  return 1;
}

export function resolveArtScrim(input: ArtScrimInput): ResolvedArtScrim {
  const minimum = minArtScrim(input.text, input.scrimColor);
  const asked = input.requested;
  return {
    opacity: Math.max(minimum, asked ?? 0),
    minimum,
    raised: asked !== undefined && minimum > asked,
  };
}

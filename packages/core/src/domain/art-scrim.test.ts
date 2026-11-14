import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { minArtScrim, resolveArtScrim } from "./art-scrim";
import { contrastRatio, mixHex } from "./color";
import { GLASS_CHECK_CONTRAST } from "./theme-tokens";

const channel = fc.integer({ min: 0, max: 255 });
const hexColor = fc
  .tuple(channel, channel, channel)
  .map(([r, g, b]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`);
// Themes are contrast-clamped to AA (4.5) between text and surface before art is resolved.
const themePair = fc
  .tuple(hexColor, hexColor)
  .filter(([text, surface]) => contrastRatio(text, surface) >= 4.5);
const worst = ["#ffffff", "#000000"];

describe("art scrim", () => {
  it("dark theme: a strong scrim in the surface color is needed over white art", () => {
    const r = resolveArtScrim({ text: "#e6e7ea", scrimColor: "#16181d" });
    expect(r.minimum).toBeGreaterThan(0.5);
    expect(r.raised).toBe(false);
    expect(r.opacity).toBe(r.minimum);
  });

  it("falls back to a full scrim when no lower opacity works", () => {
    expect(minArtScrim("#808080", "#808080")).toBe(1);
  });

  it("keeps a higher theme scrim and reports a lower one as raised", () => {
    const base = { text: "#e6e7ea", scrimColor: "#16181d" };
    const min = minArtScrim(base.text, base.scrimColor);
    expect(resolveArtScrim({ ...base, requested: 1 })).toMatchObject({ opacity: 1, raised: false });
    expect(resolveArtScrim({ ...base, requested: 0.1 })).toMatchObject({
      opacity: min,
      raised: true,
    });
  });

  it("property: text stays AA over white and black art for any contrast-clamped theme", () => {
    fc.assert(
      fc.property(themePair, ([text, surface]) => {
        const { opacity } = resolveArtScrim({ text, scrimColor: surface });
        for (const art of worst) {
          expect(contrastRatio(text, mixHex(art, surface, opacity))).toBeGreaterThanOrEqual(4.5);
        }
      }),
    );
  });

  it("property: below a full scrim the checked margin holds", () => {
    fc.assert(
      fc.property(themePair, ([text, surface]) => {
        const min = minArtScrim(text, surface);
        if (min >= 1) return;
        for (const art of worst) {
          expect(contrastRatio(text, mixHex(art, surface, min))).toBeGreaterThanOrEqual(
            GLASS_CHECK_CONTRAST,
          );
        }
      }),
    );
  });

  it("property: the theme scrim can only raise, never lower", () => {
    fc.assert(
      fc.property(
        themePair,
        fc.double({ min: 0, max: 1, noNaN: true }),
        ([text, surface], asked) => {
          const r = resolveArtScrim({ text, scrimColor: surface, requested: asked });
          expect(r.opacity).toBeGreaterThanOrEqual(asked);
          expect(r.opacity).toBeGreaterThanOrEqual(r.minimum);
          expect(r.raised).toBe(r.minimum > asked);
        },
      ),
    );
  });
});

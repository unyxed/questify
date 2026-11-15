import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { contrastRatio, mixHex } from "./color";
import type { ThemeColors } from "./theme-contrast";
import {
  GLASS_TEXT_MIN_CONTRAST,
  defaultHeat,
  defaultStates,
  deriveSurfaces,
  raiseGlassTint,
  resolveThemeExtras,
} from "./theme-tokens";

const dark: ThemeColors = {
  bg: "#0e0f12",
  surface: "#16181d",
  line: "#262a31",
  text: "#e6e7ea",
  muted: "#8a909c",
  accent: "#5b8cff",
  focus: "#7aa2ff",
  success: "#4cc38a",
  warn: "#e0b04c",
  danger: "#ef6b6b",
};
const surfaces = deriveSurfaces(dark);

describe("derived defaults (a theme without the new groups)", () => {
  it("surface steps mix surface toward text up to 6% and 12% when that stays readable", () => {
    const crisp: ThemeColors = { ...dark, surface: "#000000", text: "#ffffff", muted: "#cccccc" };
    const s = deriveSurfaces(crisp);
    expect(s.surface2).toBe(mixHex("#000000", "#ffffff", 0.06));
    expect(s.surface3).toBe(mixHex("#000000", "#ffffff", 0.12));
  });

  it("the shipped dark palette's steps are reduced so muted text stays AA (and so never warn)", () => {
    for (const step of [surfaces.surface2, surfaces.surface3]) {
      expect(contrastRatio(dark.text, step)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(dark.muted, step)).toBeGreaterThanOrEqual(4.5);
    }
    // still a visible step above `surface`, ordered surface < surface2 <= surface3 in lightness
    expect(surfaces.surface2).not.toBe(dark.surface);
    expect(surfaces.surface3).not.toBe(dark.surface);
  });

  it("given surface steps are kept as they are", () => {
    const s = deriveSurfaces(dark, { surface2: "#111111" });
    expect(s.surface2).toBe("#111111");
    expect(s.surface3).toBe(surfaces.surface3);
  });

  it("derived steps always keep text and muted at AA (property)", () => {
    const color = fc
      .integer({ min: 0, max: 0xffffff })
      .map((n) => `#${n.toString(16).padStart(6, "0")}`);
    fc.assert(
      fc.property(color, color, color, (surface, text, muted) => {
        const palette: ThemeColors = { ...dark, surface, text, muted };
        // only meaningful when the palette itself is readable on its own surface
        fc.pre(contrastRatio(text, surface) >= 4.5 && contrastRatio(muted, surface) >= 4.5);
        const s = deriveSurfaces(palette);
        for (const step of [s.surface2, s.surface3]) {
          expect(contrastRatio(text, step)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(muted, step)).toBeGreaterThanOrEqual(4.5);
        }
      }),
      { numRuns: 80 },
    );
  });

  it("the heat ramp starts at line and ends at accent", () => {
    const ramp = defaultHeat(dark);
    expect(ramp[0]).toBe(dark.line);
    expect(ramp[4]).toBe(dark.accent);
    expect(ramp[2]).toBe(mixHex(dark.line, dark.accent, 0.6));
  });

  const palettes: Record<string, Pick<ThemeColors, "bg" | "surface" | "line" | "accent">> = {
    "default-dark": { bg: "#0e0f12", surface: "#16181d", line: "#262a31", accent: "#5b8cff" },
    "default-light": { bg: "#f1f2f5", surface: "#ffffff", line: "#d9dce2", accent: "#2f5fe0" },
    "glass-dark": { bg: "#0d0f14", surface: "#161922", line: "#252a38", accent: "#0a84ff" },
    "glass-light": { bg: "#f0f2f5", surface: "#ffffff", line: "#d8dce2", accent: "#0071e3" },
  };

  it.each(Object.entries(palettes))(
    "the derived ramp of %s: every level is clearly distinct from the one below it",
    (_name, p) => {
      const ramp = defaultHeat({ ...dark, ...p });
      for (let level = 1; level < 5; level += 1) {
        expect(
          contrastRatio(ramp[level] ?? "", ramp[level - 1] ?? ""),
          `level ${String(level)} vs ${String(level - 1)}`,
        ).toBeGreaterThanOrEqual(1.25);
      }
      // an active day reads against an empty cell and against the page
      expect(contrastRatio(ramp[1], ramp[0])).toBeGreaterThanOrEqual(1.5);
      expect(contrastRatio(ramp[4], p.surface)).toBeGreaterThanOrEqual(3);
    },
  );

  it("derived ramps always run from line to accent (property)", () => {
    const color = fc
      .integer({ min: 0, max: 0xffffff })
      .map((n) => `#${n.toString(16).padStart(6, "0")}`);
    fc.assert(
      fc.property(color, color, (line, accent) => {
        const ramp = defaultHeat({ ...dark, line, accent });
        expect(ramp[0]).toBe(line);
        expect(ramp[4]).toBe(accent);
        // every level lies between line and accent, channel by channel (a plain mix, no overshoot)
        const ch = (c: string, i: number) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
        for (const level of ramp) {
          for (let i = 0; i < 3; i += 1) {
            const lo = Math.min(ch(line, i), ch(accent, i)) - 1;
            const hi = Math.max(ch(line, i), ch(accent, i)) + 1;
            expect(ch(level, i)).toBeGreaterThanOrEqual(lo);
            expect(ch(level, i)).toBeLessThanOrEqual(hi);
          }
        }
      }),
    );
  });

  it("node states default to muted, accent, warn and success", () => {
    expect(defaultStates(dark)).toEqual({
      locked: dark.muted,
      available: dark.accent,
      in_progress: dark.warn,
      done: dark.success,
    });
  });

  it("an empty input resolves to the defaults, with glass and backdrop off", () => {
    const { extras, warnings } = resolveThemeExtras({ colors: dark, ...surfaces });
    expect(extras.glass).toBeNull();
    expect(extras.backdrop).toBeNull();
    expect(extras.heat).toEqual(defaultHeat(dark));
    expect(extras.states).toEqual(defaultStates(dark));
    expect(warnings).toEqual([]);
  });

  it("given heat and a partial states group override only what they name", () => {
    const heat = ["#010101", "#020202", "#030303", "#040404", "#050505"];
    const { extras } = resolveThemeExtras({
      colors: dark,
      ...surfaces,
      heat,
      states: { done: "#00ff00" },
    });
    expect(extras.heat).toEqual(heat);
    expect(extras.states).toEqual({ ...defaultStates(dark), done: "#00ff00" });
  });
});

describe("glass contrast (effective surface = tint of surface over each backdrop color)", () => {
  const glass = { blur: 24, saturate: 160, tint: 0.55, edge: 0.35, shadow: 0.35 };

  it("keeps the requested tint when text stays readable on every backdrop color", () => {
    const { extras, warnings } = resolveThemeExtras({
      colors: dark,
      ...surfaces,
      glass,
      backdrop: { stops: ["#10131a", "#1a2030"], angle: 120 },
    });
    expect(extras.glass?.tint).toBe(0.55);
    expect(warnings).toEqual([]);
  });

  it("raises the tint when a bright backdrop would wash out the text, and says so", () => {
    const { extras, warnings } = resolveThemeExtras({
      colors: dark,
      ...surfaces,
      glass,
      backdrop: { stops: ["#ffffff", "#f4f4ff"], angle: 90 },
    });
    expect(extras.glass?.requestedTint).toBe(0.55);
    expect(extras.glass?.tint).toBeGreaterThan(0.55);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("glass.tint");
    expect(warnings[0]).toContain("the file is unchanged");
    // and now every effective surface passes
    for (const back of ["#ffffff", "#f4f4ff"]) {
      const effective = mixHex(back, dark.surface, extras.glass?.tint ?? 0);
      expect(contrastRatio(dark.text, effective)).toBeGreaterThanOrEqual(GLASS_TEXT_MIN_CONTRAST);
      expect(contrastRatio(dark.muted, effective)).toBeGreaterThanOrEqual(GLASS_TEXT_MIN_CONTRAST);
    }
  });

  it("without a backdrop the glass sits over bg", () => {
    const { extras } = resolveThemeExtras({ colors: dark, ...surfaces, glass });
    expect(extras.glass?.tint).toBe(0.55);
  });

  it("keeps AA for any tint and backdrop (property)", () => {
    const color = fc
      .integer({ min: 0, max: 0xffffff })
      .map((n) => `#${n.toString(16).padStart(6, "0")}`);
    fc.assert(
      fc.property(
        fc.array(color, { minLength: 1, maxLength: 4 }),
        fc.double({ min: 0.3, max: 0.95, noNaN: true }),
        (stops, requested) => {
          const tint = raiseGlassTint(dark, stops, requested);
          expect(tint).toBeGreaterThanOrEqual(requested);
          expect(tint).toBeLessThanOrEqual(1);
          for (const back of stops) {
            const effective = mixHex(back, dark.surface, tint);
            expect(contrastRatio(dark.text, effective)).toBeGreaterThanOrEqual(
              GLASS_TEXT_MIN_CONTRAST,
            );
            expect(contrastRatio(dark.muted, effective)).toBeGreaterThanOrEqual(
              GLASS_TEXT_MIN_CONTRAST,
            );
          }
        },
      ),
      { numRuns: 60 },
    );
  });
});

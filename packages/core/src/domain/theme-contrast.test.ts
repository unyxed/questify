import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { contrastRatio, luminance, mixHex } from "./color";
import { CONTRAST_RULES, clampThemeContrast, type ThemeColors } from "./theme-contrast";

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

const light: ThemeColors = {
  bg: "#f6f7f9",
  surface: "#ffffff",
  line: "#d9dce2",
  text: "#16181d",
  muted: "#5b6270",
  accent: "#2f5fe0",
  focus: "#2f5fe0",
  success: "#1f8f5f",
  warn: "#8a5a00",
  danger: "#c93c3c",
};

function failures(c: ThemeColors) {
  return CONTRAST_RULES.filter((r) => contrastRatio(c[r.fg], c[r.bg]) < r.min);
}

describe("shipped palettes", () => {
  it("both default palettes meet every contrast rule untouched", () => {
    for (const palette of [dark, light]) {
      expect(failures(palette)).toEqual([]);
      const out = clampThemeContrast(palette);
      expect(out.warnings).toEqual([]);
      expect(out.colors).toEqual(palette);
    }
  });
});

describe("clampThemeContrast", () => {
  it("fixes a low-contrast muted color and says which token and rule failed", () => {
    const out = clampThemeContrast({ ...dark, muted: "#2a2d33" });
    expect(out.warnings.map((w) => w.token)).toContain("muted");
    expect(failures(out.colors)).toEqual([]);
    expect(out.colors.bg).toBe(dark.bg); // backgrounds are never changed
  });

  it("never removes the focus ring: an invisible focus color is brought back to 3:1", () => {
    const out = clampThemeContrast({ ...dark, focus: dark.bg });
    expect(contrastRatio(out.colors.focus, out.colors.bg)).toBeGreaterThanOrEqual(3);
  });

  it("keeps a compliant token exactly as authored", () => {
    const out = clampThemeContrast({ ...dark, muted: "#2a2d33" });
    expect(out.colors.text).toBe(dark.text);
    expect(out.colors.accent).toBe(dark.accent);
  });

  it("for any dark or light background, every rule holds afterwards", () => {
    const hex = fc
      .integer({ min: 0, max: 0xffffff })
      .map((n) => `#${n.toString(16).padStart(6, "0")}`);
    fc.assert(
      fc.property(
        hex,
        hex,
        hex,
        hex,
        hex,
        hex,
        hex,
        fc.boolean(),
        (bgSeed, text, muted, accent, focus, success, danger, wantDark) => {
          // Pick clearly dark or clearly light backgrounds; surface sits slightly off bg.
          const bg = mixHex(bgSeed, wantDark ? "#000000" : "#ffffff", 0.85);
          const surface = mixHex(bg, wantDark ? "#ffffff" : "#000000", 0.06);
          expect(luminance(bg) < 0.2 || luminance(bg) > 0.5).toBe(true);
          const out = clampThemeContrast({
            bg,
            surface,
            line: surface,
            text,
            muted,
            accent,
            focus,
            success,
            warn: success,
            danger,
          });
          expect(failures(out.colors)).toEqual([]);
        },
      ),
      { numRuns: 200 },
    );
  });
});

import { domain } from "@questify/core";
import { describe, expect, it } from "vitest";
import { medianMs, report } from "./budget";

const colors: domain.ThemeColors = {
  bg: "#0a0c18",
  surface: "#141833",
  line: "#2b3160",
  text: "#f1f3ff",
  muted: "#a9b0d4",
  accent: "#8aa4ff",
  focus: "#a9bcff",
  success: "#5fd8a4",
  warn: "#f0c15a",
  danger: "#ff7d8d",
};

/**
 * Resolving a theme runs on every settings or theme file change (live reload). The worst case is a
 * glass theme over a bright four-color backdrop, where the tint search runs the longest.
 */
describe("theme resolution", () => {
  it("clamps, derives surfaces and raises a glass tint in a few milliseconds", async () => {
    const backdrop = { stops: ["#ffffff", "#fafaff", "#f0f4ff", "#ffffff"], angle: 135 };
    const glass = { blur: 26, saturate: 170, tint: 0.3, edge: 0.5, shadow: 0.5 };
    let tint = 0;
    const ms = await medianMs(() => {
      const clamped = domain.clampThemeContrast(colors);
      const surfaces = domain.deriveSurfaces(clamped.colors);
      const { extras } = domain.resolveThemeExtras({
        colors: clamped.colors,
        ...surfaces,
        glass,
        backdrop,
      });
      tint = extras.glass?.tint ?? 0;
    }, 15);
    expect(tint).toBeGreaterThan(0.3); // the worst case really did search
    expect(ms).toBeLessThan(report("resolve a glass theme (worst case)", ms, 2));
  });
});

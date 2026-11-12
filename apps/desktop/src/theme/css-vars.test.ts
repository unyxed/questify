import type { app, domain } from "@questify/core";
import { describe, expect, it } from "vitest";
import { themeToCssVars } from "./css-vars";

type Theme = app.ResolvedTheme;

const theme: Theme = {
  name: "t",
  scheme: "dark",
  colors: {
    bg: "#000001",
    surface: "#000002",
    line: "#000003",
    text: "#000004",
    muted: "#000005",
    accent: "#000006",
    focus: "#000007",
    success: "#000008",
    warn: "#000009",
    danger: "#00000a",
  },
  font: { ui: "Inter", mono: "Mono" },
  radius: { sm: 3, md: 9 },
};

describe("themeToCssVars", () => {
  it("emits a CSS variable for every color token (so a new token cannot be forgotten)", () => {
    const vars = themeToCssVars(theme);
    for (const token of Object.keys(theme.colors) as (keyof domain.ThemeColors)[]) {
      expect(vars[`--color-${token}`]).toBe(theme.colors[token]);
    }
  });

  it("emits fonts and pixel radii", () => {
    const vars = themeToCssVars(theme);
    expect(vars["--font-ui"]).toBe("Inter");
    expect(vars["--font-mono"]).toBe("Mono");
    expect(vars["--radius-sm"]).toBe("3px");
    expect(vars["--radius-md"]).toBe("9px");
  });
});

import { app, testing } from "@questify/core";
import { describe, expect, it } from "vitest";
import { known } from "../shell/registry";
import { shippedDefaults } from "../userspace/defaults";
import {
  OPTIONAL_CSS_VARS,
  backdropCssVar,
  glassActive,
  glassCssVars,
  themeToCssVars,
} from "./css-vars";

type Theme = app.ResolvedTheme;

/** Loads one of the shipped themes through the real pipeline (parse, migrate, clamp, resolve). */
async function shipped(name: string, scheme: "dark" | "light"): Promise<Theme> {
  const space = testing.createInMemoryUserSpace();
  space.files.set("settings/settings", JSON.stringify({ themes: { [scheme]: name } }));
  const shell = new app.ShellConfig({ userSpace: space, defaults: shippedDefaults, known });
  await shell.start(scheme);
  expect(shell.state.issues).toEqual([]);
  return shell.state.theme;
}

describe("themeToCssVars: the original variables never change (ADR 0015)", () => {
  it("the shipped dark theme still produces exactly the variables it always did", async () => {
    const vars = themeToCssVars(await shipped("default-dark", "dark"));
    expect(vars).toMatchObject({
      "--color-bg": "#0e0f12",
      "--color-surface": "#16181d",
      "--color-line": "#262a31",
      "--color-text": "#e6e7ea",
      "--color-muted": "#8a909c",
      "--color-accent": "#5b8cff",
      "--color-focus": "#7aa2ff",
      "--color-success": "#4cc38a",
      "--color-warn": "#e0b04c",
      "--color-danger": "#ef6b6b",
      "--font-ui": '"Inter Variable", system-ui, sans-serif',
      "--font-mono": '"JetBrains Mono Variable", ui-monospace, Consolas, monospace',
      "--radius-sm": "4px",
      "--radius-md": "8px",
    });
  });

  it("the shipped light theme still produces exactly the variables it always did", async () => {
    const vars = themeToCssVars(await shipped("default-light", "light"));
    expect(vars).toMatchObject({
      "--color-bg": "#f1f2f5",
      "--color-surface": "#ffffff",
      "--color-line": "#d9dce2",
      "--color-text": "#16181d",
      "--color-muted": "#5b6270",
      "--color-accent": "#2f5fe0",
      "--color-focus": "#2f5fe0",
      "--color-success": "#1f8f5f",
      "--color-warn": "#8a5a00",
      "--color-danger": "#c93c3c",
      "--radius-sm": "4px",
      "--radius-md": "8px",
    });
  });

  it("the new variables take their derived defaults, and nothing glassy appears", async () => {
    const theme = await shipped("default-dark", "dark");
    const vars = themeToCssVars(theme);
    expect(vars["--font-display"]).toBe(vars["--font-ui"]);
    expect(vars["--radius-lg"]).toBe("12px");
    expect(vars["--heat-0"]).toBe("#262a31"); // line
    expect(vars["--heat-4"]).toBe("#5b8cff"); // accent
    expect(vars["--state-done"]).toBe("#4cc38a");
    expect(vars["--state-in-progress"]).toBe("#e0b04c");
    expect(Object.keys(glassCssVars(theme))).toEqual([]);
    expect(backdropCssVar(theme)).toBeNull();
  });

  it("emits a variable for every color token (so a new token cannot be forgotten)", async () => {
    const theme = await shipped("default-dark", "dark");
    const vars = themeToCssVars(theme);
    for (const [token, value] of Object.entries(theme.colors)) {
      expect(vars[`--color-${token}`]).toBe(value);
    }
  });
});

const sampleGlass: app.ResolvedTheme = {
  name: "sample-glass",
  scheme: "dark",
  font: { ui: "system-ui", mono: "monospace", display: "system-ui" },
  radius: { sm: 4, md: 8, lg: 12 },
  colors: {
    bg: "#0d0f14",
    surface: "#161922",
    line: "#252a38",
    text: "#f2f4f8",
    muted: "#8e95a5",
    accent: "#0a84ff",
    focus: "#0a84ff",
    success: "#30d158",
    warn: "#ffd60a",
    danger: "#ff453a",
  },
  extras: {
    surface2: "#1c202a",
    surface3: "#222734",
    heat: ["#252a38", "#1a4e88", "#1560af", "#0f72d7", "#0a84ff"],
    states: { locked: "#8e95a5", available: "#0a84ff", in_progress: "#ffd60a", done: "#30d158" },
    glass: { blur: 26, saturate: 145, tint: 0.65, requestedTint: 0.65, edge: 0.45, shadow: 0.5 },
    backdrop: { angle: 135, stops: ["#0b0e17", "#161c2b", "#0d131f"] },
  },
};

describe("liquid glass", () => {
  it("is active only when the theme has it, the setting allows it and the OS allows it", async () => {
    const flat = await shipped("default-dark", "dark");
    expect(glassActive(sampleGlass, "auto", false)).toBe(true);
    expect(glassActive(sampleGlass, "off", false)).toBe(false);
    expect(glassActive(sampleGlass, "auto", true)).toBe(false); // reduced transparency wins
    expect(glassActive(flat, "auto", false)).toBe(false);
  });

  it("builds its variables from the theme's own tokens", () => {
    const vars = glassCssVars(sampleGlass);
    expect(vars["--glass-blur"]).toBe("26px");
    expect(vars["--glass-saturate"]).toBe("145%");
    expect(vars["--glass-bg"]).toBe(
      `color-mix(in srgb, ${sampleGlass.colors.surface} 65%, transparent)`,
    );
    expect(vars["--glass-edge"]).toContain(sampleGlass.colors.text);
    expect(vars["--glass-shadow"]).toMatch(/^0 10px 32px color-mix\(/);
    for (const name of Object.keys(vars)) expect(OPTIONAL_CSS_VARS).toContain(name);
  });

  it("paints the backdrop as a gradient at the theme's angle", () => {
    expect(backdropCssVar(sampleGlass)).toBe("linear-gradient(135deg, #0b0e17, #161c2b, #0d131f)");
    expect(OPTIONAL_CSS_VARS).toContain("--backdrop");
  });
});

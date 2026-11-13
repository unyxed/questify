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

describe("liquid glass", () => {
  it("is active only when the theme has it, the setting allows it and the OS allows it", async () => {
    const glass = await shipped("glass-dark", "dark");
    const flat = await shipped("default-dark", "dark");
    expect(glassActive(glass, "auto", false)).toBe(true);
    expect(glassActive(glass, "off", false)).toBe(false);
    expect(glassActive(glass, "auto", true)).toBe(false); // reduced transparency wins
    expect(glassActive(flat, "auto", false)).toBe(false);
  });

  it("builds its variables from the theme's own tokens", async () => {
    const theme = await shipped("glass-dark", "dark");
    const vars = glassCssVars(theme);
    expect(vars["--glass-blur"]).toBe("26px");
    expect(vars["--glass-saturate"]).toBe("170%");
    expect(vars["--glass-bg"]).toBe(`color-mix(in srgb, ${theme.colors.surface} 62%, transparent)`);
    expect(vars["--glass-edge"]).toContain(theme.colors.text);
    expect(vars["--glass-shadow"]).toMatch(/^0 10px 32px color-mix\(/);
    for (const name of Object.keys(vars)) expect(OPTIONAL_CSS_VARS).toContain(name);
  });

  it("paints the backdrop as a gradient at the theme's angle", async () => {
    const theme = await shipped("glass-dark", "dark");
    expect(backdropCssVar(theme)).toBe("linear-gradient(135deg, #1d2a6b, #4a1d7a, #0f4c75)");
    expect(OPTIONAL_CSS_VARS).toContain("--backdrop");
  });

  it("the shipped glass themes pass the contrast rules without any warning", async () => {
    // shipped() asserts there are no issues, which includes contrast and glass.tint warnings
    for (const [name, scheme] of [
      ["glass-dark", "dark"],
      ["glass-light", "light"],
    ] as const) {
      const theme = await shipped(name, scheme);
      expect(theme.extras.glass?.tint).toBe(theme.extras.glass?.requestedTint);
    }
  });
});

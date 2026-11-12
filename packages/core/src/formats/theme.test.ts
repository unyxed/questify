import { describe, expect, it } from "vitest";
import { parseThemeFile } from "./theme";

const valid = {
  format_version: 1,
  name: "Test dark",
  scheme: "dark",
  colors: {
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
  },
  font: { ui: "system-ui, sans-serif", mono: "ui-monospace, Consolas, monospace" },
  radius: { sm: 4, md: 8 },
};

const text = (v: unknown) => JSON.stringify(v);

describe("parseThemeFile", () => {
  it("accepts a complete theme", () => {
    const r = parseThemeFile(text(valid));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.scheme).toBe("dark");
      expect(r.value.colors.focus).toBe("#7aa2ff");
    }
  });

  it("normalizes #rgb colors to #rrggbb", () => {
    const r = parseThemeFile(text({ ...valid, colors: { ...valid.colors, bg: "#000" } }));
    expect(r.ok && r.value.colors.bg).toBe("#000000");
  });

  it("allows an editor schema pointer", () => {
    expect(parseThemeFile(text({ $schema: "./theme.schema.json", ...valid })).ok).toBe(true);
  });

  it("reports invalid JSON in plain words", () => {
    const r = parseThemeFile("{ not json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/not valid JSON/i);
  });

  it("names the missing token", () => {
    const colors = Object.fromEntries(Object.entries(valid.colors).filter(([k]) => k !== "focus"));
    const r = parseThemeFile(text({ ...valid, colors }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join("\n")).toContain("colors.focus");
  });

  it("rejects a bad color value and unknown keys", () => {
    const badColor = parseThemeFile(text({ ...valid, colors: { ...valid.colors, bg: "blue" } }));
    expect(badColor.ok).toBe(false);
    const extra = parseThemeFile(text({ ...valid, colour: {} }));
    expect(extra.ok).toBe(false);
  });

  it("refuses a newer format version with a clear message", () => {
    const r = parseThemeFile(text({ ...valid, format_version: 2 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join("\n")).toMatch(/format_version/);
  });
});

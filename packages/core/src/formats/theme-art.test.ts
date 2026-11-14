import { describe, expect, it } from "vitest";
import { parseThemeFile } from "./theme";

const base = {
  format_version: 2,
  name: "Art",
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
  font: { ui: "system-ui", mono: "ui-monospace" },
  radius: { sm: 4, md: 8 },
};
const slot = { file: "portrait.png", alt: "A fox reading a book" };
const parse = (art: unknown, over: object = {}) =>
  parseThemeFile(JSON.stringify({ ...base, ...over, art }));

describe("theme art slots (format 2 only)", () => {
  it("accepts all three slots, with and without scrim", () => {
    const r = parse({
      portrait: slot,
      card: { ...slot, file: "card.webp", scrim: 0.4 },
      background: { ...slot, file: "bg.JPG", scrim: 0 },
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.art?.card?.scrim).toBe(0.4);
  });

  it("leaves art absent when the theme has none", () => {
    const r = parseThemeFile(JSON.stringify(base));
    expect(r.ok && r.value.art).toBeUndefined();
  });

  it("refuses art in a version 1 theme", () => {
    expect(parse({ portrait: slot }, { format_version: 1 }).ok).toBe(false);
  });

  it("requires non-empty alt text of at most 200 characters", () => {
    for (const alt of [undefined, "", "x".repeat(201)]) {
      expect(parse({ portrait: { file: "a.png", alt } }).ok).toBe(false);
    }
    expect(parse({ portrait: { file: "a.png", alt: "x".repeat(200) } }).ok).toBe(true);
  });

  it("refuses unknown slots, unknown keys and a scrim outside 0 to 1", () => {
    expect(parse({ banner: slot }).ok).toBe(false);
    expect(parse({ portrait: { ...slot, size: 3 } }).ok).toBe(false);
    expect(parse({ portrait: { ...slot, scrim: 1.1 } }).ok).toBe(false);
    expect(parse({ portrait: { ...slot, scrim: -0.1 } }).ok).toBe(false);
  });

  it("refuses file names that are paths, devices, wrong extensions or too long", () => {
    const bad = ["../a.png", "..", "a/b.png", "a\\b.png", "C:\\a.png", "/etc/a.png", "a..png"];
    const more = ["con.png", "NUL.webp", "com1.jpg", "a.gif", "a.svg", "a", ".png", ""];
    for (const file of [...bad, ...more, `${"a".repeat(64)}.png`]) {
      expect(parse({ portrait: { ...slot, file } }).ok, file).toBe(false);
    }
  });
});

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

  it("refuses an unknown or missing format version with a clear message", () => {
    for (const bad of [
      { ...valid, format_version: 3 },
      { ...valid, format_version: undefined },
    ]) {
      const r = parseThemeFile(text(bad));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.join("\n")).toMatch(/format_version.*versions 1 and 2/);
    }
  });
});

describe("theme format 1 is migrated in memory", () => {
  it("reads as version 2 with every new group absent, so defaults apply", () => {
    const r = parseThemeFile(text(valid));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.format_version).toBe(2);
    expect(r.value.heat).toBeUndefined();
    expect(r.value.states).toBeUndefined();
    expect(r.value.glass).toBeUndefined();
    expect(r.value.backdrop).toBeUndefined();
    expect(r.value.colors.surface2).toBeUndefined();
    expect(r.value.font.display).toBeUndefined();
    expect(r.value.radius.lg).toBeUndefined();
  });

  it("keeps rejecting version 2 keys inside a version 1 file (a typo stays an error)", () => {
    const r = parseThemeFile(text({ ...valid, glass: {} }));
    expect(r.ok).toBe(false);
  });
});

const v2 = { ...valid, format_version: 2 };
const ramp = ["#111111", "#222222", "#333333", "#444444", "#555555"];

describe("theme format 2", () => {
  it("accepts a plain version 2 file without any new group", () => {
    expect(parseThemeFile(text(v2)).ok).toBe(true);
  });

  it("accepts every optional group", () => {
    const r = parseThemeFile(
      text({
        ...v2,
        colors: { ...valid.colors, surface2: "#1c1f25", surface3: "#23272e" },
        heat: ramp,
        states: { done: "#00ff88" },
        font: { ...valid.font, display: "Fraunces, serif" },
        radius: { ...valid.radius, lg: 16 },
        glass: { blur: 30, tint: 0.5 },
        backdrop: { gradient: { stops: ["#102030", "#304050"], angle: 200 } },
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.heat).toHaveLength(5);
    expect(r.value.glass).toEqual({ blur: 30, saturate: 160, tint: 0.5, edge: 0.35, shadow: 0.35 });
    expect(r.value.backdrop?.gradient.angle).toBe(200);
  });

  it("an empty glass group turns glass on with every default", () => {
    const r = parseThemeFile(text({ ...v2, glass: {} }));
    expect(r.ok && r.value.glass).toEqual({
      blur: 24,
      saturate: 160,
      tint: 0.55,
      edge: 0.35,
      shadow: 0.35,
    });
  });

  it("defaults the backdrop angle", () => {
    const r = parseThemeFile(text({ ...v2, backdrop: { gradient: { stops: ["#000", "#fff"] } } }));
    expect(r.ok && r.value.backdrop?.gradient).toEqual({
      stops: ["#000000", "#ffffff"],
      angle: 135,
    });
  });

  it("rejects out-of-range and malformed values, naming the field", () => {
    const cases: [string, object][] = [
      ["glass.blur", { glass: { blur: 99 } }],
      ["glass.tint", { glass: { tint: 0.1 } }],
      ["glass.saturate", { glass: { saturate: 50 } }],
      ["heat", { heat: ramp.slice(0, 4) }],
      ["backdrop.gradient.stops", { backdrop: { gradient: { stops: ["#000"] } } }],
      [
        "backdrop.gradient.stops",
        { backdrop: { gradient: { stops: ["#1", "#2", "#3", "#4", "#5"] } } },
      ],
      ["radius.lg", { radius: { ...valid.radius, lg: 99 } }],
      ["states.done", { states: { done: "green" } }],
    ];
    for (const [field, patch] of cases) {
      const r = parseThemeFile(text({ ...v2, ...patch }));
      expect(r.ok, field).toBe(false);
    }
  });

  it("keeps the key ext refused until mods have their own theme schema", () => {
    expect(parseThemeFile(text({ ...v2, ext: { mod: {} } })).ok).toBe(false);
  });

  it("rejects an unknown glass key (typos are errors)", () => {
    expect(parseThemeFile(text({ ...v2, glass: { blurr: 10 } })).ok).toBe(false);
  });
});

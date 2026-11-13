import { beforeEach, describe, expect, it } from "vitest";
import { contrastRatio } from "../domain/color";
import type { KnownIds } from "../formats/layout";
import { createInMemoryUserSpace, type InMemoryUserSpace } from "../testing/in-memory-user-space";
import { ShellConfig, type ShellDefaults } from "./shell-config";

const colors = (over: Record<string, string> = {}) => ({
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
  ...over,
});
const lightColors = colors({
  bg: "#f6f7f9",
  surface: "#ffffff",
  text: "#16181d",
  muted: "#5b6270",
  accent: "#2f5fe0",
  focus: "#2f5fe0",
  success: "#1f8f5f",
  warn: "#8a5a00",
  danger: "#c93c3c",
});
const font = { ui: "system-ui", mono: "ui-monospace" };
const theme = (name: string, scheme: "light" | "dark", c: object) =>
  JSON.stringify({ format_version: 1, name, scheme, colors: c, font, radius: { sm: 4, md: 8 } });
const layout = (name: string, viewId = "lesson") =>
  JSON.stringify({
    format_version: 1,
    name,
    rail: ["home"],
    dock: ["xpRing"],
    root: { type: "view", id: viewId },
  });

const known: KnownIds = {
  views: new Set(["lesson", "editor"]),
  rail: new Set(["home"]),
  dock: new Set(["xpRing"]),
};

const defaults: ShellDefaults = {
  settings: "{}",
  themes: {
    "default-dark": theme("Default dark", "dark", colors()),
    "default-light": theme("Default light", "light", lightColors),
  },
  layouts: { study: layout("Study") },
};

let space: InMemoryUserSpace;
let shell: ShellConfig;

beforeEach(() => {
  space = createInMemoryUserSpace();
  shell = new ShellConfig({ userSpace: space, defaults, known });
});

describe("first run", () => {
  it("writes the shipped defaults to user space and loads them without issues", async () => {
    await shell.start("dark");
    expect(space.files.get("settings/settings")).toBe("{}");
    expect(space.files.has("theme/default-dark")).toBe(true);
    expect(space.files.has("layout/study")).toBe(true);
    expect(shell.state.ready).toBe(true);
    expect(shell.state.theme.name).toBe("default-dark");
    expect(shell.state.layoutName).toBe("study");
    expect(shell.state.issues).toEqual([]);
  });

  it("never overwrites a file the user already edited", async () => {
    space.files.set("settings/settings", JSON.stringify({ reduceMotion: "on" }));
    await shell.start("dark");
    expect(space.files.get("settings/settings")).toBe(JSON.stringify({ reduceMotion: "on" }));
    expect(shell.state.settings.reduceMotion).toBe("on");
  });
});

describe("theme choice", () => {
  it("follows the OS scheme when theme is 'system', and reacts to OS changes", async () => {
    await shell.start("dark");
    expect(shell.state.theme.scheme).toBe("dark");
    await shell.setOsScheme("light");
    expect(shell.state.theme.name).toBe("default-light");
    expect(shell.state.theme.scheme).toBe("light");
  });

  it("ignores the OS scheme when the user forces a theme", async () => {
    space.files.set("settings/settings", JSON.stringify({ theme: "light" }));
    await shell.start("dark");
    expect(shell.state.theme.name).toBe("default-light");
    await shell.setOsScheme("dark");
    expect(shell.state.theme.name).toBe("default-light");
  });

  it("updateSettings writes settings.json and the change flows back through the watcher", async () => {
    await shell.start("dark");
    await shell.updateSettings({ theme: "light" });
    expect(JSON.parse(space.files.get("settings/settings") ?? "{}")).toMatchObject({
      theme: "light",
    });
    expect(shell.state.theme.name).toBe("default-light");
  });

  it("updateSettings merges editor settings key by key and keeps the user's other keys", async () => {
    space.files.set(
      "settings/settings",
      JSON.stringify({ theme: "dark", editor: { animatedCaret: false } }),
    );
    await shell.start("dark");
    await shell.updateSettings({ editor: { vim: true } });
    expect(JSON.parse(space.files.get("settings/settings") ?? "{}")).toEqual({
      theme: "dark",
      editor: { animatedCaret: false, vim: true },
    });
    expect(shell.state.settings.editor).toEqual({ vim: true, animatedCaret: false });
  });
});

describe("live reload: edits apply, mistakes are contained", () => {
  it("applies a valid edit to the active theme file", async () => {
    await shell.start("dark");
    await space.edit(
      "theme",
      "default-dark",
      theme("Default dark", "dark", colors({ accent: "#ff8800" })),
    );
    expect(shell.state.theme.colors.accent).toBe("#ff8800");
    expect(shell.state.issues).toEqual([]);
  });

  it("keeps the last good theme on broken JSON, reports it, and recovers when fixed", async () => {
    await shell.start("dark");
    await space.edit("theme", "default-dark", "{ oops");
    expect(shell.state.theme.colors.accent).toBe("#5b8cff");
    expect(shell.state.issues).toHaveLength(1);
    expect(shell.state.issues[0]).toMatchObject({
      file: "themes/default-dark.json",
      severity: "error",
    });

    await space.edit(
      "theme",
      "default-dark",
      theme("Default dark", "dark", colors({ accent: "#ff8800" })),
    );
    expect(shell.state.theme.colors.accent).toBe("#ff8800");
    expect(shell.state.issues).toEqual([]);
  });

  it("keeps the last good layout when an edit references an unknown view", async () => {
    await shell.start("dark");
    await space.edit("layout", "study", layout("Study", "does-not-exist"));
    expect(shell.state.layout.root).toEqual({ type: "view", id: "lesson" });
    expect(shell.state.issues[0]?.message).toContain("does-not-exist");
  });

  it("falls back to the shipped default when a file is already broken at startup", async () => {
    space.files.set("theme/default-dark", "{ broken");
    await shell.start("dark");
    expect(shell.state.theme.name).toBe("default-dark");
    expect(shell.state.theme.colors.accent).toBe("#5b8cff");
    expect(shell.state.issues.some((i) => i.file === "themes/default-dark.json")).toBe(true);
  });

  it("reports a missing selected theme and keeps the current one", async () => {
    await shell.start("dark");
    await shell.updateSettings({ themes: { light: "default-light", dark: "gone" } });
    expect(shell.state.theme.name).toBe("default-dark");
    expect(shell.state.issues.some((i) => i.message.includes("gone"))).toBe(true);
  });
});

describe("accessibility clamp", () => {
  it("raises a low-contrast token to AA, keeps the user's file untouched, and warns", async () => {
    await shell.start("dark");
    const lowMuted = theme("Default dark", "dark", colors({ muted: "#2a2d33" }));
    await space.edit("theme", "default-dark", lowMuted);
    const { colors: applied } = shell.state.theme;
    expect(contrastRatio(applied.muted, applied.bg)).toBeGreaterThanOrEqual(4.5);
    expect(space.files.get("theme/default-dark")).toBe(lowMuted);
    const warning = shell.state.issues.find((i) => i.severity === "warning");
    expect(warning?.message).toContain("muted");
  });
});

const themeV2 = (extra: object, c: object = colors()) =>
  JSON.stringify({
    format_version: 2,
    name: "V2",
    scheme: "dark",
    colors: c,
    font,
    radius: { sm: 4, md: 8 },
    ...extra,
  });

describe("theme format 2 (ADR 0015)", () => {
  it("a version 1 theme loads with every new token at its derived default and no issues", async () => {
    await shell.start("dark");
    const t = shell.state.theme;
    expect(shell.state.issues).toEqual([]);
    expect(t.font.display).toBe(t.font.ui);
    expect(t.radius).toEqual({ sm: 4, md: 8, lg: 12 });
    expect(t.extras.glass).toBeNull();
    expect(t.extras.backdrop).toBeNull();
    expect(t.extras.heat).toHaveLength(5);
    expect(t.extras.states.done).toBe(t.colors.success);
  });

  it("a version 2 theme with glass and a backdrop loads, and the file is untouched", async () => {
    await shell.start("dark");
    const text = themeV2({
      glass: { blur: 28 },
      backdrop: { gradient: { stops: ["#10131a", "#1a2030"], angle: 120 } },
      font: { ...font, display: "Fraunces" },
      radius: { sm: 4, md: 8, lg: 20 },
    });
    await space.edit("theme", "default-dark", text);
    const t = shell.state.theme;
    expect(shell.state.issues).toEqual([]);
    expect(t.extras.glass).toMatchObject({ blur: 28, tint: 0.55, requestedTint: 0.55 });
    expect(t.extras.backdrop?.stops).toEqual(["#10131a", "#1a2030"]);
    expect(t.font.display).toBe("Fraunces");
    expect(t.radius.lg).toBe(20);
    expect(space.files.get("theme/default-dark")).toBe(text);
  });

  it("raises a glass tint that would wash out text and warns, naming glass.tint", async () => {
    await shell.start("dark");
    const text = themeV2({ glass: {}, backdrop: { gradient: { stops: ["#ffffff", "#fafaff"] } } });
    await space.edit("theme", "default-dark", text);
    const t = shell.state.theme;
    expect(t.extras.glass?.tint).toBeGreaterThan(0.55);
    const warning = shell.state.issues.find((i) => i.severity === "warning");
    expect(warning?.message).toContain("glass.tint");
    expect(space.files.get("theme/default-dark")).toBe(text);
  });

  it("shows glass warnings only while glass is not switched off", async () => {
    await shell.start("dark");
    const text = themeV2({ glass: {}, backdrop: { gradient: { stops: ["#ffffff", "#fafaff"] } } });
    await shell.updateSettings({ glass: "off" });
    await space.edit("theme", "default-dark", text);
    expect(shell.state.issues).toEqual([]); // the tint is still resolved, but nothing is shown
    await shell.updateSettings({ glass: "auto" });
    expect(shell.state.issues.some((i) => i.message.includes("glass.tint"))).toBe(true);
  });

  it("says so when a palette contradicts itself instead of claiming a fix", async () => {
    await shell.start("dark");
    // light text cannot be readable on the dark bg and on this light surface step at once
    await space.edit("theme", "default-dark", themeV2({}, colors({ surface2: "#d0d0d0" })));
    const messages = shell.state.issues.map((i) => i.message);
    expect(messages.some((m) => m.includes("cannot be fixed"))).toBe(true);
  });

  it("keeps muted text readable on a user-given surface step, and warns naming it", async () => {
    await shell.start("dark");
    // muted (#8a909c) is only about 3.2:1 on this lighter third step; it is raised, the file is not
    const text = themeV2({}, colors({ surface3: "#3a3f49" }));
    await space.edit("theme", "default-dark", text);
    const { colors: applied, extras } = shell.state.theme;
    expect(extras.surface3).toBe("#3a3f49");
    expect(contrastRatio(applied.muted, "#3a3f49")).toBeGreaterThanOrEqual(4.5);
    expect(shell.state.issues.find((i) => i.severity === "warning")?.message).toContain("surface3");
    expect(space.files.get("theme/default-dark")).toBe(text);
  });

  it("the glass setting defaults to auto, is read from settings.json and can be updated", async () => {
    await shell.start("dark");
    expect(shell.state.settings.glass).toBe("auto");
    await shell.updateSettings({ glass: "off" });
    expect(shell.state.settings.glass).toBe("off");
    expect(JSON.parse(space.files.get("settings/settings") ?? "{}")).toMatchObject({
      glass: "off",
    });
  });
});

describe("subscriptions", () => {
  it("notifies subscribers on change and stops after dispose", async () => {
    await shell.start("dark");
    let calls = 0;
    shell.subscribe(() => (calls += 1));
    await shell.setOsScheme("light");
    expect(calls).toBeGreaterThan(0);
    shell.dispose();
    const before = calls;
    await space.edit(
      "theme",
      "default-dark",
      theme("Default dark", "dark", colors({ accent: "#00ff00" })),
    );
    expect(calls).toBe(before);
  });
});

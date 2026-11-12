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

  it("never overwrites a file the owner already edited", async () => {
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

  it("ignores the OS scheme when the owner forces a theme", async () => {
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

  it("updateSettings merges editor settings key by key and keeps the owner's other keys", async () => {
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
  it("raises a low-contrast token to AA, keeps the owner's file untouched, and warns", async () => {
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

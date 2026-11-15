// @vitest-environment jsdom
import { app, testing } from "@questify/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { known } from "../shell/registry";
import { shippedDefaults } from "../userspace/defaults";
import { AdaptiveDegradation } from "../motion/adaptive-degradation";
import { bindDocument } from "./bind-document";

/** matchMedia whose answers a test can change and announce. */
function stubMedia(state: { transparency: boolean }) {
  const listeners = new Map<string, Set<() => void>>();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("reduced-transparency") ? state.transparency : false;
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => {
      (listeners.get(query) ?? listeners.set(query, new Set()).get(query))?.add(fn);
    },
    removeEventListener: (_: string, fn: () => void) => listeners.get(query)?.delete(fn),
  }));
  return {
    announce: () => {
      for (const set of listeners.values()) for (const fn of [...set]) fn();
    },
  };
}

const root = () => document.documentElement;
const prop = (name: string) => root().style.getPropertyValue(name);

const sampleGlassJson = JSON.stringify({
  format_version: 2,
  name: "sample-glass",
  scheme: "dark",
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
  font: { ui: "system-ui", mono: "monospace" },
  radius: { sm: 6, md: 10, lg: 16 },
  glass: { blur: 26, saturate: 145, tint: 0.65, edge: 0.45, shadow: 0.5 },
  backdrop: { gradient: { stops: ["#0b0e17", "#161c2b", "#0d131f"], angle: 135 } },
});

const testDefaults = {
  ...shippedDefaults,
  themes: {
    ...shippedDefaults.themes,
    "sample-glass": sampleGlassJson,
  },
};

let state: { transparency: boolean };
let shell: app.ShellConfig;
let space: testing.InMemoryUserSpace;
let stop: () => void;

beforeEach(async () => {
  state = { transparency: false };
  space = testing.createInMemoryUserSpace();
  shell = new app.ShellConfig({ userSpace: space, defaults: testDefaults, known });
  await shell.start("dark");
});
afterEach(() => {
  stop();
  shell.dispose();
  root().removeAttribute("style");
  root().removeAttribute("data-glass");
  vi.unstubAllGlobals();
});

async function useTheme(name: string) {
  await shell.updateSettings({ themes: { light: name, dark: name } });
}

describe("bindDocument: flat theme", () => {
  it("sets the new tokens, turns glass off and leaves no glass variables", () => {
    stubMedia(state);
    stop = bindDocument(shell);
    expect(root().dataset["glass"]).toBe("off");
    expect(prop("--color-surface2")).not.toBe("");
    expect(prop("--heat-4")).toBe("#5b8cff");
    expect(prop("--glass-bg")).toBe("");
    expect(prop("--backdrop")).toBe("");
  });
});

describe("bindDocument: liquid glass", () => {
  it("switches glass on for a glass theme and paints the backdrop", async () => {
    stubMedia(state);
    stop = bindDocument(shell);
    await useTheme("sample-glass");
    expect(root().dataset["glass"]).toBe("on");
    expect(prop("--glass-blur")).toBe("26px");
    expect(prop("--backdrop")).toContain("linear-gradient(135deg");
  });

  it("the glass setting turns it off and back on live", async () => {
    stubMedia(state);
    stop = bindDocument(shell);
    await useTheme("sample-glass");
    await shell.updateSettings({ glass: "off" });
    expect(root().dataset["glass"]).toBe("off");
    expect(prop("--glass-bg")).toBe("");
    expect(prop("--backdrop")).toContain("linear-gradient"); // the backdrop is not glass
    await shell.updateSettings({ glass: "auto" });
    expect(root().dataset["glass"]).toBe("on");
    expect(prop("--glass-bg")).not.toBe("");
  });

  it("the OS reduced-transparency preference turns glass off live, and back on", async () => {
    const media = stubMedia(state);
    stop = bindDocument(shell);
    await useTheme("sample-glass");
    expect(root().dataset["glass"]).toBe("on");
    state.transparency = true;
    media.announce();
    expect(root().dataset["glass"]).toBe("off");
    state.transparency = false;
    media.announce();
    expect(root().dataset["glass"]).toBe("on");
  });

  it("adaptive degradation disables liquid glass live when degrading to tier 1", async () => {
    stubMedia(state);
    const degradation = new AdaptiveDegradation({
      getItem: () => null,
      setItem: () => {},
    });
    stop = bindDocument(shell, degradation);
    await useTheme("sample-glass");
    expect(root().dataset["glass"]).toBe("on");

    // Degrading to tier 1 turns liquid glass off
    degradation.setTier(1);
    expect(root().dataset["glass"]).toBe("off");
    expect(prop("--glass-bg")).toBe("");

    // Resetting degradation restores liquid glass
    degradation.reset();
    expect(root().dataset["glass"]).toBe("on");
    expect(prop("--glass-bg")).not.toBe("");
  });

  it("going back to a flat theme removes every glass variable and the backdrop", async () => {
    stubMedia(state);
    stop = bindDocument(shell);
    await useTheme("sample-glass");
    await useTheme("default-dark");
    expect(root().dataset["glass"]).toBe("off");
    for (const name of [
      "--glass-bg",
      "--glass-blur",
      "--glass-edge",
      "--glass-shadow",
      "--backdrop",
    ]) {
      expect(prop(name)).toBe("");
    }
  });
});

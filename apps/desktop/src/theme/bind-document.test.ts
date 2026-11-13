// @vitest-environment jsdom
import { app, testing } from "@questify/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { known } from "../shell/registry";
import { shippedDefaults } from "../userspace/defaults";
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

let state: { transparency: boolean };
let shell: app.ShellConfig;
let space: testing.InMemoryUserSpace;
let stop: () => void;

beforeEach(async () => {
  state = { transparency: false };
  space = testing.createInMemoryUserSpace();
  shell = new app.ShellConfig({ userSpace: space, defaults: shippedDefaults, known });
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
    await useTheme("glass-dark");
    expect(root().dataset["glass"]).toBe("on");
    expect(prop("--glass-blur")).toBe("26px");
    expect(prop("--backdrop")).toContain("linear-gradient(135deg");
  });

  it("the glass setting turns it off and back on live", async () => {
    stubMedia(state);
    stop = bindDocument(shell);
    await useTheme("glass-dark");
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
    await useTheme("glass-dark");
    expect(root().dataset["glass"]).toBe("on");
    state.transparency = true;
    media.announce();
    expect(root().dataset["glass"]).toBe("off");
    state.transparency = false;
    media.announce();
    expect(root().dataset["glass"]).toBe("on");
  });

  it("going back to a flat theme removes every glass variable and the backdrop", async () => {
    stubMedia(state);
    stop = bindDocument(shell);
    await useTheme("glass-dark");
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

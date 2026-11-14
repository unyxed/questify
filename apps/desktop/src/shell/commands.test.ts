import type { app } from "@questify/core";
import { describe, expect, it } from "vitest";
import { buildCommands } from "./commands";

function setup() {
  const patches: app.SettingsPatch[] = [];
  const visited: string[] = [];
  let reloads = 0;
  const commands = buildCommands({
    updateSettings: (patch) => {
      patches.push(patch);
      return Promise.resolve();
    },
    goTo: (screen) => {
      visited.push(screen);
    },
    reloadLibrary: () => {
      reloads += 1;
    },
  });
  const run = async (id: string) => {
    const command = commands.find((c) => c.id === id);
    if (!command) throw new Error(`no command ${id}`);
    await command.run();
  };
  return { commands, patches, visited, reloads: () => reloads, run };
}

describe("buildCommands", () => {
  it("has unique ids", () => {
    const { commands } = setup();
    expect(new Set(commands.map((c) => c.id)).size).toBe(commands.length);
  });

  it("changes the theme setting", async () => {
    const { patches, run } = setup();
    await run("theme.light");
    await run("theme.dark");
    await run("theme.system");
    expect(patches).toEqual([{ theme: "light" }, { theme: "dark" }, { theme: "system" }]);
  });

  it("changes the editor settings one key at a time", async () => {
    const { patches, run } = setup();
    await run("editor.vim.on");
    await run("editor.caret.off");
    expect(patches).toEqual([{ editor: { vim: true } }, { editor: { animatedCaret: false } }]);
  });

  it("switches between the default look and liquid glass, and the glass setting", async () => {
    const { patches, run } = setup();
    await run("theme.glass");
    await run("theme.default");
    await run("glass.off");
    await run("glass.auto");
    expect(patches).toEqual([
      { themes: { light: "glass-light", dark: "glass-dark" } },
      { themes: { light: "default-light", dark: "default-dark" } },
      { glass: "off" },
      { glass: "auto" },
    ]);
  });

  it("switches to the studio theme with its portrait", async () => {
    const { patches, run } = setup();
    await run("theme.studio");
    expect(patches).toEqual([
      { theme: "dark", themes: { light: "default-light", dark: "studio-dark" } },
    ]);
  });

  it("switches layouts by name", async () => {
    const { patches, run } = setup();
    await run("layout.focus");
    expect(patches).toEqual([{ layout: "focus" }]);
  });

  it("changes the reduce-motion setting", async () => {
    const { patches, run } = setup();
    await run("motion.on");
    await run("motion.off");
    await run("motion.system");
    expect(patches).toEqual([
      { reduceMotion: "on" },
      { reduceMotion: "off" },
      { reduceMotion: "system" },
    ]);
  });
});

describe("navigation commands", () => {
  it("has a 'Go to' command for every screen on the rail", async () => {
    const { commands, visited, run } = setup();
    for (const id of ["home", "quest", "map", "tree", "library", "stats", "settings"]) {
      expect(commands.some((c) => c.id === `go.${id}`)).toBe(true);
      await run(`go.${id}`);
    }
    expect(visited).toEqual(["home", "quest", "map", "tree", "library", "stats", "settings"]);
  });

  it("reloads the library", async () => {
    const { run, reloads } = setup();
    await run("library.reload");
    expect(reloads()).toBe(1);
  });
});

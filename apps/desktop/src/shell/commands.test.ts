import type { app } from "@questify/core";
import { describe, expect, it } from "vitest";
import { buildCommands } from "./commands";

function setup() {
  const patches: app.SettingsPatch[] = [];
  const commands = buildCommands({
    updateSettings: (patch) => {
      patches.push(patch);
      return Promise.resolve();
    },
  });
  const run = async (id: string) => {
    const command = commands.find((c) => c.id === id);
    if (!command) throw new Error(`no command ${id}`);
    await command.run();
  };
  return { commands, patches, run };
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

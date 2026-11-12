import type { app } from "@questify/core";
import { SHIPPED_LAYOUTS } from "../userspace/defaults";

export interface CommandDef {
  readonly id: string;
  readonly group: string;
  readonly title: string;
  readonly keywords: readonly string[];
  readonly run: () => Promise<void>;
}

export interface CommandContext {
  readonly updateSettings: (patch: app.SettingsPatch) => Promise<void>;
}

/** Commands shown in the command bar (Ctrl+K). Every one is a settings change: files stay the truth. */
export function buildCommands(ctx: CommandContext): CommandDef[] {
  const set = (patch: app.SettingsPatch) => () => ctx.updateSettings(patch);
  return [
    {
      id: "theme.system",
      group: "Theme",
      title: "Theme: follow system",
      keywords: ["auto", "os"],
      run: set({ theme: "system" }),
    },
    {
      id: "theme.light",
      group: "Theme",
      title: "Theme: light",
      keywords: ["bright", "day"],
      run: set({ theme: "light" }),
    },
    {
      id: "theme.dark",
      group: "Theme",
      title: "Theme: dark",
      keywords: ["night"],
      run: set({ theme: "dark" }),
    },
    ...SHIPPED_LAYOUTS.map((l) => ({
      id: `layout.${l.name}`,
      group: "Layout",
      title: `Layout: ${l.title}`,
      keywords: ["panes", "workspace"],
      run: set({ layout: l.name }),
    })),
    {
      id: "motion.system",
      group: "Motion",
      title: "Motion: follow system",
      keywords: ["animation", "reduce"],
      run: set({ reduceMotion: "system" }),
    },
    {
      id: "motion.on",
      group: "Motion",
      title: "Motion: reduce",
      keywords: ["animation", "calm"],
      run: set({ reduceMotion: "on" }),
    },
    {
      id: "motion.off",
      group: "Motion",
      title: "Motion: full",
      keywords: ["animation"],
      run: set({ reduceMotion: "off" }),
    },
  ];
}

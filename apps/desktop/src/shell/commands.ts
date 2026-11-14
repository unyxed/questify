import type { app } from "@questify/core";
import { SHIPPED_LAYOUTS } from "../userspace/defaults";
import { SCREEN_IDS, type ScreenId } from "./navigation";
import { RAIL } from "./registry";

export interface CommandDef {
  readonly id: string;
  readonly group: string;
  readonly title: string;
  readonly keywords: readonly string[];
  readonly run: () => Promise<void>;
}

export interface CommandContext {
  readonly updateSettings: (patch: app.SettingsPatch) => Promise<void>;
  readonly goTo: (screen: ScreenId) => void;
  readonly reloadLibrary: () => void;
}

/**
 * Commands shown in the command bar (Ctrl+K): go to a screen, reload the library, and settings
 * changes (which write settings.json: files stay the truth).
 */
export function buildCommands(ctx: CommandContext): CommandDef[] {
  const set = (patch: app.SettingsPatch) => () => ctx.updateSettings(patch);
  const goTo: CommandDef[] = SCREEN_IDS.map((id) => ({
    id: `go.${id}`,
    group: "Go to",
    title: `Go to ${RAIL[id]?.label ?? id}`,
    keywords: [id, "open", "screen"],
    run: () => {
      ctx.goTo(id);
      return Promise.resolve();
    },
  }));
  return [
    ...goTo,
    {
      id: "library.reload",
      group: "Library",
      title: "Library: reload courses",
      keywords: ["refresh", "rescan", "courses"],
      run: () => {
        ctx.reloadLibrary();
        return Promise.resolve();
      },
    },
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
    {
      id: "theme.glass",
      group: "Theme",
      title: "Theme: liquid glass",
      keywords: ["glass", "blur", "translucent", "frosted"],
      run: set({ themes: { light: "glass-light", dark: "glass-dark" } }),
    },
    {
      id: "theme.studio",
      group: "Theme",
      title: "Theme: studio (portrait)",
      keywords: ["portrait", "art", "image", "picture"],
      // studio is a dark-only theme: pin the mode so it shows even when the mode was light or system-light.
      run: set({ theme: "dark", themes: { light: "default-light", dark: "studio-dark" } }),
    },
    {
      id: "theme.default",
      group: "Theme",
      title: "Theme: default look",
      keywords: ["flat", "reset", "original"],
      run: set({ themes: { light: "default-light", dark: "default-dark" } }),
    },
    {
      id: "glass.auto",
      group: "Theme",
      title: "Glass: follow the theme",
      keywords: ["blur", "translucent", "transparency"],
      run: set({ glass: "auto" }),
    },
    {
      id: "glass.off",
      group: "Theme",
      title: "Glass: off (flat surfaces)",
      keywords: ["blur", "translucent", "transparency", "performance"],
      run: set({ glass: "off" }),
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
    {
      id: "editor.vim.on",
      group: "Editor",
      title: "Editor: Vim mode on",
      keywords: ["vim", "keys", "modal"],
      run: set({ editor: { vim: true } }),
    },
    {
      id: "editor.vim.off",
      group: "Editor",
      title: "Editor: Vim mode off",
      keywords: ["vim", "keys", "modal"],
      run: set({ editor: { vim: false } }),
    },
    {
      id: "editor.caret.on",
      group: "Editor",
      title: "Editor: animated caret on",
      keywords: ["cursor", "smooth", "animation"],
      run: set({ editor: { animatedCaret: true } }),
    },
    {
      id: "editor.caret.off",
      group: "Editor",
      title: "Editor: animated caret off",
      keywords: ["cursor", "smooth", "animation"],
      run: set({ editor: { animatedCaret: false } }),
    },
  ];
}

/** The screens the rail can open (ids match `layout.rail` and `registry.RAIL`). */
export type ScreenId = "home" | "quest" | "map" | "tree" | "library" | "stats" | "settings";

export const SCREEN_IDS: readonly ScreenId[] = [
  "home",
  "quest",
  "map",
  "tree",
  "library",
  "stats",
  "settings",
];

export function isScreenId(id: string): id is ScreenId {
  return (SCREEN_IDS as readonly string[]).includes(id);
}

/** The lesson the Quest screen shows. */
export interface OpenLesson {
  readonly course: string;
  readonly lesson: string;
}

/** What a not-yet-built screen says about itself. */
export const COMING_SOON: Readonly<Record<string, { blurb: string; arrives: string }>> = {
  home: { blurb: "Today at a glance: XP, streak and the quest to continue.", arrives: "M3.4" },
  map: { blurb: "Your roadmap as a place you move through.", arrives: "M6" },
  tree: { blurb: "The skills you are building, as a tree.", arrives: "M9" },
  stats: { blurb: "Totals, streaks and where you are weakest.", arrives: "M4.2" },
  settings: { blurb: "Provider, editor, theme and folders.", arrives: "M5.6" },
};

export interface ShortcutContext {
  /** True when the key press belongs to a text field. */
  readonly typing: boolean;
  readonly commandsOpen: boolean;
  readonly screen: ScreenId;
  /** The rail destinations in order, from the layout (Ctrl+1 is the first). */
  readonly rail: readonly string[];
}

export type Shortcut =
  { readonly type: "commands" } | { readonly type: "goto"; readonly screen: ScreenId };

export interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

/**
 * What a key press does at the shell level, or null when it is not a shell shortcut. Pure, so the
 * rules (never while typing, never with the command bar open, Caps-Lock safe) are testable.
 */
export function resolveShortcut(event: KeyLike, ctx: ShortcutContext): Shortcut | null {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (mod && key === "k") return { type: "commands" };
  if (ctx.commandsOpen) return null;
  if (mod && /^[1-9]$/.test(event.key)) {
    const id = ctx.rail[Number(event.key) - 1];
    return id !== undefined && isScreenId(id) ? { type: "goto", screen: id } : null;
  }
  if (mod || event.altKey || ctx.typing) return null;
  if (key === "l" && ctx.screen !== "library") return { type: "goto", screen: "library" };
  if (event.key === "Escape" && ctx.screen === "quest") return { type: "goto", screen: "library" };
  return null;
}

import { describe, expect, it } from "vitest";
import { resolveShortcut, type ShortcutContext } from "./navigation";

const rail = ["home", "quest", "map", "tree", "library", "stats", "settings"];
const ctx = (over: Partial<ShortcutContext> = {}): ShortcutContext => ({
  typing: false,
  commandsOpen: false,
  screen: "library",
  rail,
  ...over,
});
const key = (k: string, mods: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

describe("resolveShortcut", () => {
  it("Ctrl+K and Cmd+K toggle the command bar, even while typing or with it open", () => {
    expect(resolveShortcut(key("k", { ctrlKey: true }), ctx())).toEqual({ type: "commands" });
    expect(resolveShortcut(key("K", { metaKey: true }), ctx({ typing: true }))).toEqual({
      type: "commands",
    });
    expect(resolveShortcut(key("k", { ctrlKey: true }), ctx({ commandsOpen: true }))).toEqual({
      type: "commands",
    });
  });

  it("does nothing else while the command bar is open", () => {
    expect(resolveShortcut(key("l"), ctx({ commandsOpen: true, screen: "quest" }))).toBeNull();
    expect(resolveShortcut(key("1", { ctrlKey: true }), ctx({ commandsOpen: true }))).toBeNull();
  });

  it("Ctrl+1..7 go to the rail destinations in order, and unknown numbers do nothing", () => {
    expect(resolveShortcut(key("1", { ctrlKey: true }), ctx())).toEqual({
      type: "goto",
      screen: "home",
    });
    expect(resolveShortcut(key("5", { ctrlKey: true }), ctx())).toEqual({
      type: "goto",
      screen: "library",
    });
    expect(resolveShortcut(key("7", { ctrlKey: true }), ctx())).toEqual({
      type: "goto",
      screen: "settings",
    });
    expect(resolveShortcut(key("9", { ctrlKey: true }), ctx())).toBeNull();
    expect(resolveShortcut(key("0", { ctrlKey: true }), ctx())).toBeNull();
  });

  it("L goes to the Library from any other screen, in either case (Caps Lock)", () => {
    expect(resolveShortcut(key("l"), ctx({ screen: "quest" }))).toEqual({
      type: "goto",
      screen: "library",
    });
    expect(resolveShortcut(key("L"), ctx({ screen: "stats" }))).toEqual({
      type: "goto",
      screen: "library",
    });
    expect(resolveShortcut(key("l"), ctx({ screen: "library" }))).toBeNull();
  });

  it("Escape leaves the quest for the Library, and only there", () => {
    expect(resolveShortcut(key("Escape"), ctx({ screen: "quest" }))).toEqual({
      type: "goto",
      screen: "library",
    });
    expect(resolveShortcut(key("Escape"), ctx({ screen: "library" }))).toBeNull();
  });

  it("plain-letter shortcuts are ignored while typing and with Alt held", () => {
    expect(resolveShortcut(key("l"), ctx({ screen: "quest", typing: true }))).toBeNull();
    expect(resolveShortcut(key("Escape"), ctx({ screen: "quest", typing: true }))).toBeNull();
    expect(resolveShortcut(key("l", { altKey: true }), ctx({ screen: "quest" }))).toBeNull();
  });

  it("Ctrl+L is not the plain L shortcut", () => {
    expect(resolveShortcut(key("l", { ctrlKey: true }), ctx({ screen: "quest" }))).toBeNull();
  });
});

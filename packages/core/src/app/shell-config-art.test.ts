import { beforeEach, describe, expect, it } from "vitest";
import { contrastRatio, mixHex } from "../domain/color";
import type { KnownIds } from "../formats/layout";
import { asciiBytes, pngBytes } from "../testing/image-fixtures";
import { createInMemoryUserSpace, type InMemoryUserSpace } from "../testing/in-memory-user-space";
import { ShellConfig, type ShellDefaults } from "./shell-config";

const colors = {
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
};
const base = {
  format_version: 2,
  name: "Art",
  scheme: "dark",
  colors,
  font: { ui: "system-ui", mono: "ui-monospace" },
  radius: { sm: 4, md: 8 },
};
const themeText = (art?: unknown) => JSON.stringify({ ...base, ...(art ? { art } : {}) });
const layout = JSON.stringify({
  format_version: 1,
  name: "Study",
  rail: ["home"],
  dock: ["xpRing"],
  root: { type: "view", id: "lesson" },
});
const known: KnownIds = {
  views: new Set(["lesson"]),
  rail: new Set(["home"]),
  dock: new Set(["xpRing"]),
};
const defaults: ShellDefaults = {
  settings: JSON.stringify({ themes: { dark: "fox", light: "default-light" } }),
  themes: {
    "default-dark": themeText(),
    "default-light": JSON.stringify({ ...base, scheme: "light", name: "L" }),
  },
  layouts: { study: layout },
};

const portrait = { file: "fox.png", alt: "A fox reading a book" };
let space: InMemoryUserSpace;
let shell: ShellConfig;

beforeEach(() => {
  space = createInMemoryUserSpace();
  shell = new ShellConfig({ userSpace: space, defaults, known });
});

describe("theme art in ShellConfig", () => {
  it("has no art for a theme without slots", async () => {
    await shell.start("dark");
    expect(shell.state.art).toEqual({});
  });

  it("resolves loaded slots with bytes, alt text and an effective scrim", async () => {
    const png = pngBytes(8, 8);
    space.files.set(
      "theme/fox",
      themeText({ portrait, card: { file: "c.png", alt: "Card", scrim: 1 } }),
    );
    space.assets.set("fox/fox.png", png);
    space.assets.set("fox/c.png", pngBytes(2, 2));
    await shell.start("dark");
    expect(shell.state.theme.name).toBe("fox");
    expect(shell.state.issues).toEqual([]);
    const slot = shell.state.art.portrait;
    expect(slot).toMatchObject({ file: "fox.png", alt: "A fox reading a book" });
    expect(slot?.bytes).toEqual(png);
    expect(shell.state.art.card?.scrim).toBe(1);
    expect(shell.state.art.background).toBeUndefined();
    // The default scrim keeps text readable over white and black art.
    const t = shell.state.theme.colors;
    for (const art of ["#ffffff", "#000000"]) {
      const effective = mixHex(art, t.surface, slot?.scrim ?? 0);
      expect(contrastRatio(t.text, effective)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("raises a too-low scrim and warns, naming the slot", async () => {
    space.files.set("theme/fox", themeText({ portrait: { ...portrait, scrim: 0.05 } }));
    space.assets.set("fox/fox.png", pngBytes(8, 8));
    await shell.start("dark");
    expect(shell.state.art.portrait?.scrim).toBeGreaterThan(0.05);
    const warning = shell.state.issues.find((i) => i.severity === "warning");
    expect(warning?.file).toBe("themes/fox/assets/fox.png");
    expect(warning?.message).toMatch(/portrait scrim/);
  });

  it("leaves a slot empty with an issue naming the file when the image is missing", async () => {
    space.files.set("theme/fox", themeText({ portrait, card: { file: "c.png", alt: "Card" } }));
    space.assets.set("fox/c.png", pngBytes(2, 2));
    await shell.start("dark");
    expect(shell.state.art.portrait).toBeUndefined();
    expect(shell.state.art.card).toBeDefined();
    expect(shell.state.theme.name).toBe("fox");
    expect(shell.state.issues).toHaveLength(1);
    expect(shell.state.issues[0]).toMatchObject({
      file: "themes/fox/assets/fox.png",
      severity: "error",
    });
    expect(shell.state.issues[0]?.message).toContain("fox.png");
  });

  it("leaves a slot empty with a plain message when the image is refused", async () => {
    space.files.set("theme/fox", themeText({ portrait }));
    space.assets.set("fox/fox.png", asciiBytes("<svg></svg>"));
    await shell.start("dark");
    expect(shell.state.art.portrait).toBeUndefined();
    expect(shell.state.issues[0]?.message).toMatch(/fox\.png.*not a PNG, JPEG or WebP/);
    expect(shell.state.issues[0]?.message).not.toMatch(/Error|at /);
  });

  it("recovers when the image is fixed, and keeps the last good art when the theme breaks", async () => {
    space.files.set("theme/fox", themeText({ portrait }));
    await shell.start("dark");
    expect(shell.state.art.portrait).toBeUndefined();
    space.assets.set("fox/fox.png", pngBytes(8, 8));
    await space.edit("theme", "fox", themeText({ portrait }));
    expect(shell.state.art.portrait).toBeDefined();
    expect(shell.state.issues).toEqual([]);
    await space.edit("theme", "fox", "{ broken");
    expect(shell.state.art.portrait).toBeDefined();
    expect(shell.state.issues.length).toBeGreaterThan(0);
  });
});

describe("theme art reuse", () => {
  it("keeps the same slot and bytes across a settings-only reload, refreshes after a theme event", async () => {
    space.files.set("theme/fox", themeText({ portrait }));
    space.assets.set("fox/fox.png", pngBytes(8, 8));
    await shell.start("dark");
    const first = shell.state.art.portrait;
    expect(first).toBeDefined();
    let reads = 0;
    const read = space.readAsset.bind(space);
    space.readAsset = (t, f) => {
      reads++;
      return read(t, f);
    };
    await shell.updateSettings({ reduceMotion: "on" });
    expect(shell.state.art.portrait).toBe(first);
    expect(shell.state.art.portrait?.bytes).toBe(first?.bytes);
    expect(reads).toBe(0);
    const fresh = pngBytes(4, 4);
    space.assets.set("fox/fox.png", fresh);
    await space.edit("theme", "fox", themeText({ portrait }));
    expect(shell.state.art.portrait?.bytes).not.toBe(first?.bytes);
    expect(shell.state.art.portrait?.bytes).toEqual(fresh);
    expect(reads).toBe(1);
  });
});

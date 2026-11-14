/**
 * Contract for UserSpace.readAsset (ADR 0016 points 3 and 4). The Rust host mirrors these cases
 * (same names, same hostile inputs) against a real temp directory; the in-memory fake runs them here.
 * "refused" means the call fails with ThemeAssetRefusedError; "null" means the file is simply absent.
 */
import { describe, expect, it } from "vitest";
import { ThemeAssetRefusedError, type ThemeAssetRefusalReason } from "../domain";
import { asciiBytes, jpegBytes, pngBytes, webpBytes } from "./image-fixtures";
import { createInMemoryUserSpace } from "./in-memory-user-space";

const MB2 = 2 * 1024 * 1024;
const junk = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);

/** Request-name cases: the file does not need to exist, the name alone is refused. */
const hostileNames: readonly [string, string][] = [
  ["parent traversal", "../theme.json"],
  ["nested traversal", "a/../../b.png"],
  ["double dots in name", "a..png"],
  ["unix absolute", "/etc/passwd"],
  ["windows absolute", "C:\\Windows\\win.png"],
  ["drive relative", "C:a.png"],
  ["backslash", "sub\\a.png"],
  ["forward slash", "sub/a.png"],
  ["unc path", "\\\\server\\share\\a.png"],
  ["device CON", "CON.png"],
  ["device nul lowercase", "nul.png"],
  ["device COM1", "com1.webp"],
  ["device LPT9", "LPT9.jpg"],
  ["device AUX no suffix", "aux"],
  ["wrong extension gif", "a.gif"],
  ["wrong extension svg", "a.svg"],
  ["wrong extension json", "theme.json"],
  ["no extension", "portrait"],
  ["empty", ""],
  ["trailing space", "a.png "],
  ["leading dot", ".a.png"],
  ["too long", `${"a".repeat(64)}.png`],
  ["nul byte", "a\0.png"],
];

function seeded(files: Record<string, Uint8Array>) {
  const space = createInMemoryUserSpace();
  for (const [key, bytes] of Object.entries(files)) space.assets.set(key, bytes);
  return space;
}

async function refusal(run: Promise<unknown>): Promise<ThemeAssetRefusalReason | "no error"> {
  try {
    await run;
    return "no error";
  } catch (e) {
    if (e instanceof ThemeAssetRefusedError) return e.reason;
    throw e;
  }
}

describe("UserSpace.readAsset contract: in-memory", () => {
  it("returns the bytes of a good png, jpeg and webp", async () => {
    const png = pngBytes(8, 8);
    const space = seeded({
      "t/a.png": png,
      "t/b.jpg": jpegBytes(8, 8),
      "t/c.webp": webpBytes(8, 8),
    });
    expect(await space.readAsset("t", "a.png")).toEqual(png);
    expect(await space.readAsset("t", "b.jpg")).not.toBeNull();
    expect(await space.readAsset("t", "c.webp")).not.toBeNull();
  });

  it("returns null for a missing file and for a theme without a folder", async () => {
    const space = seeded({ "t/a.png": pngBytes(1, 1) });
    expect(await space.readAsset("t", "missing.png")).toBeNull();
    expect(await space.readAsset("nofolder", "a.png")).toBeNull();
  });

  it.each(hostileNames)("refuses a hostile file name: %s", async (_label, name) => {
    const space = seeded({ "t/a.png": pngBytes(1, 1) });
    expect(await refusal(space.readAsset("t", name))).toBe("bad-name");
  });

  it.each([
    ["traversal", ".."],
    ["slash", "a/b"],
    ["backslash", "a\\b"],
    ["absolute", "/tmp"],
    ["device", "con"],
    ["empty", ""],
  ])("refuses a hostile theme name: %s", async (_label, theme) => {
    const space = seeded({});
    expect(await refusal(space.readAsset(theme, "a.png"))).toBe("bad-name");
  });

  it("refuses a file over 2 MB but serves one of exactly 2 MB", async () => {
    const space = seeded({
      "t/big.png": pngBytes(10, 10, MB2 + 1),
      "t/ok.png": pngBytes(10, 10, MB2),
    });
    expect(await refusal(space.readAsset("t", "big.png"))).toBe("too-large");
    expect(await space.readAsset("t", "ok.png")).not.toBeNull();
  });

  it("refuses wrong magic bytes whatever the extension says", async () => {
    const space = seeded({
      "t/text.png": asciiBytes("this is not an image at all"),
      "t/svg.png": asciiBytes("<svg xmlns='http://www.w3.org/2000/svg'></svg>"),
      "t/short.png": new Uint8Array([0x89, 0x50]),
      "t/zeros.webp": new Uint8Array(64),
      "t/junk.jpg": junk,
    });
    for (const f of ["text.png", "svg.png", "short.png", "zeros.webp", "junk.jpg"]) {
      expect(await refusal(space.readAsset("t", f)), f).toBe("wrong-type");
    }
  });

  it("refuses content that does not match the extension family", async () => {
    const space = seeded({
      "t/a.jpg": pngBytes(4, 4),
      "t/b.png": jpegBytes(4, 4),
      "t/c.webp": pngBytes(4, 4),
      "t/d.jpeg": webpBytes(4, 4),
      "t/ok.jpeg": jpegBytes(4, 4),
      "t/UP.PNG": pngBytes(4, 4),
    });
    for (const f of ["a.jpg", "b.png", "c.webp", "d.jpeg"]) {
      expect(await refusal(space.readAsset("t", f)), f).toBe("wrong-type");
    }
    expect(await space.readAsset("t", "ok.jpeg")).not.toBeNull();
    expect(await space.readAsset("t", "UP.PNG")).not.toBeNull();
  });

  it("refuses an image over 4096 px on a side", async () => {
    const space = seeded({ "t/wide.png": pngBytes(4097, 10), "t/ok.png": pngBytes(4096, 4096) });
    expect(await refusal(space.readAsset("t", "wide.png"))).toBe("too-big-dimensions");
    expect(await space.readAsset("t", "ok.png")).not.toBeNull();
  });

  it("serves a folder of 16 files and refuses one of 17", async () => {
    const sixteen: Record<string, Uint8Array> = {};
    for (let i = 0; i < 16; i++) sixteen[`t/f${String(i)}.png`] = pngBytes(1, 1);
    const space = seeded(sixteen);
    expect(await space.readAsset("t", "f0.png")).not.toBeNull();
    space.assets.set("t/f16.png", pngBytes(1, 1));
    expect(await refusal(space.readAsset("t", "f0.png"))).toBe("too-many-files");
    expect(await space.readAsset("t", "missing.png")).toBeNull();
  });

  it("counts files per theme folder", async () => {
    const files: Record<string, Uint8Array> = { "other/a.png": pngBytes(1, 1) };
    for (let i = 0; i < 16; i++) files[`t/f${String(i)}.png`] = pngBytes(1, 1);
    expect(await seeded(files).readAsset("other", "a.png")).not.toBeNull();
  });
});

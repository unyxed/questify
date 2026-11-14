/**
 * Theme asset rules (ADR 0016 points 3 and 4). Pure: the host command, the in-memory fake and the
 * theme format all use these, so a hostile file name or file is refused the same way everywhere.
 */

export const THEME_ASSET_MAX_BYTES = 2 * 1024 * 1024;
export const THEME_ASSET_MAX_FILES = 16;
export const THEME_ASSET_MAX_SIDE = 4096;

/** What an asset may be: raster images only, decided by magic bytes, never by extension. */
export type ThemeAssetKind = "png" | "jpeg" | "webp";
export type ThemeAssetRefusalReason =
  "bad-name" | "too-large" | "too-many-files" | "wrong-type" | "too-big-dimensions";

const PLAIN_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp"]);
const DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function plainNameProblem(name: string): string | null {
  if (!PLAIN_NAME.test(name)) return "must be a plain name of letters, digits, '_', '.' and '-'";
  if (name.includes("..")) return "must not contain '..'";
  if (DEVICE.test(name.split(".")[0] ?? "")) return "is a reserved system name";
  return null;
}

/** Why a theme folder name is not a plain name, or null when it is fine. */
export function themeFolderNameProblem(name: string): string | null {
  return plainNameProblem(name);
}

/** Why an asset file name is refused (never a path; allowed extension only), or null when fine. */
export function themeAssetNameProblem(file: string): string | null {
  const problem = plainNameProblem(file);
  if (problem !== null) return problem;
  const dot = file.lastIndexOf(".");
  const ext = dot < 0 ? "" : file.slice(dot + 1).toLowerCase();
  return EXTENSIONS.has(ext) ? null : "must end in .png, .jpg, .jpeg or .webp";
}

export interface ImageInfo {
  readonly type: ThemeAssetKind;
  /** Null when the header was too short to tell. */
  readonly width: number | null;
  readonly height: number | null;
}

const at = (b: Uint8Array, i: number) => b[i] ?? 0;
const u16be = (b: Uint8Array, i: number) => (at(b, i) << 8) | at(b, i + 1);
const u16le = (b: Uint8Array, i: number) => at(b, i) | (at(b, i + 1) << 8);
const u24le = (b: Uint8Array, i: number) => u16le(b, i) | (at(b, i + 2) << 16);
const u32le = (b: Uint8Array, i: number) => (u24le(b, i) | (at(b, i + 3) << 24)) >>> 0;
const u32be = (b: Uint8Array, i: number) => ((u16be(b, i) << 16) | u16be(b, i + 2)) >>> 0;
const tag = (b: Uint8Array, i: number, s: string) =>
  Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).every((c, k) => at(b, i + k) === c);

function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (at(b, i) !== 0xff) return null;
    const marker = at(b, i + 1);
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) };
    }
    i += 2 + u16be(b, i + 2);
  }
  return null;
}

function webpSize(b: Uint8Array): { width: number; height: number } | null {
  if (tag(b, 12, "VP8X") && b.length >= 30) {
    return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  }
  if (tag(b, 12, "VP8L") && b.length >= 25 && at(b, 20) === 0x2f) {
    const bits = u32le(b, 21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (tag(b, 12, "VP8 ") && b.length >= 30) {
    return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  }
  return null;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Decides the image type from the magic bytes (never the extension) and reads the size if the header has it. */
export function sniffImage(bytes: Uint8Array): ImageInfo | null {
  const none = { width: null, height: null };
  if (bytes.length >= 8 && PNG_MAGIC.every((v, i) => at(bytes, i) === v)) {
    const sized = bytes.length >= 24 && tag(bytes, 12, "IHDR");
    return {
      type: "png",
      ...(sized ? { width: u32be(bytes, 16), height: u32be(bytes, 20) } : none),
    };
  }
  if (
    bytes.length >= 4 &&
    at(bytes, 0) === 0xff &&
    at(bytes, 1) === 0xd8 &&
    at(bytes, 2) === 0xff
  ) {
    return { type: "jpeg", ...(jpegSize(bytes) ?? none) };
  }
  if (bytes.length >= 16 && tag(bytes, 0, "RIFF") && tag(bytes, 8, "WEBP")) {
    return { type: "webp", ...(webpSize(bytes) ?? none) };
  }
  return null;
}

/** The image family a file name's extension promises (names are already validated). */
export function themeAssetExtensionKind(file: string): ThemeAssetKind | null {
  const ext = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
  if (ext === "png") return "png";
  if (ext === "jpg" || ext === "jpeg") return "jpeg";
  if (ext === "webp") return "webp";
  return null;
}

export interface ThemeAssetCheck {
  readonly file: string;
  readonly bytes: Uint8Array;
  /** Number of files in the theme's assets folder. */
  readonly fileCount: number;
}

/** The first rule an asset breaks, or null when it may be served. */
export function themeAssetRefusal(check: ThemeAssetCheck): ThemeAssetRefusalReason | null {
  if (themeAssetNameProblem(check.file) !== null) return "bad-name";
  if (check.fileCount > THEME_ASSET_MAX_FILES) return "too-many-files";
  if (check.bytes.length > THEME_ASSET_MAX_BYTES) return "too-large";
  const info = sniffImage(check.bytes);
  if (info === null || info.type !== themeAssetExtensionKind(check.file)) return "wrong-type";
  const big = (n: number | null) => n !== null && n > THEME_ASSET_MAX_SIDE;
  return big(info.width) || big(info.height) ? "too-big-dimensions" : null;
}

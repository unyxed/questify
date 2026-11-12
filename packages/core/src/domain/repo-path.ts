/** Largest text file a course repo adapter will return (README, lesson.toml, tests, starter code). */
export const REPO_MAX_TEXT_BYTES = 1_000_000;

/** Most files a recursive listing returns, so a huge folder cannot stall the app. */
export const REPO_MAX_LISTED_FILES = 2_000;

/**
 * Windows treats these names as devices in any folder, with or without an extension
 * (`CON`, `nul.txt`): opening one can hang the process. They are refused on every platform so a
 * course behaves the same everywhere.
 */
const RESERVED_DEVICE_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  ...Array.from({ length: 9 }, (_, i) => `COM${String(i + 1)}`),
  ...Array.from({ length: 9 }, (_, i) => `LPT${String(i + 1)}`),
]);

function isSafeSegment(part: string): boolean {
  if (part === "" || part === "." || part === "..") return false;
  // Windows strips trailing dots and spaces, so `lesson.toml ` would alias `lesson.toml`.
  if (part.endsWith(".") || part.endsWith(" ")) return false;
  const stem = (part.split(".")[0] ?? "").trim().toUpperCase();
  return !RESERVED_DEVICE_NAMES.has(stem);
}

/**
 * Whether `path` is a safe path inside a course: relative, `/`-separated, no `.` or `..` parts, no
 * empty parts, no backslashes, colons (drive letters, NTFS streams), `$`, or control characters,
 * no Windows device names, and no segment ending in a dot or space. The empty string means "the
 * course folder itself". Every CourseRepo adapter applies this rule before touching the disk, so a
 * path from the UI can never leave the course folder. Mirrored by `safe_rel` in the Rust host.
 */
export function isSafeRepoPath(path: string): boolean {
  if (path === "") return true;
  if (Array.from(path).length > 260 || path.startsWith("/") || path.endsWith("/")) return false;
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
  if (/[\\:$\u0000-\u001f\u007f-\u009f]/.test(path)) return false;
  return path.split("/").every(isSafeSegment);
}

/** A course folder name is one safe path segment. */
export function isSafeCourseFolder(name: string): boolean {
  return name !== "" && !name.includes("/") && isSafeRepoPath(name);
}

/** Number of bytes `text` takes as UTF-8 (core has no TextEncoder: it is pure and DOM-free). */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

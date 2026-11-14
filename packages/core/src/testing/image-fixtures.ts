/** Tiny image headers for tests of the theme asset rules. Not decodable images; only headers. */

/** A PNG signature plus IHDR with the given size, padded with zeros to `total` bytes (at least 33). */
export function pngBytes(width: number, height: number, total = 33): Uint8Array {
  const out = new Uint8Array(Math.max(total, 33));
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(out.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return out;
}

/** A JPEG start-of-image plus a baseline frame header with the given size. */
export function jpegBytes(width: number, height: number): Uint8Array {
  const out = new Uint8Array(32);
  out.set([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8]);
  const view = new DataView(out.buffer);
  view.setUint16(7, height);
  view.setUint16(9, width);
  return out;
}

/** A lossless WebP (VP8L) header with the given size. */
export function webpBytes(width: number, height: number): Uint8Array {
  const out = new Uint8Array(32);
  out.set([
    0x52, 0x49, 0x46, 0x46, 24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 8, 0, 0, 0,
    0x2f,
  ]);
  const view = new DataView(out.buffer);
  view.setUint32(21, ((width - 1) | ((height - 1) << 14)) >>> 0, true);
  return out;
}

/** Bytes of an ASCII string (for fake "images" such as text or SVG that must be refused). */
export function asciiBytes(text: string): Uint8Array {
  return Uint8Array.from(Array.from({ length: text.length }, (_, k) => text.charCodeAt(k)));
}

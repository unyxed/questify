export const PET_STATES = [
  "idle",
  "focus",
  "thinking",
  "happy",
  "celebrate",
  "levelup",
  "oops",
  "hint",
  "sleepy",
  "proud",
] as const;

export type PetState = (typeof PET_STATES)[number];

export interface SpriteFrame {
  readonly rows: readonly string[];
}

export interface SpriteAnimation {
  readonly frames: readonly string[];
  readonly fps: number;
  readonly loop?: boolean | undefined;
}

export interface Sprite {
  readonly format_version: 1;
  readonly name: string;
  readonly size: readonly [number, number];
  readonly palette: Readonly<Record<string, string>>;
  readonly frames: Readonly<Record<string, SpriteFrame>>;
  readonly animations: Readonly<Record<string, SpriteAnimation>>;
}

export const DEFAULT_BLOB_SPRITE: Sprite = {
  format_version: 1,
  name: "blob",
  size: [8, 8],
  palette: {
    o: "#e08a6b", // Body primary
    e: "#2b1a14", // Eyes / mouth dark
    m: "#2b1a14", // Mouth
    p: "#f4a6a0", // Blush pink
    w: "#ffffff", // Sparkle / highlight white
    g: "#fbbf24", // Gold star / crown
    z: "#94a3b8", // Sleepy slate
  },
  frames: {
    idle_0: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        "oeooooeo",
        "opommopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    idle_1: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        "oeooooeo",
        "opommopo",
        "oooooooo",
        ".oooooo.",
        ".oo..oo.",
      ],
    },
    focus_0: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        ".eeeeee.",
        "opommopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    focus_1: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        ".eeeeee.",
        "opommopo",
        "oooooooo",
        ".oooooo.",
        ".oo..oo.",
      ],
    },
    thinking_0: {
      rows: [
        "..o....o",
        "..oo..oo",
        ".ooooooo",
        ".oeoooeo",
        "opommopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    thinking_1: {
      rows: [
        "..o....o",
        "..oo..oo",
        ".ooooooo",
        "..eoooeo",
        "opommopo",
        "oooooooo",
        ".oooooo.",
        ".oo..oo.",
      ],
    },
    happy_0: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        "o^oooo^o".replace(/\^/g, "e"),
        "opowwopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    happy_1: {
      rows: [
        ".oo..oo.",
        "oooooooo",
        "oeooooeo",
        "opowwopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
        "........",
      ],
    },
    celebrate_0: {
      rows: [
        "w.o..o.w",
        ".oooooo.",
        "oeooooeo",
        "opowwopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
        "........",
      ],
    },
    celebrate_1: {
      rows: [
        ".wo..ow.",
        "oooooooo",
        "oeooooeo",
        "opowwopo",
        "oooooooo",
        ".oooooo.",
        "..oooo..",
        "........",
      ],
    },
    levelup_0: {
      rows: [
        ".gggggg.",
        ".oo..oo.",
        "oooooooo",
        "oweeeewo",
        "opowwopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    levelup_1: {
      rows: [
        "wggggggw",
        "oooooooo",
        "oweeeewo",
        "opowwopo",
        "oooooooo",
        ".oooooo.",
        ".oo..oo.",
        "........",
      ],
    },
    oops_0: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        "o.eoo.eo",
        "opoeeopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    oops_1: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        "o.eoo.eo",
        "opoeeopo",
        "oooooooo",
        ".oooooo.",
        ".oo..oo.",
      ],
    },
    hint_0: {
      rows: [
        "...gg...",
        ".oo..oo.",
        "oooooooo",
        "oeooooeo",
        "opommopo",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    hint_1: {
      rows: [
        "..gggg..",
        ".oo..oo.",
        "oooooooo",
        "oeooooeo",
        "opommopo",
        "oooooooo",
        ".oooooo.",
        ".oo..oo.",
      ],
    },
    sleepy_0: {
      rows: [
        ".....zz.",
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        ".eeeeee.",
        "op....po",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    sleepy_1: {
      rows: [
        "....zz..",
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        ".eeeeee.",
        "op....po",
        ".oooooo.",
        ".oo..oo.",
      ],
    },
    proud_0: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        "oeooooeo",
        "wpmmopmw",
        "oooooooo",
        ".oooooo.",
        ".o.oo.o.",
      ],
    },
    proud_1: {
      rows: [
        ".o....o.",
        ".oo..oo.",
        "oooooooo",
        "oeooooeo",
        "wpmmopmw",
        "oooooooo",
        ".oooooo.",
        ".oo..oo.",
      ],
    },
  },
  animations: {
    idle: { frames: ["idle_0", "idle_1"], fps: 2, loop: true },
    focus: { frames: ["focus_0", "focus_1"], fps: 2, loop: true },
    thinking: { frames: ["thinking_0", "thinking_1"], fps: 3, loop: true },
    happy: { frames: ["happy_0", "happy_1"], fps: 4, loop: true },
    celebrate: { frames: ["celebrate_0", "celebrate_1"], fps: 4, loop: true },
    levelup: { frames: ["levelup_0", "levelup_1"], fps: 4, loop: true },
    oops: { frames: ["oops_0", "oops_1"], fps: 2, loop: true },
    hint: { frames: ["hint_0", "hint_1"], fps: 3, loop: true },
    sleepy: { frames: ["sleepy_0", "sleepy_1"], fps: 1, loop: true },
    proud: { frames: ["proud_0", "proud_1"], fps: 2, loop: true },
  },
};

export interface ActiveFrameResult {
  readonly frameId: string;
  readonly frame: SpriteFrame;
  readonly index: number;
  readonly totalFrames: number;
}

/**
 * Derives the active frame for a pet state at monotonic elapsed milliseconds.
 * Under reduceMotion, always returns the 0th frame.
 */
export function getAnimationFrame(
  sprite: Sprite,
  state: PetState | (string & {}),
  elapsedMs: number,
  reduceMotion = false,
): ActiveFrameResult {
  const anim = sprite.animations[state] ?? sprite.animations.idle;
  if (!anim || anim.frames.length === 0) {
    const defaultFrameId = Object.keys(sprite.frames)[0] ?? "idle_0";
    const defaultFrame = sprite.frames[defaultFrameId] ?? { rows: [] };
    return { frameId: defaultFrameId, frame: defaultFrame, index: 0, totalFrames: 1 };
  }

  if (reduceMotion) {
    const frameId = anim.frames[0] ?? "idle_0";
    const frame = sprite.frames[frameId] ?? { rows: [] };
    return { frameId, frame, index: 0, totalFrames: anim.frames.length };
  }

  const elapsedSec = Math.max(0, elapsedMs / 1000);
  const totalFrames = anim.frames.length;
  let index: number;

  if (anim.loop) {
    index = Math.floor(elapsedSec * anim.fps) % totalFrames;
  } else {
    index = Math.min(totalFrames - 1, Math.floor(elapsedSec * anim.fps));
  }

  const frameId = anim.frames[index] ?? anim.frames[0] ?? "idle_0";
  const frame = sprite.frames[frameId] ?? { rows: [] };
  return { frameId, frame, index, totalFrames };
}

/**
 * Converts a hex string (#rgb, #rgba, #rrggbb, #rrggbbaa) to RGBA components [0-255].
 */
export function parseHexColor(hex: string): [number, number, number, number] {
  const cleaned = hex.replace("#", "");
  if (cleaned.length === 3) {
    const c0 = cleaned[0] ?? "0";
    const c1 = cleaned[1] ?? "0";
    const c2 = cleaned[2] ?? "0";
    const r = parseInt(c0 + c0, 16);
    const g = parseInt(c1 + c1, 16);
    const b = parseInt(c2 + c2, 16);
    return [r, g, b, 255];
  }
  if (cleaned.length === 4) {
    const c0 = cleaned[0] ?? "0";
    const c1 = cleaned[1] ?? "0";
    const c2 = cleaned[2] ?? "0";
    const c3 = cleaned[3] ?? "f";
    const r = parseInt(c0 + c0, 16);
    const g = parseInt(c1 + c1, 16);
    const b = parseInt(c2 + c2, 16);
    const a = parseInt(c3 + c3, 16);
    return [r, g, b, a];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return [r, g, b, 255];
  }
  if (cleaned.length === 8) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    const a = parseInt(cleaned.slice(6, 8), 16);
    return [r, g, b, a];
  }
  return [0, 0, 0, 255];
}

/**
 * Converts a frame into raw RGBA bytes (Uint8ClampedArray) of width * height * 4.
 */
export function frameToRgba(
  frame: SpriteFrame,
  palette: Record<string, string>,
  width: number,
  height: number,
): Uint8ClampedArray {
  const bytes = new Uint8ClampedArray(width * height * 4);
  const parsedPalette = new Map<string, [number, number, number, number]>();

  for (const [key, hex] of Object.entries(palette)) {
    parsedPalette.set(key, parseHexColor(hex));
  }

  for (let r = 0; r < height; r++) {
    const row = frame.rows[r];
    if (!row) continue;
    for (let c = 0; c < width; c++) {
      const ch = row[c];
      const offset = (r * width + c) * 4;
      if (!ch || ch === ".") {
        // Transparent
        bytes[offset] = 0;
        bytes[offset + 1] = 0;
        bytes[offset + 2] = 0;
        bytes[offset + 3] = 0;
      } else {
        const rgba = parsedPalette.get(ch) ?? [0, 0, 0, 255];
        bytes[offset] = rgba[0];
        bytes[offset + 1] = rgba[1];
        bytes[offset + 2] = rgba[2];
        bytes[offset + 3] = rgba[3];
      }
    }
  }

  return bytes;
}

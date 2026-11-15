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

/**
 * Nyx, the celestial Arctic Fox AI companion (docs/spec/pet-and-animation.md).
 * Crisp 16x16 pixel art with midnight starlight eyes, snowy fluff, and starry night expressions.
 */
export const DEFAULT_NYX_SPRITE: Sprite = {
  format_version: 1,
  name: "nyx",
  size: [16, 16],
  palette: {
    w: "#ffffff", // Pure snow fur
    f: "#e2e8f0", // Soft glacier fluff shading
    s: "#94a3b8", // Shadow slate
    d: "#0f172a", // Midnight obsidian (ears, nose, eyes, claws)
    e: "#38bdf8", // Celestial cyan starlight eye
    l: "#0284c7", // Sapphire iris
    p: "#f472b6", // Rosy cheek blush & inner ear pink
    m: "#fde047", // Starlight gold / crescent glow
    a: "#c084fc", // Aurora lilac
    g: "#67e8f9", // Bright eye highlight / starlight
    z: "#64748b", // Sleepy slate
  },
  frames: {
    idle_0: {
      rows: [
        "...d........d...",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.lgwwwwwwgl.ww",
        "ww.eewwddwwee.ww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwww..",
        "..wwwwwwwwwwwff.",
        "..swwwsww..fffff",
        ".dss.dss...fffff",
        "...........fffff",
        "............dd..",
      ],
    },
    idle_1: {
      rows: [
        "...d........d...",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.lgwwwwwwgl.ww",
        "ww.eewwddwwee.ww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwfff.",
        "..wwwwwwww.fffff",
        "..swwwsww..ffff.",
        ".dss.dss....dd..",
        "................",
        "................",
      ],
    },
    focus_0: {
      rows: [
        "..dd........dd..",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.ggwwwwwwgg.ww",
        "ww.eewwddwwee.ww",
        "ww.ddwwddwwdd.ww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwww..",
        "..wwwwwwwwwwff..",
        "..swwwsww..fffff",
        ".dss.dss...ffff.",
        "............dd..",
        "................",
      ],
    },
    focus_1: {
      rows: [
        "..dd........dd..",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.ggwwwwwwgg.ww",
        "ww.eewwddwwee.ww",
        "ww.ddwwddwwdd.ww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwww..",
        "..wwwwwwwwww.ff.",
        "..swwwsww..fffff",
        ".dss.dss...fffff",
        "............dd..",
        "................",
      ],
    },
    thinking_0: {
      rows: [
        "...d.......d..m.",
        "..dd......dd..m.",
        "..wpw....wpw....",
        ".wwpww..wwpww...",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.glwwwwww.l.ww",
        "ww.eewwddww.e.ww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwww..",
        "..wwwwwwwwwwwff.",
        "..swwwsww..fffff",
        ".dss.dss...fffff",
        "...........fffff",
        "............dd..",
      ],
    },
    thinking_1: {
      rows: [
        "...d.......d....",
        "..dd......dd..g.",
        "..wpw....wpw....",
        ".wwpww..wwpww...",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.glwwwwww.l.ww",
        "ww.eewwddww.e.ww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwfff.",
        "..wwwwwwww.fffff",
        "..swwwsww..ffff.",
        ".dss.dss....dd..",
        "................",
        "................",
      ],
    },
    happy_0: {
      rows: [
        "...d........d...",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.ddwwwwwwdd.ww",
        "wwdd.dwwddw.ddww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwww..",
        "..wwwwwwwwwwfff.",
        "..swwwsww..fffff",
        ".dss.dss...fffff",
        "............dd..",
        "................",
      ],
    },
    happy_1: {
      rows: [
        "...d........d...",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.ddwwwwwwdd.ww",
        "wwdd.dwwddw.ddww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "..swwwsww...fff.",
        ".dss.dss...fffff",
        "............dd..",
        "................",
        "................",
        "................",
      ],
    },
    celebrate_0: {
      rows: [
        ".m...d....d...m.",
        "..m.dd....dd.m..",
        "...wpw....wpw...",
        "..wwpww..wwpww..",
        "..wwwwwwwwwwww..",
        ".wwwwwwwwwwwwww.",
        ".ww.ggwwwwgg.ww.",
        ".ww.eewwddwwee.w",
        ".wwpwwwddwwwpww.",
        "..wwwwwwwwwwww..",
        "...wwwwwwwwww...",
        "...swww..sww.fff",
        "..dss.....dssfff",
        "............dd..",
        "................",
        "................",
      ],
    },
    celebrate_1: {
      rows: [
        "...a.d....d.a...",
        "....dd....dd....",
        "...wpw....wpw...",
        "..wwpww..wwpww..",
        "..wwwwwwwwwwww..",
        ".wwwwwwwwwwwwww.",
        ".ww.ddwwwwdd.ww.",
        ".wwdd.dwdd.dd.w.",
        ".wwpwwwddwwwpww.",
        "..wwwwwwwwwwww..",
        "...wwwwwwwwww...",
        "...swww..sww.fff",
        "..dss.....dssfff",
        "............dd..",
        "................",
        "................",
      ],
    },
    levelup_0: {
      rows: [
        ".....mmmmmmm....",
        "....m.......m...",
        "...m.d....d..m..",
        "...mdd....dd.m..",
        "...wpw....wpw...",
        "..wwpww..wwpww..",
        "..wwwwwwwwwwww..",
        ".wwwwwwwwwwwwww.",
        ".ww.ggwwwwgg.ww.",
        ".ww.eewwddwwee.w",
        ".wwpwwwddwwwpww.",
        "..wwwwwwwwwwww..",
        "...swww..sww.fff",
        "..dss.....dssfff",
        "............dd..",
        "................",
      ],
    },
    levelup_1: {
      rows: [
        ".....aaaaaaa....",
        "....a.......a...",
        "...a.d....d..a..",
        "...add....dd.a..",
        "...wpw....wpw...",
        "..wwpww..wwpww..",
        "..wwwwwwwwwwww..",
        ".wwwwwwwwwwwwww.",
        ".ww.ddwwwwdd.ww.",
        ".wwdd.dwdd.dd.w.",
        ".wwpwwwddwwwpww.",
        "..wwwwwwwwwwww..",
        "...swww..sww.fff",
        "..dss.....dssfff",
        "............dd..",
        "................",
      ],
    },
    oops_0: {
      rows: [
        "................",
        "...dd......dd...",
        "..wwdd....ddww..",
        ".wwwwpw..wpwwww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.sswwwwwwss.ww",
        "ww.eewwddwwee.ww",
        "ww.ddwwddwwdd.ww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwww..",
        "..wwwwwwwwwwwff.",
        "..swwwsww..fffff",
        ".dss.dss...fffff",
        "...........fffff",
        "............dd..",
      ],
    },
    oops_1: {
      rows: [
        "................",
        "...dd......dd...",
        "..wwdd....ddww..",
        ".wwwwpw..wpwwww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.sswwwwwwss.ww",
        "ww.eewwddwwee.ww",
        "ww.ddwwddwwdd.ww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwfff.",
        "..wwwwwwww.fffff",
        "..swwwsww..ffff.",
        ".dss.dss....dd..",
        "................",
        "................",
      ],
    },
    hint_0: {
      rows: [
        "...d........d...",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.lgwwwwwwgl.ww",
        "ww.eewwddwwee.ww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "m.wwwwwwwwwwww..",
        "m.swwwsww...ff..",
        "mdss.dss...fffff",
        "............dd..",
        "................",
        "................",
      ],
    },
    hint_1: {
      rows: [
        "...d........d...",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.lgwwwwwwgl.ww",
        "ww.eewwddwwee.ww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "g.wwwwwwwwwwww..",
        "g.swwwsww...ff..",
        "gdss.dss...fffff",
        "............dd..",
        "................",
        "................",
      ],
    },
    sleepy_0: {
      rows: [
        "................",
        "................",
        "................",
        "......z.........",
        ".....z..........",
        "....ffffffffff..",
        "...ffffffffffff.",
        "..ff..wpw..wpwff",
        "..ff.wwpwwwwpwwf",
        "..ffwwwwwwwwwwff",
        "..ffw.ddwwdd.wff",
        "..ffwdd.ww.ddwff",
        "..ffffwwwwffff..",
        "...ffffffffff...",
        ".....dddddd.....",
        "................",
      ],
    },
    sleepy_1: {
      rows: [
        "................",
        "................",
        ".......z........",
        "......z.........",
        "................",
        "....ffffffffff..",
        "...ffffffffffff.",
        "..ff..wpw..wpwff",
        "..ff.wwpwwwwpwwf",
        "..ffwwwwwwwwwwff",
        "..ffw.ddwwdd.wff",
        "..ffwdd.ww.ddwff",
        "..ffffwwwwffff..",
        "...ffffffffff...",
        ".....dddddd.....",
        "................",
      ],
    },
    proud_0: {
      rows: [
        "...d........d...",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.lgwwwwwwgl.ww",
        "ww.eewwddwwee.ww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwww..",
        ".fwwwwwwwwwwwwf.",
        "ff.swwwsww..ffff",
        "ff.dss.dss..ffff",
        "ff...........dd.",
        ".d..............",
      ],
    },
    proud_1: {
      rows: [
        "...d........d...",
        "..dd........dd..",
        "..wpw......wpw..",
        ".wwpww....wwpww.",
        ".wwwwwwwwwwwwww.",
        "wwwwwwwwwwwwwwww",
        "ww.lgwwwwwwgl.ww",
        "ww.eewwddwwee.ww",
        "wwpwwwwddwwwwpww",
        ".wwwwwwwwwwwwww.",
        "..wwwwwwwwwwww..",
        ".fwwwwwwwwwwwwf.",
        "ff.swwwsww..ffff",
        "ff.dss.dss..ffff",
        "ff...........dd.",
        ".d..............",
      ],
    },
  },
  animations: {
    idle: { frames: ["idle_0", "idle_1"], fps: 2, loop: true },
    focus: { frames: ["focus_0", "focus_1"], fps: 3, loop: true },
    thinking: { frames: ["thinking_0", "thinking_1"], fps: 2, loop: true },
    happy: { frames: ["happy_0", "happy_1"], fps: 3, loop: true },
    celebrate: { frames: ["celebrate_0", "celebrate_1"], fps: 4, loop: true },
    levelup: { frames: ["levelup_0", "levelup_1"], fps: 3, loop: true },
    oops: { frames: ["oops_0", "oops_1"], fps: 2, loop: true },
    hint: { frames: ["hint_0", "hint_1"], fps: 2, loop: true },
    sleepy: { frames: ["sleepy_0", "sleepy_1"], fps: 1, loop: true },
    proud: { frames: ["proud_0", "proud_1"], fps: 2, loop: true },
  },
};

/** Backwards-compatible alias so existing consumers seamlessly pick up Nyx */
export const DEFAULT_BLOB_SPRITE: Sprite = DEFAULT_NYX_SPRITE;

export interface ActiveFrameResult {
  readonly frameId: string;
  readonly frame: SpriteFrame;
  readonly index: number;
  readonly totalFrames: number;
}

/**
 * Derives the active frame for a given animation state and elapsed monotonic milliseconds.
 * Under reduce_motion, always returns frame 0.
 */
export function getAnimationFrame(
  sprite: Sprite,
  state: string,
  elapsedMs: number,
  reduceMotion = false,
): ActiveFrameResult {
  const anim = sprite.animations[state] ?? sprite.animations.idle;
  if (!anim || anim.frames.length === 0) {
    const fallbackId = Object.keys(sprite.frames)[0] ?? "idle_0";
    return {
      frameId: fallbackId,
      frame: sprite.frames[fallbackId] ?? { rows: [] },
      index: 0,
      totalFrames: 1,
    };
  }

  const totalFrames = anim.frames.length;
  if (reduceMotion || totalFrames <= 1) {
    const frameId = anim.frames[0] ?? "idle_0";
    return {
      frameId,
      frame: sprite.frames[frameId] ?? { rows: [] },
      index: 0,
      totalFrames,
    };
  }

  const elapsedSec = Math.max(0, elapsedMs) / 1000;
  const index =
    (anim.loop ?? true)
      ? Math.floor(elapsedSec * anim.fps) % totalFrames
      : Math.min(totalFrames - 1, Math.floor(elapsedSec * anim.fps));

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

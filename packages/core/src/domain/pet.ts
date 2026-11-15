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
 * Nyx, the cute squishy plush Octopus AI companion (docs/spec/pet-and-animation.md).
 * Faithful to the reversible mood plushie: rounded mochi dome, large glossy eyes,
 * sweet rosy cheeks, and neat little periwinkle scalloped tentacles resting on the floor.
 */
export const DEFAULT_NYX_SPRITE: Sprite = {
  format_version: 1,
  name: "nyx",
  size: [32, 32],
  palette: {
    d: "#230a38",
    p: "#f472b6",
    k: "#be185d",
    b: "#fbcfe8",
    w: "#ffffff",
    e: "#18042b",
    r: "#fb7185",
    c: "#9d174d",
    u: "#818cf8",
    v: "#4f46e5",
    l: "#c7d2fe",
    s: "#38bdf8",
    a: "#a5f3fc",
    y: "#fef08a",
    z: "#94a3b8",
  },
  frames: {
    idle_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppweeppppppweeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    idle_1: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppweeppppppweeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    focus_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppwwsppppppwwspkd.......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    focus_1: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppswwppppppswwpkd.......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    thinking_0: {
      rows: [
        "...................sss..........",
        "..................saas..........",
        "...................sss..........",
        "..................s.............",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppweeppppppweeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppppppppppppppkkkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    thinking_1: {
      rows: [
        "....................sss.........",
        "...................saas.........",
        "....................sss.........",
        "...................s............",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppweeppppppweeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppppppppppppppkkkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    happy_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dppeedeeppppeedeeppd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppwwppppppkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    happy_1: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dppeedeeppppeedeeppd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppwwppppppkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    celebrate_0: {
      rows: [
        "....s......................s....",
        "...sys....................sys...",
        "....s......................s....",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dppeedeeppppeedeeppd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppwwppppppkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    celebrate_1: {
      rows: [
        "...sys....................sys...",
        "....s......................s....",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dppeedeeppppeedeeppd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppwwppppppkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    levelup_0: {
      rows: [
        "............yddddy..............",
        "............ydydyy..............",
        "............yyyyyy..............",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppweeppppppweeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    levelup_1: {
      rows: [
        "............yddddy..............",
        "...........sydydyys.............",
        "............yyyyyy..............",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppweeppppppweeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    oops_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "............dddddddd............",
        "..........ddppppppppdd..........",
        "........ddppbbbbbbppkkdd........",
        ".......dppbbwwwwwwwwppkkd.......",
        "......dppppbbbbbbbbpppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppdccddpprrkd.....",
        "......dpppppppppd..dppppkkd.....",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    oops_1: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "............dddddddd............",
        "..........ddppppppppdd..........",
        "........ddppbbbbbbppkkdd........",
        ".......dppbbwwwwwwwwppkkd.......",
        "......dppppbbbbbbbbpppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppdccddpprrkd.....",
        "......dpppppppppd..dppppkkd.....",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    hint_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppweeppppppweeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppsssssppppkkd......",
        ".....ddkpppppdsawaspkppkddd.....",
        "....dduudpuupdssssspuudpuuddd...",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    hint_1: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppweeppppppweeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppsssssppppkkd......",
        ".....ddkpppppdsawaspkppkddd.....",
        "....dduudpuupdssssspuudpuuddd...",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    sleepy_0: {
      rows: [
        "...................zz...........",
        "..................zz............",
        "...................zz...........",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppppppppppppppkkkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    sleepy_1: {
      rows: [
        "....................zz..........",
        "...................zz...........",
        "....................zz..........",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppeeeppppppeeeppkd......",
        "......dpppppppppppppppkkkd......",
        "......dprrppppppccpppprrkd......",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    proud_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppweeppppppeeeppkd......",
        "......dpppeeepppppeedeeppd......",
        "......dpppeeepppppppppppkd......",
        "......dprrppppppccdccpprrkd.....",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    proud_1: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        ".............dddddd.............",
        "...........ddppppppdd...........",
        ".........ddppbbbbppkkdd.........",
        "........dppbbwwwwbbppkkd........",
        ".......dppbbwwwwbbpppkkkd.......",
        "......dppppbbbbpppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppppppppppppppkkkd......",
        "......dpppweeppppppeeeppkd......",
        "......dpppeeepppppeedeeppd......",
        "......dpppeeepppppppppppkd......",
        "......dprrppppppccdccpprrkd.....",
        "......dpppppppppppppppkkkd......",
        ".....ddkpppppppppppppppkddd.....",
        "....dduudpuudpduudpuudpuuddd....",
        "....ddvvdvvdvdvvdvvdvvdvvddd....",
        ".....dd..dd.d..dd..dd..dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
  },
  animations: {
    idle: {
      frames: ["idle_0", "idle_1"],
      fps: 2,
      loop: true,
    },
    focus: {
      frames: ["focus_0", "focus_1"],
      fps: 2,
      loop: true,
    },
    thinking: {
      frames: ["thinking_0", "thinking_1"],
      fps: 2,
      loop: true,
    },
    happy: {
      frames: ["happy_0", "happy_1"],
      fps: 4,
      loop: true,
    },
    celebrate: {
      frames: ["celebrate_0", "celebrate_1"],
      fps: 4,
      loop: true,
    },
    levelup: {
      frames: ["levelup_0", "levelup_1"],
      fps: 3,
      loop: true,
    },
    oops: {
      frames: ["oops_0", "oops_1"],
      fps: 2,
      loop: true,
    },
    hint: {
      frames: ["hint_0", "hint_1"],
      fps: 2,
      loop: true,
    },
    sleepy: {
      frames: ["sleepy_0", "sleepy_1"],
      fps: 1,
      loop: true,
    },
    proud: {
      frames: ["proud_0", "proud_1"],
      fps: 3,
      loop: true,
    },
  },
};

/**
 * Default companion sprite across the app.
 */
export const DEFAULT_BLOB_SPRITE: Sprite = DEFAULT_NYX_SPRITE;

export interface AnimationSample {
  readonly frameId: string;
  readonly frame: SpriteFrame;
  readonly index: number;
  readonly totalFrames: number;
}

export type ActiveFrameResult = AnimationSample;

/**
 * Frame sampling helper: given an animation and elapsed time in ms,
 * returns the current frame sample.
 */
export function getAnimationFrame(
  sprite: Sprite,
  state: PetState | (string & {}),
  elapsedMs: number,
  reduceMotion = false,
): AnimationSample {
  const anim = sprite.animations[state];
  const totalFrames = anim?.frames.length ?? 0;
  if (!anim || totalFrames === 0) {
    const fallbackId = Object.keys(sprite.frames)[0] ?? "idle_0";
    const fallbackFrame = sprite.frames[fallbackId] ?? { rows: [] };
    return { frameId: fallbackId, frame: fallbackFrame, index: 0, totalFrames: 1 };
  }

  if (reduceMotion) {
    const frameId = anim.frames[0] ?? "idle_0";
    const frame = sprite.frames[frameId] ?? { rows: [] };
    return { frameId, frame, index: 0, totalFrames };
  }

  const elapsedSec = elapsedMs / 1000;
  let index: number;

  if (anim.loop ?? true) {
    index = Math.floor(elapsedSec * anim.fps) % totalFrames;
  } else {
    index = Math.min(totalFrames - 1, Math.floor(elapsedSec * anim.fps));
  }

  const frameId = anim.frames[index] ?? anim.frames[0] ?? "idle_0";
  const frame = sprite.frames[frameId] ?? { rows: [] };
  return { frameId, frame, index, totalFrames };
}

/**
 * Parses a hex color string (#rgb, #rgba, #rrggbb, #rrggbbaa) into [r, g, b, a] 0-255 numbers.
 */
export function parseHexColor(hex: string): readonly [number, number, number, number] {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  if (clean.length === 3 || clean.length === 4) {
    const c0 = clean[0] ?? "0";
    const c1 = clean[1] ?? "0";
    const c2 = clean[2] ?? "0";
    const c3 = clean[3] ?? "f";
    const r = parseInt(c0 + c0, 16);
    const g = parseInt(c1 + c1, 16);
    const b = parseInt(c2 + c2, 16);
    const a = clean.length === 4 ? parseInt(c3 + c3, 16) : 255;
    return [r, g, b, a];
  }
  if (clean.length === 6 || clean.length === 8) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) : 255;
    return [r, g, b, a];
  }
  return [0, 0, 0, 255];
}

/**
 * Converts a SpriteFrame to a flat Uint8ClampedArray of RGBA pixel bytes (width * height * 4).
 * Transparent pixels ('.') get alpha = 0.
 */
export function frameToRgba(
  frame: SpriteFrame,
  palette: Readonly<Record<string, string>>,
  width: number,
  height: number,
): Uint8ClampedArray {
  const bytes = new Uint8ClampedArray(width * height * 4);
  const colorCache = new Map<string, readonly [number, number, number, number]>();

  for (let y = 0; y < height; y++) {
    const row = frame.rows[y] ?? "";
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? ".";
      const offset = (y * width + x) * 4;

      if (ch === ".") {
        bytes[offset] = 0;
        bytes[offset + 1] = 0;
        bytes[offset + 2] = 0;
        bytes[offset + 3] = 0;
        continue;
      }

      let rgba = colorCache.get(ch);
      if (!rgba) {
        const hex = palette[ch];
        rgba = hex ? parseHexColor(hex) : [0, 0, 0, 255];
        colorCache.set(ch, rgba);
      }

      bytes[offset] = rgba[0];
      bytes[offset + 1] = rgba[1];
      bytes[offset + 2] = rgba[2];
      bytes[offset + 3] = rgba[3];
    }
  }

  return bytes;
}

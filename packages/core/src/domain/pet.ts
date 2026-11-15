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
 * Nyx, the celestial purple/pink Octopus AI companion (docs/spec/pet-and-animation.md).
 * Rich 32x32 pixel art with glowing starlight eyes, squishy curly tentacles with sucker trims,
 * and reversible mood expressions.
 */
export const DEFAULT_NYX_SPRITE: Sprite = {
  format_version: 1,
  name: "nyx",
  size: [32, 32],
  palette: {
    d: "#1a052e",
    o: "#3b0764",
    p: "#f472b6",
    k: "#db2777",
    b: "#fbcfe8",
    w: "#ffffff",
    u: "#c084fc",
    v: "#8b5cf6",
    m: "#581c87",
    y: "#fef08a",
    e: "#150324",
    s: "#38bdf8",
    a: "#a5f3fc",
    r: "#fb7185",
    c: "#f43f5e",
    t: "#67e8f9",
    z: "#94a3b8",
  },
  frames: {
    idle_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdeeeddpppppyyd",
        "..ddpppddeewddppppddeewddpppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppccppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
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
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdeeeddpppppyyd",
        "..ddpppddeewddppppddeewddpppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppccppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......ddyy...ddyyyy...yydd......",
        ".......dddd...dddd...dddd.......",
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
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdeeeddpppppyyd",
        "..ddpppddeesddppppddeesddpppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppddppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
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
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdeeeddpppppyyd",
        "..ddpppddeewddppppddeewddpppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppddppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
        "................................",
        "................................",
        "................................",
      ],
    },
    thinking_0: {
      rows: [
        "..........................dsa...",
        "..........................dasd..",
        "...........................dd...",
        ".......................sd.......",
        "............dddddddd...ds.......",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppddddppppppddddkkkkdyyd",
        "dyyppppppdeeeddppppdeeedpppppyyd",
        ".dypppppdeeweddppppdeeweddpppyyd",
        "..ddpppddeeeeddppppdeeeeddppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppcdppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
        "................................",
        "................................",
        "................................",
      ],
    },
    thinking_1: {
      rows: [
        "..........................dwa...",
        "..........................dawd..",
        "...........................dd...",
        "................................",
        "............dddddddd...sd.......",
        "..........ddpbbbbpppdd.ds.......",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppddddppppppddddkkkkdyyd",
        "dyyppppppdeeeddppppdeeedpppppyyd",
        ".dypppppdeeweddppppdeeweddpppyyd",
        "..ddpppddeeeeddppppdeeeeddppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppcdppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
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
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdd..ddppppdd..ddpppppyyd",
        "..ddpppdd.dd.ddppdd.dd.ddpppkdd.",
        "...dpprrd....ddppd....ddrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppdcccdpppppppppkkdd.",
        "....ddpppppppdwwwdppppppppkdd...",
        ".ddddddkkvvvuudddduuuuvvkkkdddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......ddyy...ddyyyy...yydd......",
        ".......dddd...dddd...dddd.......",
        "................................",
        "................................",
        "................................",
      ],
    },
    happy_1: {
      rows: [
        "................................",
        "................................",
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdd..ddppppdd..ddpppppyyd",
        "..ddpppdd.dd.ddppdd.dd.ddpppkdd.",
        "...dpprrd....ddppd....ddrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppdcccdpppppppppkkdd.",
        "....ddpppppppdwwwdppppppppkdd...",
        ".ddddddkkvvvuudddduuuuvvkkkdddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
        ".......dd.....dddd.....dd.......",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    celebrate_0: {
      rows: [
        "..dswd....................dwad..",
        "...dd......................dd...",
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdd..ddppppdd..ddpppppyyd",
        "..ddpppdd.dd.ddppdd.dd.ddpppkdd.",
        "...dpprrd....ddppd....ddrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppdcccdpppppppppkkdd.",
        "....ddpppppppdwwwdppppppppkdd...",
        ".ddddddkkvvvuudddduuuuvvkkkdddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
        "................................",
        "..dwad....................dswd..",
        "...dd......................dd...",
        "................................",
        "................................",
      ],
    },
    celebrate_1: {
      rows: [
        "...dd......................dd...",
        "..dwwd....................dwwd..",
        "...dd.......dddddddd.......dd...",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdd..ddppppdd..ddpppppyyd",
        "..ddpppdd.dd.ddppdd.dd.ddpppkdd.",
        "...dpprrd....ddppd....ddrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppdcccdpppppppppkkdd.",
        "....ddpppppppdwwwdppppppppkdd...",
        ".ddddddkkvvvuudddduuuuvvkkkdddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......ddyy...ddyyyy...yydd......",
        ".......dddd...dddd...dddd.......",
        "................................",
        "................................",
        "................................",
        "................................",
      ],
    },
    levelup_0: {
      rows: [
        "...........dyyd..dyyd...........",
        "..........dywwydywwyd...........",
        "...........dyyyydyyyd...........",
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdeeeddpppppyyd",
        "..ddpppddeewddppppddeewddpppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppdcccdpppppppppkkdd.",
        "....ddpppppppdwwwdppppppppkdd...",
        ".ddddddkkvvvuudddduuuuvvkkkdddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......ddyy...ddyyyy...yydd......",
        ".......dddd...dddd...dddd.......",
        "................................",
        "................................",
        "................................",
      ],
    },
    levelup_1: {
      rows: [
        "..........dywwydywwyd...........",
        ".........dywwwwydwwwyd..........",
        "..........dyyyydyyyd............",
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdeeeddpppppyyd",
        "..ddpppddeewddppppddeewddpppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppdcccdpppppppppkkdd.",
        "....ddpppppppdwwwdppppppppkdd...",
        ".ddddddkkvvvuudddduuuuvvkkkdddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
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
        "..........dddddddddddd..........",
        "........ddppbbbbbbppppdd........",
        ".......ddpbbwwwwwwbbppkdd.......",
        "......ddppbwwwwwwwwbppkkdd......",
        ".....ddppbbbbbbbbbbppppkkkdd....",
        "....ddppppppppppppppppppkkkdd...",
        "...ddppppppppppppppppppppkkkdd..",
        ".dddppppppddddppppddddpppkkkkddd",
        "dyydpppppdeeeddppdeeeddppkkkkdyy",
        "dyypppppdeeeeedddeeeeedppkpppyyd",
        ".dypppppdddeeeddddeeeddppkpppyyd",
        "..ddppprrpddeedppddeedrrpkkkdd..",
        "...dpprrppddddppppddddrrppkd....",
        "...ddppppppppppddpppppppppkd....",
        "....ddppppppppdccdpppppppkd.....",
        ".....ddpppppppdccdppppppkdd.....",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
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
        "..........dddddddddddd..........",
        "........ddppbbbbbbppppdd........",
        ".......ddpbbwwwwwwbbppkdd.......",
        "......ddppbwwwwwwwwbppkkdd......",
        ".....ddppbbbbbbbbbbppppkkkdd....",
        "....ddppppppppppppppppppkkkdd...",
        "...ddppppppppppppppppppppkkkdd..",
        ".dddppppppddddppppddddpppkkkkddd",
        "dyydpppppdeeeddppdeeeddppkkkkdyy",
        "dyypppppdeeeeedddeeeeedppkpppyyd",
        ".dypppppdddeeeddddeeeddppkpppyyd",
        "..ddppprrpddeedppddeedrrpkkkdd..",
        "...dpprrppddddppppddddrrppkd....",
        "...ddppppppppppddpppppppppkd....",
        "....ddppppppppdccdpppppppkd.....",
        ".....ddpppppppdccdppppppkdd.....",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......ddyy...ddyyyy...yydd......",
        ".......dddd...dddd...dddd.......",
        "................................",
      ],
    },
    hint_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdeeeddpppppyyd",
        "..ddpppddeewddppppddeewddpppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppccppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        "....dsad..ddyyyyyyyddyydd.......",
        "...dswad...dddddd...dddd........",
        "....dsad........................",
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
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdeeeddpppppyyd",
        "..ddpppddeewddppppddeewddpppkdd.",
        "...dpprrddeeedppppddeeedrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppccppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "...dswad..ddyyyykkyyyyddkydd....",
        "..dswwwad.ddyyyyyyyddyydd.......",
        "...dswad...dddddd...dddd........",
        "................................",
        "................................",
        "................................",
      ],
    },
    sleepy_0: {
      rows: [
        "................................",
        "................................",
        "..........................dzzd..",
        "...........................zzd..",
        "..........................dzzd..",
        "..........................dd....",
        "................................",
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdd..ddppppdd..ddpppppyyd",
        "..ddpppdd.dd.ddppdd.dd.ddpppkdd.",
        "...dpprrd....ddppd....ddrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppccppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
      ],
    },
    sleepy_1: {
      rows: [
        "..........................dzzd..",
        "...........................zzd..",
        "..........................dzzd..",
        "..........................dd....",
        "................................",
        ".......................dzd......",
        "........................zd......",
        "............dddddddd...dzd......",
        "..........ddpbbbbpppdd..d.......",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdd..ddppppdd..ddpppppyyd",
        "..ddpppdd.dd.ddppdd.dd.ddpppkdd.",
        "...dpprrd....ddppd....ddrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppccppppppppppkdd..",
        "....ddppppppppppppppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
      ],
    },
    proud_0: {
      rows: [
        "................................",
        "................................",
        "................................",
        "................................",
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdd..ddpppppyyd",
        "..ddpppddeewddpppdd.dd.ddpppkdd.",
        "...dpprrddeeedpppd....ddrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppcddpppppppppkkdd.",
        "....ddpppppppppcddppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......dddd...dddddd...dddd......",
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
        "............dddddddd............",
        "..........ddpbbbbpppdd..........",
        "........ddpbbwwwwbbppkdd........",
        ".......ddpbwwwwwwbbppkkdd.......",
        "......ddppbwwwwbbppppkkkdd......",
        ".....ddppbbbbpppppppppkkkdd.....",
        "....ddpppppppppppppppppkkkdd....",
        "...ddppppppppppppppppppkkkkdd...",
        ".dddppppppppppppppppppppkkkkddd.",
        "dyydppppppppppppppppppppkkkkdyyd",
        "dyyppppppddddppppppddddppppppyyd",
        ".dypppppdeeeddppppdd..ddpppppyyd",
        "..ddpppddeewddpppdd.dd.ddpppkdd.",
        "...dpprrddeeedpppd....ddrrppkd..",
        "...dpprrpddddppppppddddprrppkd..",
        "...ddppppppppppcddpppppppppkkdd.",
        "....ddpppppppppcddppppppppkdd...",
        ".ddddddkkvvvuuuuuuuuvvkkkdddddd.",
        "dyyyyddpokvvvuuuuuuvvvokpddyyyyd",
        ".dyyykppodddkkuuuukkdddopkpyyyd.",
        "..ddykkkooddykkkkkkyddookkkydd..",
        "...ddykkodpyyykkkyyypdokkydd....",
        "....ddykkddyyyykkyyyyddkydd.....",
        ".....ddyydddyyyyyyyyddyydd......",
        "......ddyy...ddyyyy...yydd......",
        ".......dddd...dddd...dddd.......",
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
      fps: 2,
      loop: true,
    },
    celebrate: {
      frames: ["celebrate_0", "celebrate_1"],
      fps: 2,
      loop: true,
    },
    levelup: {
      frames: ["levelup_0", "levelup_1"],
      fps: 2,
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
      fps: 2,
      loop: true,
    },
    proud: {
      frames: ["proud_0", "proud_1"],
      fps: 2,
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

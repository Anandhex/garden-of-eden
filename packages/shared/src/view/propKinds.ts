/**
 * What stands about in a settlement's yards, lanes and squares (N131), as shapes both clients build for themselves: the browser from here,
 * Unity from a copy (`npm run props`). A thing is a short list of plain solids, each in a named stuff; the stuff has a colour here and a
 * picture in Unity. Lengths are in tiles (a tile is 1.5 m), the foot at 0, its front to the south (+y), so what hangs on a wall has the
 * wall behind it at y 0. Which of them a place has, and where, is dressing.ts's; why each people has what it has is in the plan,
 * roadmap/living-world/plans/n131-places-with-lives-in-them.md.
 */

/** b box, c drum (w wide at the foot, d at the top), s ball (w wide, h high, d deep), r gable roof (ridge along w), q a hanging sheet (w by h), g a flat round patch on the ground (w by d). */
export type Solid = "b" | "c" | "s" | "r" | "q" | "g";
/** [solid, stuff, x, up, y, w, h, d, turn?, tilt?]: the middle of its foot; turned about the upright, after leaning to its own side (radians). */
export type PropPart = readonly [Solid, Stuff, number, number, number, number, number, number, number?, number?];

/** What things are made of. `dyeA`, `dyeB` and `dyeC` are the place's own colours. */
export const STUFF = {
  wood: 0x7a5a3a, dark: 0x4e3a28, pale: 0xb08d5e, logs: 0x8b6a45, cut: 0xd0aa74, wicker: 0xa98650, straw: 0xd2b25c, reed: 0xb9a566, thatch: 0xa88a4a,
  stone: 0x9a948a, darkstone: 0x68666a, palestone: 0xcac3b4, brick: 0xa8583c, tile: 0xb75a38, white: 0xf0eadb, mudwall: 0xc09a68, clay: 0xb8683c, moss: 0x6d7d3e,
  iron: 0x4a4a52, linen: 0xece6d4, sack: 0xb89a6a, hide: 0xa9805a, felt: 0xddd2ba, dyeA: 0x4a7a9a, dyeB: 0xa84032, dyeC: 0xc8a24a, rope: 0x9a8560,
  leaf: 0x5a8a3c, darkleaf: 0x3c6432, flowerA: 0xd8587a, flowerB: 0xe8c048, fruit: 0xc84a28, cabbage: 0x8db46a, grain: 0xd9bf78, fish: 0xa9b4ba, peat: 0x3e2c20,
  earth: 0x6a5238, mud: 0x4a3a2a, dung: 0x4e3d22, filth: 0x5a5038, water: 0x4f7d92, ash: 0x6f6a62, soot: 0x25211f, bone: 0xe4dcc6, gold: 0xd8b040, ember: 0xf08a30, snow: 0xf2f6fa, redstone: 0xb0603c, cane: 0x9aa04e,
} as const satisfies Record<string, number>;
export type Stuff = keyof typeof STUFF;

export interface PropKind {
  /** How far from its middle it reaches, in tiles, for whoever walks round it; 0 for what can be walked over or hangs on a wall. */
  round: number;
  parts: readonly PropPart[];
}

const T = Math.PI / 2;
const row = (n: number, f: (k: number) => PropPart | PropPart[]): PropPart[] => Array.from({ length: n }, (_, k) => f(k)).flatMap((p) => (Array.isArray(p[0]) ? (p as PropPart[]) : [p as PropPart]));
/** The same few numbers every time, for things that lie untidily. */
const j = (k: number, s = 1): number => ((((k * 7919 + s * 104729) % 97) + 97) % 97) / 97 - 0.5;
const of = (round: number, ...parts: Array<PropPart | PropPart[]>): PropKind => ({ round, parts: parts.flatMap((p) => (Array.isArray(p[0]) ? (p as PropPart[]) : [p as PropPart])) });
/** Four legs under something. */
const legs = (w: number, d: number, h: number, t = 0.06, m: Stuff = "dark"): PropPart[] => [-1, 1].flatMap((a) => [-1, 1].map((b): PropPart => ["b", m, (a * w) / 2, 0, (b * d) / 2, t, h, t]));
const barrel = (x: number, y: number, s = 1, up = 0): PropPart[] => [["c", "wood", x, up, y, 0.42 * s, 0.28 * s, 0.5 * s], ["c", "wood", x, up + 0.28 * s, y, 0.5 * s, 0.28 * s, 0.42 * s], ["c", "iron", x, up + 0.12 * s, y, 0.49 * s, 0.04 * s, 0.5 * s], ["c", "iron", x, up + 0.42 * s, y, 0.5 * s, 0.04 * s, 0.48 * s]];
const basket = (x: number, y: number, of_: Stuff, s = 1, up = 0): PropPart[] => [["c", "wicker", x, up, y, 0.28 * s, 0.2 * s, 0.38 * s], ["s", of_, x, up + 0.1 * s, y, 0.34 * s, 0.2 * s, 0.34 * s]];

/** A pile of what was tipped out: clods round and over each other, `wide` tiles from its middle to its edge and `high` in the middle. */
const clods = (n: number, wide: number, high: number, of_: readonly Stuff[]): PropPart[] =>
  row(n, (k) => {
    const out = Math.sqrt((k + 0.3) / n);
    const size = wide * (0.75 - 0.32 * out) * (1 + 0.5 * j(k, 3));
    return ["s", of_[k % of_.length]!, Math.cos(k * 2.4) * wide * out, high * (1 - out * out) - size * 0.3, Math.sin(k * 2.4) * wide * out * 0.85, size, size * 0.62, size * 0.9];
  });
const SCRAPS = ["wood", "bone", "clay", "straw", "sack", "cabbage", "dark"] as const satisfies readonly Stuff[];

export const PROPS = {
  // ---- fences and yard walls, a tile long, along x ----
  fence_wattle: of(0.5, row(5, (k) => ["c", "dark", -0.48 + k * 0.24, 0, 0, 0.05, 0.62, 0.04]), row(5, (k) => ["b", "wicker", 0, 0.05 + k * 0.1, k % 2 ? 0.02 : -0.02, 1.02, 0.085, 0.045])),
  fence_pale: of(0.5, row(6, (k) => ["b", "pale", -0.42 + k * 0.17, 0, 0, 0.11, 0.6 + 0.05 * (k % 2), 0.03]), ["b", "wood", 0, 0.16, -0.04, 1.02, 0.06, 0.04], ["b", "wood", 0, 0.44, -0.04, 1.02, 0.06, 0.04]),
  fence_rail: of(0.5, ["b", "dark", -0.48, 0, 0, 0.09, 0.66, 0.09], ["b", "logs", 0, 0.24, 0, 1.04, 0.07, 0.06, 0, 0.02], ["b", "logs", 0, 0.5, 0, 1.04, 0.07, 0.06, 0, -0.02]),
  fence_logs: of(0.5, ["c", "logs", -0.48, 0, 0.09, 0.07, 0.8, 0.06, 0, 0.12], ["c", "logs", -0.48, 0, -0.09, 0.07, 0.8, 0.06, 0, -0.12], row(3, (k) => ["b", "logs", 0, 0.12 + k * 0.2, 0, 1.06, 0.09, 0.09, 0, 0.1])),
  fence_reed: of(0.5, row(9, (k) => ["c", "reed", -0.44 + k * 0.11, 0, 0, 0.11, 0.78 + 0.1 * j(k), 0.08]), ["b", "rope", 0, 0.26, 0, 1.02, 0.04, 0.14], ["b", "rope", 0, 0.56, 0, 1.02, 0.04, 0.14]),
  wall_dry: of(0.5, row(12, (k) => ["b", k % 3 ? "stone" : "darkstone", -0.4 + (k % 4) * 0.27 + (Math.floor(k / 4) % 2) * 0.05 - 0.02, Math.floor(k / 4) * 0.17, 0, 0.29, 0.18, 0.3 - Math.floor(k / 4) * 0.04, j(k) * 0.15]), row(6, (k) => ["b", "stone", -0.42 + k * 0.17, 0.5, 0, 0.07, 0.15, 0.22, 0, 0.25])),
  wall_white: of(0.5, ["b", "white", 0, 0, 0, 1.02, 0.66, 0.2], ["b", "tile", 0, 0.66, 0, 1.02, 0.06, 0.3]),
  wall_brick: of(0.5, ["b", "brick", 0, 0, 0, 1.02, 0.7, 0.2], ["b", "palestone", 0, 0.7, 0, 1.02, 0.07, 0.28]),
  wall_mud: of(0.5, ["b", "mudwall", 0, 0, 0, 1.03, 0.62, 0.24], ["c", "mudwall", -0.2, 0.62, 0, 0.24, 0.05, 0.16], ["c", "mudwall", 0.25, 0.62, 0, 0.22, 0.04, 0.16]),
  wall_lava: of(0.5, row(12, (k) => ["b", k % 3 ? "darkstone" : "soot", -0.4 + (k % 4) * 0.27 + (Math.floor(k / 4) % 2) * 0.05 - 0.02, Math.floor(k / 4) * 0.18, 0, 0.29, 0.19, 0.34 - Math.floor(k / 4) * 0.05, j(k) * 0.2])),
  wall_red: of(0.5, row(12, (k) => ["b", k % 4 ? "redstone" : "mudwall", -0.4 + (k % 4) * 0.27 + (Math.floor(k / 4) % 2) * 0.05 - 0.02, Math.floor(k / 4) * 0.17, 0, 0.3, 0.18, 0.28, j(k) * 0.1])),
  fence_cane: of(0.5, row(8, (k) => ["c", k % 2 ? "cane" : "reed", -0.44 + k * 0.125, 0, 0, 0.055, 0.85 + 0.12 * j(k), 0.05]), ["b", "rope", 0, 0.3, 0, 1.02, 0.04, 0.08], ["b", "rope", 0, 0.62, 0, 1.02, 0.04, 0.08]),
  hedge: of(0.5, row(4, (k) => ["s", k % 2 ? "leaf" : "darkleaf", -0.38 + k * 0.25, 0, 0, 0.42, 0.62 + 0.08 * j(k), 0.42])),

  // ---- food and fuel in the yard ----
  veg_bed: of(0, ["b", "earth", 0, 0, 0, 0.94, 0.07, 0.94], row(9, (k) => ["s", k % 2 ? "cabbage" : "leaf", -0.3 + (k % 3) * 0.3, 0.04, -0.3 + Math.floor(k / 3) * 0.3, 0.21, 0.16, 0.21])),
  bed_bare: of(0, ["b", "earth", 0, 0, 0, 0.94, 0.07, 0.94], row(3, (k) => ["b", "peat", 0, 0.06, -0.3 + k * 0.3, 0.86, 0.03, 0.12])),
  bean_rows: of(0.45, ["b", "earth", 0, 0, 0, 0.94, 0.06, 0.94], row(6, (k) => [["c", "pale", -0.3 + (k % 3) * 0.3, 0, k < 3 ? -0.22 : 0.22, 0.03, 0.95, 0.025, 0, 0], ["c", "leaf", -0.3 + (k % 3) * 0.3, 0.05, k < 3 ? -0.22 : 0.22, 0.2, 0.78, 0.07]])),
  herb_bed: of(0, ["b", "wicker", 0, 0, 0, 0.92, 0.13, 0.92], ["b", "earth", 0, 0.02, 0, 0.84, 0.13, 0.84], row(9, (k) => ["s", (["darkleaf", "leaf", "flowerA", "flowerB"] as const)[k % 4]!, -0.27 + (k % 3) * 0.27, 0.12, -0.27 + Math.floor(k / 3) * 0.27, 0.2, 0.18, 0.2])),
  woodstack: of(0.5, ["b", "dark", -0.5, 0, 0, 0.06, 0.8, 0.36], ["b", "dark", 0.5, 0, 0, 0.06, 0.8, 0.36], row(21, (k) => ["b", k % 4 ? "logs" : "cut", -0.4 + (k % 7) * 0.133, 0.02 + Math.floor(k / 7) * 0.2, 0, 0.125, 0.18, 0.44 + 0.05 * j(k), 0, 0.2 * j(k, 3)]), ["b", "thatch", 0, 0.72, 0.02, 1.16, 0.05, 0.56]),
  chopblock: of(0.35, ["c", "logs", 0, 0, 0, 0.36, 0.3, 0.34], ["c", "cut", 0, 0.3, 0, 0.32, 0.01, 0.32], row(5, (k) => ["b", "cut", 0.32 * Math.cos(k * 1.3), 0, 0.32 * Math.sin(k * 1.3), 0.24, 0.08, 0.09, k])),
  haycock: of(0.55, ["c", "straw", 0, 0, 0, 1.05, 0.55, 0.85], ["c", "straw", 0, 0.55, 0, 0.85, 0.55, 0.08], ["c", "pale", 0, 1, 0, 0.04, 0.3, 0.03]),
  hayrack: of(0.75, row(3, (k) => ["c", "wood", -0.7 + k * 0.7, 0, 0, 0.06, 1.15, 0.05]), row(4, (k) => ["b", "pale", 0, 0.22 + k * 0.25, 0, 1.55, 0.03, 0.03]), row(4, (k) => ["b", "straw", 0, 0.08 + k * 0.25, 0, 1.4, 0.2, 0.2 - k * 0.02])),
  peatstack: of(0.45, row(12, (k) => ["b", "peat", -0.3 + (k % 4) * 0.2, Math.floor(k / 4) * 0.17, 0, 0.18, 0.15, 0.55 - Math.floor(k / 4) * 0.12, j(k) * 0.12])),
  dungbricks: of(0.45, row(14, (k) => ["c", "dung", (k % 5 - 2) * 0.17 * (1 - Math.floor(k / 5) * 0.2), Math.floor(k / 5) * 0.14, j(k) * 0.12, 0.19, 0.12, 0.18])),
  beehives: of(0.5, ["b", "wood", 0, 0.26, 0, 1.1, 0.06, 0.4], legs(0.95, 0.28, 0.26), row(3, (k) => [["c", "straw", -0.35 + k * 0.35, 0.32, 0, 0.3, 0.14, 0.28], ["s", "straw", -0.35 + k * 0.35, 0.36, 0, 0.29, 0.26, 0.29], ["b", "soot", -0.35 + k * 0.35, 0.33, 0.145, 0.06, 0.04, 0.02]])),
  coop: of(0.45, legs(0.6, 0.42, 0.3), ["b", "pale", 0, 0.3, 0, 0.74, 0.4, 0.54], ["r", "thatch", 0, 0.7, 0, 0.9, 0.3, 0.72], ["b", "soot", -0.15, 0.36, 0.275, 0.18, 0.22, 0.01], ["b", "wood", -0.15, 0.16, 0.46, 0.16, 0.03, 0.44, 0, 0]),
  sty: of(0.75, ["b", "wood", 0, 0, -0.38, 1.3, 0.5, 0.5], ["b", "thatch", 0, 0.5, -0.36, 1.45, 0.08, 0.7], ["b", "mud", 0, 0, 0.3, 1.3, 0.03, 0.8], ["b", "logs", 0, 0.2, 0.7, 1.36, 0.07, 0.06], ["b", "logs", 0, 0.38, 0.7, 1.36, 0.07, 0.06], ["b", "logs", -0.66, 0.3, 0.3, 0.06, 0.07, 0.8], ["b", "logs", 0.66, 0.3, 0.3, 0.06, 0.07, 0.8], ["b", "dark", -0.66, 0, 0.7, 0.08, 0.52, 0.08], ["b", "dark", 0.66, 0, 0.7, 0.08, 0.52, 0.08], ["b", "wood", 0.3, 0.02, 0.45, 0.5, 0.12, 0.2]),
  dovecote: of(0.45, ["c", "dark", 0, 0, 0, 0.14, 1.25, 0.12], ["c", "white", 0, 1.25, 0, 0.7, 0.5, 0.66], ["c", "tile", 0, 1.75, 0, 0.92, 0.42, 0.04], row(6, (k) => ["b", "soot", 0.335 * Math.sin(k * 1.047), 1.4, 0.335 * Math.cos(k * 1.047), 0.11, 0.14, 0.03, k * 1.047])),
  privy: of(0.45, ["b", "pale", 0, 0, 0, 0.66, 1.15, 0.66], ["b", "wood", 0, 1.15, 0.02, 0.82, 0.07, 0.86, 0, 0], ["b", "dark", 0, 0.04, 0.335, 0.4, 0.95, 0.02], ["b", "soot", 0, 0.8, 0.35, 0.1, 0.1, 0.01]),
  oven: of(0.5, ["b", "stone", 0, 0, 0, 0.95, 0.4, 0.85], ["s", "mudwall", 0, 0.12, -0.02, 0.84, 0.76, 0.78], ["b", "soot", 0, 0.42, 0.36, 0.28, 0.2, 0.08], ["c", "mudwall", 0, 0.8, -0.2, 0.16, 0.24, 0.13], ["b", "pale", 0.42, 0.4, 0.3, 0.05, 0.03, 0.9]),
  grindstone: of(0.35, ["b", "wood", -0.14, 0, 0, 0.06, 0.46, 0.5], ["b", "wood", 0.14, 0, 0, 0.06, 0.46, 0.5], ["c", "palestone", -0.04, 0.42, 0, 0.44, 0.08, 0.44, 0, T], ["b", "iron", 0.02, 0.4, 0, 0.44, 0.03, 0.03]),
  trough: of(0.5, ["b", "stone", 0, 0, 0, 1, 0.34, 0.42], ["b", "water", 0, 0.3, 0, 0.86, 0.05, 0.28]),
  washtub: of(0.35, ["c", "wood", 0, 0, 0, 0.5, 0.28, 0.58], ["c", "water", 0, 0.24, 0, 0.5, 0.05, 0.5], ["b", "linen", 0.2, 0.26, 0.1, 0.26, 0.06, 0.2, 0.4], ["b", "pale", 0.42, 0.02, 0.2, 0.2, 0.5, 0.03, 0.3, 0.3]),
  washline: of(0, ["c", "wood", -0.95, 0, 0, 0.06, 1.2, 0.05], ["c", "wood", 0.95, 0, 0, 0.06, 1.2, 0.05], ["b", "rope", 0, 1.12, 0, 1.9, 0.015, 0.015], ["q", "linen", -0.55, 0.52, 0, 0.5, 0.6, 0], ["q", "dyeA", 0.02, 0.66, 0, 0.36, 0.46, 0], ["q", "linen", 0.5, 0.46, 0, 0.42, 0.66, 0]),
  midden: of(0.5, clods(13, 0.5, 0.34, ["dung", "earth", "straw", "dung"]), ["c", "pale", 0.3, 0.1, -0.12, 0.04, 0.75, 0.04, 0, -0.35]),

  // ---- by land and by people ----
  stabbur: of(0.9, row(4, (k) => ["c", "stone", k % 2 ? 0.5 : -0.5, 0, k < 2 ? -0.45 : 0.45, 0.22, 0.34, 0.16]), row(4, (k) => ["c", "darkstone", k % 2 ? 0.5 : -0.5, 0.34, k < 2 ? -0.45 : 0.45, 0.36, 0.06, 0.36]), ["b", "logs", 0, 0.4, 0, 1.25, 0.72, 1.15], ["b", "dark", 0, 1.12, 0, 1.55, 0.5, 1.4], ["r", "moss", 0, 1.62, 0, 1.85, 0.68, 1.75], ["b", "dark", 0, 0.46, 0.585, 0.34, 0.6, 0.02], ["b", "wood", 0, 0, 0.92, 0.5, 0.16, 0.24]),
  sledge: of(0.55, ["b", "pale", -0.24, 0, 0, 0.05, 0.1, 1.25], ["b", "pale", 0.24, 0, 0, 0.05, 0.1, 1.25], row(5, (k) => ["b", "wood", 0, 0.14, -0.45 + k * 0.22, 0.6, 0.04, 0.13]), ["b", "sack", 0, 0.18, -0.2, 0.4, 0.24, 0.44]),
  runepost: of(0.25, ["b", "logs", 0, 0, 0, 0.26, 1.5, 0.22], ["s", "dark", 0, 1.35, 0, 0.36, 0.42, 0.34], ["b", "dyeB", 0, 0.9, 0.115, 0.16, 0.34, 0.01], ["b", "dyeC", 0, 0.4, 0.115, 0.16, 0.34, 0.01], ["b", "bone", 0, 1.2, 0.115, 0.2, 0.07, 0.02]),
  antlers: of(0, ["b", "dark", 0, 1.05, 0.03, 0.2, 0.24, 0.05], ["b", "bone", -0.2, 1.2, 0.09, 0.04, 0.4, 0.04, 0, 0.7], ["b", "bone", 0.2, 1.2, 0.09, 0.04, 0.4, 0.04, 0, -0.7], ["b", "bone", -0.2, 1.36, 0.1, 0.03, 0.2, 0.03, 0, -0.2], ["b", "bone", 0.2, 1.36, 0.1, 0.03, 0.2, 0.03, 0, 0.2]),
  hideframe: of(0.45, ["b", "wood", -0.42, 0, 0, 0.06, 1.1, 0.06], ["b", "wood", 0.42, 0, 0, 0.06, 1.1, 0.06], ["b", "wood", 0, 0.12, 0, 0.9, 0.05, 0.05], ["b", "wood", 0, 1.02, 0, 0.9, 0.05, 0.05], ["b", "hide", 0, 0.24, 0, 0.62, 0.7, 0.02], ["b", "hide", 0, 0.42, 0, 0.74, 0.3, 0.02]),
  cairn: of(0.4, row(7, (k) => ["s", k % 2 ? "stone" : "darkstone", (k < 4 ? 0.2 : 0.07) * Math.cos(k * 1.7), [0, 0, 0, 0, 0.2, 0.28, 0.46][k]!, (k < 4 ? 0.2 : 0.07) * Math.sin(k * 1.7), 0.42 - k * 0.035, 0.28, 0.38 - k * 0.03]), ["q", "dyeA", 0.02, 0.62, 0, 0.2, 0.34, 0]),
  clanstone: of(0.35, ["b", "stone", 0, 0, 0, 0.6, 1.5, 0.2, 0, 0.05], ["c", "palestone", 0.03, 1.02, 0.11, 0.36, 0.02, 0.36, 0, 0], ["b", "darkstone", 0.02, 0.5, 0.1, 0.3, 0.04, 0.02], ["b", "darkstone", 0.02, 0.7, 0.1, 0.3, 0.04, 0.02], ["b", "moss", 0, 0, 0, 0.7, 0.12, 0.32]),
  steps: of(0, row(4, (k) => ["b", "stone", 0, 0, -0.3 + k * 0.2, 0.9 - 0.06 * (k % 2), 0.34 - k * 0.085, 0.22])),
  terrace: of(0.5, row(10, (k) => ["b", k % 3 ? "stone" : "darkstone", -0.4 + (k % 5) * 0.2, Math.floor(k / 5) * 0.16, 0.38, 0.21, 0.17, 0.24, j(k) * 0.1]), ["b", "earth", 0, 0, -0.08, 1, 0.3, 0.74], row(6, (k) => ["s", k % 2 ? "cabbage" : "leaf", -0.35 + (k % 3) * 0.34, 0.26, k < 3 ? -0.28 : 0.06, 0.24, 0.2, 0.22])),
  fishrack: of(0.75, row(4, (k) => ["c", "wood", k % 2 ? 0.7 : -0.7, 0, k < 2 ? -0.22 : 0.22, 0.05, 1.2, 0.05, 0, 0]), ["b", "pale", 0, 1.14, -0.22, 1.6, 0.04, 0.04], ["b", "pale", 0, 1.14, 0.22, 1.6, 0.04, 0.04], ["b", "pale", 0, 0.68, 0, 1.6, 0.04, 0.04], row(14, (k) => ["b", "fish", -0.6 + (k % 7) * 0.2, 0.76, k < 7 ? -0.22 : 0.22, 0.07, 0.36, 0.03, j(k)])),
  netpoles: of(0.75, row(3, (k) => ["c", "wood", -0.75 + k * 0.75, 0, 0, 0.06, 1.35, 0.05]), ["q", "rope", -0.37, 0.4, 0, 0.72, 0.86, 0], ["q", "rope", 0.38, 0.32, 0, 0.72, 0.94, 0], row(5, (k) => ["s", "cut", -0.6 + k * 0.3, 1.2, 0, 0.09, 0.09, 0.09])),
  creels: of(0.4, row(5, (k) => ["c", "wicker", [-0.24, 0.1, 0.02, -0.1, 0.24][k]!, k < 3 ? 0 : 0.24, [0.05, -0.12, 0.26, 0.02, 0.1][k]!, 0.32, 0.24, 0.24]), ["s", "rope", 0.36, 0, 0.3, 0.24, 0.1, 0.24]),
  boat: of(0.85, ["b", "wood", 0, 0.16, 0, 1.6, 0.3, 0.52], ["b", "wood", 0.9, 0.2, 0, 0.36, 0.26, 0.34, 0, 0.3], ["b", "wood", -0.9, 0.2, 0, 0.36, 0.26, 0.34, 0, -0.3], ["b", "dyeA", 0, 0.38, 0, 1.75, 0.06, 0.58], ["b", "dark", 0, 0.44, 0, 1.5, 0.01, 0.42], ["b", "pale", 0.3, 0.42, 0, 0.12, 0.04, 0.5], ["b", "pale", -0.35, 0.42, 0, 0.12, 0.04, 0.5], ["b", "logs", 0.45, 0, 0, 0.14, 0.17, 0.8], ["b", "logs", -0.45, 0, 0, 0.14, 0.17, 0.8]),
  punt: of(0.85, ["b", "dark", 0, 0.02, 0, 1.8, 0.2, 0.46], ["b", "reed", 0, 0.2, 0, 1.6, 0.03, 0.34], ["c", "pale", 0.1, 0.24, 0.1, 0.035, 1.9, 0.03, 0.1, T]),
  reedstack: of(0.5, row(7, (k) => ["c", "reed", 0.26 * Math.cos(k * 0.9), 0, 0.26 * Math.sin(k * 0.9), 0.24, 1.25 + 0.15 * j(k), 0.14, k * 0.9, 0.16]), ["c", "rope", 0, 0.6, 0, 0.62, 0.05, 0.6]),
  eeltraps: of(0.35, row(3, (k) => ["c", "wicker", -0.22 + k * 0.22, 0.05, 0.05 * k, 0.2, 0.75, 0.08, 0.2, 0.25]), ["b", "wood", 0, 0.5, -0.1, 0.8, 0.04, 0.04], ["b", "wood", -0.38, 0, -0.1, 0.05, 0.6, 0.05], ["b", "wood", 0.38, 0, -0.1, 0.05, 0.6, 0.05]),
  boardwalk: of(0, row(6, (k) => ["b", k % 2 ? "pale" : "wood", -0.42 + k * 0.168, 0.05, 0.02 * j(k), 0.155, 0.04, 0.9]), ["b", "dark", 0, 0, -0.3, 1, 0.06, 0.08], ["b", "dark", 0, 0, 0.3, 1, 0.06, 0.08]),
  hitchrail: of(0.6, ["c", "wood", -0.55, 0, 0, 0.09, 0.72, 0.08], ["c", "wood", 0.55, 0, 0, 0.09, 0.72, 0.08], ["b", "wood", 0, 0.62, 0, 1.3, 0.07, 0.07], ["b", "dyeB", -0.2, 0.44, 0.04, 0.06, 0.24, 0.02], ["b", "dyeC", 0.25, 0.48, 0.04, 0.06, 0.2, 0.02]),
  wagon: of(0.85, ["b", "wood", 0, 0.42, 0, 1.4, 0.08, 0.74], ["s", "felt", 0, 0.24, 0, 1.36, 1.05, 0.86], ["b", "dyeB", 0, 0.5, 0.36, 1.42, 0.07, 0.03], ["b", "dyeB", 0, 0.5, -0.36, 1.42, 0.07, 0.03], row(4, (k) => ["c", "dark", k % 2 ? 0.44 : -0.44, 0.34, k < 2 ? -0.46 : 0.46, 0.66, 0.06, 0.66, T, T]), ["b", "wood", 1.05, 0.36, 0, 0.8, 0.05, 0.05, 0, -0.2]),
  prayerpole: of(0.2, ["c", "pale", 0, 0, 0, 0.07, 2.3, 0.05], ["q", "dyeA", 0.2, 1.95, 0, 0.34, 0.22, 0], ["q", "dyeB", 0.2, 1.68, 0, 0.34, 0.22, 0], ["q", "dyeC", 0.2, 1.41, 0, 0.34, 0.22, 0], ["s", "stone", 0, 0, 0, 0.4, 0.2, 0.4], ["s", "bone", 0, 2.26, 0, 0.14, 0.12, 0.14]),
  curdtable: of(0.45, legs(0.8, 0.4, 0.6, 0.05, "wood"), ["b", "wicker", 0, 0.6, 0, 0.95, 0.04, 0.52], row(8, (k) => ["s", "white", -0.34 + (k % 4) * 0.22, 0.63, k < 4 ? -0.11 : 0.11, 0.13, 0.09, 0.13])),
  jars: of(0.35, row(4, (k) => [["c", "clay", [-0.24, 0.08, 0.3, -0.04][k]!, 0, [0, -0.1, 0.1, 0.22][k]!, 0.14, 0.24, 0.28], ["c", "clay", [-0.24, 0.08, 0.3, -0.04][k]!, 0.24, [0, -0.1, 0.1, 0.22][k]!, 0.28, 0.18, 0.1], ["c", "clay", [-0.24, 0.08, 0.3, -0.04][k]!, 0.42, [0, -0.1, 0.1, 0.22][k]!, 0.13, 0.05, 0.15]])),
  pergola: of(0.8, legs(1.5, 1, 1.3, 0.08, "white"), row(5, (k) => ["b", "wood", -0.76 + k * 0.38, 1.3, 0, 0.05, 0.05, 1.3]), row(9, (k) => ["s", k % 3 ? "leaf" : "darkleaf", -0.65 + (k % 5) * 0.33, 1.28, k < 5 ? -0.3 : 0.25, 0.5, 0.22, 0.52]), row(4, (k) => ["c", "dyeC", -0.5 + k * 0.33, 1.1, 0.2 * (k % 2 ? 1 : -1), 0.03, 0.2, 0.12]), ["b", "wood", 0, 0.28, -0.2, 0.9, 0.05, 0.26], ["b", "wood", 0, 0, -0.2, 0.06, 0.28, 0.2]),
  niche: of(0.3, ["b", "palestone", 0, 0, 0, 0.56, 0.72, 0.36], ["b", "white", 0, 0.72, -0.05, 0.5, 0.52, 0.26], ["r", "tile", 0, 1.24, -0.04, 0.64, 0.24, 0.42], ["b", "soot", 0, 0.78, 0.085, 0.3, 0.36, 0.01], ["c", "gold", 0, 0.78, 0.09, 0.09, 0.24, 0.05], ["s", "flowerA", -0.16, 0.7, 0.14, 0.13, 0.1, 0.1], ["s", "flowerB", 0.16, 0.7, 0.14, 0.13, 0.1, 0.1]),

  shademats: of(0, row(4, (k) => ["c", "wood", k % 2 ? 1 : -1, 0, k < 2 ? -0.6 : 0.6, 0.07, 1.75, 0.06]), row(5, (k) => ["b", k % 2 ? "reed" : "linen", -0.88 + k * 0.44, 1.72 - 0.05 * (k % 2), 0, 0.43, 0.02, 1.5, 0, 0.06 * (k % 2 ? 1 : -1)]), ["b", "wood", 0, 1.74, -0.6, 2.1, 0.05, 0.05], ["b", "wood", 0, 1.74, 0.6, 2.1, 0.05, 0.05]),
  cistern: of(0.6, ["c", "palestone", 0, 0, 0, 1.15, 0.4, 1.1], ["c", "water", 0, 0.37, 0, 0.9, 0.04, 0.9], ["c", "clay", 0.36, 0.4, 0.36, 0.16, 0.24, 0.2], ["b", "pale", 0, 0.41, 0, 1.2, 0.03, 0.18]),
  leafshelter: of(0.85, legs(1.3, 0.9, 1.15, 0.07, "cane"), ["r", "darkleaf", 0, 1.12, 0, 1.75, 0.5, 1.5], ["r", "leaf", 0, 1.2, 0, 1.5, 0.5, 1.2], ["b", "cane", 0, 0.34, 0, 1.2, 0.04, 0.7], ["s", "fruit", 0.3, 0.36, 0.1, 0.2, 0.16, 0.2], ["s", "flowerB", 0.08, 0.36, -0.1, 0.2, 0.16, 0.2]),
  hotpool: of(0.7, row(9, (k) => ["s", k % 2 ? "darkstone" : "soot", 0.55 * Math.cos(k * 0.698), -0.06, 0.55 * Math.sin(k * 0.698), 0.4, 0.34, 0.36]), ["c", "water", 0, 0.08, 0, 0.95, 0.04, 0.95]),
  jetty: of(0.9, row(9, (k) => ["b", k % 2 ? "pale" : "wood", 0, 0.24, -0.8 + k * 0.2, 0.8, 0.05, 0.18]), row(4, (k) => ["c", "dark", k % 2 ? 0.4 : -0.4, 0, k < 2 ? -0.7 : 0.7, 0.1, 0.55, 0.09]), ["c", "rope", 0.4, 0.42, 0.7, 0.15, 0.08, 0.15]),
  cliffstore: of(0.55, ["b", "redstone", 0, 0, -0.1, 1.05, 0.9, 0.7], ["b", "redstone", 0.1, 0.9, -0.16, 0.8, 0.26, 0.5], ["b", "soot", -0.1, 0.3, 0.255, 0.28, 0.36, 0.01], ["b", "wood", -0.1, 0.66, 0.27, 0.4, 0.05, 0.05], ["b", "pale", 0.34, 0, 0.36, 0.04, 1.1, 0.05, 0, 0.12]),

  // ---- against a wall (the wall is behind, at y 0) ----
  bench_wall: of(0, ["b", "pale", 0, 0.28, 0.17, 0.95, 0.05, 0.26], ["b", "wood", -0.36, 0, 0.17, 0.06, 0.28, 0.22], ["b", "wood", 0.36, 0, 0.17, 0.06, 0.28, 0.22]),
  barrels_wall: of(0, barrel(-0.2, 0.28), barrel(0.27, 0.24, 0.8)),
  rainbutt: of(0, barrel(0, 0.3, 1.1), ["c", "water", 0, 0.6, 0.3, 0.42, 0.02, 0.42], ["c", "wood", 0, 0.66, 0.06, 0.06, 1, 0.06]),
  crates_wall: of(0, ["b", "pale", -0.18, 0, 0.26, 0.42, 0.36, 0.4], ["b", "wood", 0.26, 0, 0.24, 0.36, 0.3, 0.36, 0.2], ["b", "pale", -0.12, 0.36, 0.24, 0.34, 0.28, 0.32, 0.3]),
  sacks_wall: of(0, ["s", "sack", -0.2, -0.02, 0.24, 0.38, 0.46, 0.32], ["s", "sack", 0.16, -0.02, 0.26, 0.38, 0.42, 0.32], ["s", "sack", 0, 0.28, 0.2, 0.36, 0.3, 0.3]),
  baskets_wall: of(0, basket(-0.24, 0.24, "fruit"), basket(0.18, 0.26, "cabbage"), basket(0, 0.52, "grain", 0.8)),
  ladder_wall: of(0, ["b", "pale", -0.13, 0, 0.12, 0.04, 1.75, 0.05], ["b", "pale", 0.13, 0, 0.12, 0.04, 1.75, 0.05], row(6, (k) => ["b", "wood", 0, 0.22 + k * 0.26, 0.12, 0.26, 0.03, 0.03])),
  tools_wall: of(0, ["c", "pale", -0.22, 0, 0.1, 0.04, 1.05, 0.04, 0, 0.06], ["b", "iron", -0.26, 1, 0.1, 0.24, 0.05, 0.05], ["c", "pale", 0, 0, 0.1, 0.04, 1.1, 0.04, 0, -0.05], ["b", "iron", 0.03, 1, 0.1, 0.13, 0.2, 0.03], ["c", "pale", 0.22, 0, 0.12, 0.04, 0.95, 0.04, 0, 0.04], ["b", "straw", 0.24, 0, 0.12, 0.24, 0.28, 0.09]),
  wheel_wall: of(0, ["c", "wood", 0.04, 0.42, 0.14, 0.84, 0.07, 0.84, T, T], ["c", "iron", 0.04, 0.42, 0.18, 0.16, 0.08, 0.16, T, T]),
  pots_wall: of(0, row(3, (k) => [["c", "clay", -0.28 + k * 0.28, 0, 0.2, 0.17, 0.2, 0.25], ["s", (["leaf", "flowerA", "flowerB"] as const)[k]!, -0.28 + k * 0.28, 0.16, 0.2, 0.28, 0.24, 0.26]])),
  flowerbox: of(0, ["b", "wood", 0, 0.78, 0.1, 0.62, 0.12, 0.16], row(5, (k) => ["s", (["flowerA", "leaf", "flowerB", "leaf", "flowerA"] as const)[k]!, -0.24 + k * 0.12, 0.86, 0.11, 0.17, 0.15, 0.16])),
  herbs_wall: of(0, ["b", "wood", 0, 1.3, 0.12, 0.9, 0.03, 0.03], row(6, (k) => ["c", k % 2 ? "darkleaf" : "leaf", -0.36 + k * 0.145, 1, 0.12, 0.13, 0.3, 0.03])),
  fish_wall: of(0, ["b", "wood", 0, 1.3, 0.12, 0.9, 0.03, 0.03], row(6, (k) => ["b", "fish", -0.36 + k * 0.145, 0.98, 0.12, 0.07, 0.32, 0.03])),
  meat_wall: of(0, ["b", "wood", 0, 1.32, 0.14, 0.9, 0.04, 0.04], row(4, (k) => ["s", "hide", -0.32 + k * 0.21, 0.98, 0.14, 0.16, 0.34, 0.12])),
  shield_wall: of(0, ["c", "dyeB", 0, 1.1, 0.06, 0.46, 0.04, 0.46, T, T], ["c", "iron", 0, 1.1, 0.09, 0.12, 0.06, 0.1, T, T]),
  awning: of(0, ["b", "dyeB", 0, 1.32, 0.42, 1.5, 0.03, 0.86, 0, 0], ["q", "linen", -0.5, 1.14, 0.85, 0.5, 0.2, 0], ["q", "dyeB", 0, 1.14, 0.85, 0.5, 0.2, 0], ["q", "linen", 0.5, 1.14, 0.85, 0.5, 0.2, 0], ["c", "wood", -0.7, 0, 0.82, 0.05, 1.32, 0.05], ["c", "wood", 0.7, 0, 0.82, 0.05, 1.32, 0.05]),
  counter: of(0, ["b", "stone", 0, 0, 0.4, 1.2, 0.55, 0.34], ["b", "palestone", 0, 0.55, 0.4, 1.3, 0.06, 0.42], row(3, (k) => ["c", "clay", -0.38 + k * 0.38, 0.6, 0.4, 0.22, 0.05, 0.24]), row(3, (k) => ["s", (["grain", "fruit", "cabbage"] as const)[k]!, -0.38 + k * 0.38, 0.58, 0.4, 0.2, 0.12, 0.2])),
  shopboard: of(0, ["b", "wood", 0, 0.52, 0.32, 1.1, 0.05, 0.5], ["b", "wood", -0.45, 0, 0.5, 0.05, 0.52, 0.05], ["b", "wood", 0.45, 0, 0.5, 0.05, 0.52, 0.05], row(4, (k) => ["b", (["dyeA", "linen", "dyeB", "dyeC"] as const)[k]!, -0.36 + k * 0.24, 0.57, 0.32, 0.18, 0.09, 0.34])),
  sign: of(0, ["b", "iron", 0, 1.55, 0.26, 0.03, 0.03, 0.52], ["b", "wood", 0, 1.16, 0.32, 0.04, 0.34, 0.36], ["b", "gold", 0.0, 1.24, 0.32, 0.06, 0.18, 0.18]),
  hanging: of(0, ["b", "wood", 0, 1.5, 0.05, 0.5, 0.03, 0.05], ["q", "dyeA", 0, 0.75, 0.06, 0.42, 0.75, 0], ["b", "dyeC", 0, 0.95, 0.07, 0.42, 0.06, 0.01]),
  carpet: of(0, ["b", "wood", 0, 1.42, 0.08, 1.1, 0.04, 0.05], ["b", "dyeB", 0, 0.62, 0.08, 0.95, 0.8, 0.02], ["b", "dyeC", 0, 0.72, 0.095, 0.75, 0.06, 0.005], ["b", "dyeA", 0, 0.9, 0.095, 0.5, 0.24, 0.005], ["b", "dyeC", 0, 1.26, 0.095, 0.75, 0.06, 0.005]),
  torch: of(0, ["b", "iron", 0, 1.12, 0.1, 0.04, 0.05, 0.2], ["c", "wood", 0, 1, 0.2, 0.05, 0.34, 0.07], ["s", "ember", 0, 1.3, 0.2, 0.13, 0.22, 0.13]),

  // ---- in the lanes and the square ----
  handcart: of(0.6, ["b", "wood", 0, 0.34, 0, 0.9, 0.06, 0.56], ["b", "pale", 0, 0.4, 0.27, 0.9, 0.18, 0.03], ["b", "pale", 0, 0.4, -0.27, 0.9, 0.18, 0.03], ["c", "dark", 0.1, 0.3, 0.33, 0.6, 0.05, 0.6, T, T], ["c", "dark", 0.1, 0.3, -0.33, 0.6, 0.05, 0.6, T, T], ["b", "wood", -0.75, 0.26, 0.2, 0.7, 0.04, 0.04, 0, 0.22], ["b", "wood", -0.75, 0.26, -0.2, 0.7, 0.04, 0.04, 0, 0.22], row(3, (k) => ["s", "sack", -0.26 + k * 0.26, 0.38, 0, 0.32, 0.3, 0.44])),
  gutter: of(0, ["b", "darkstone", 0, 0, -0.13, 1.02, 0.03, 0.12], ["b", "darkstone", 0, 0, 0.13, 1.02, 0.03, 0.12], ["b", "mud", 0, 0, 0, 1.02, 0.018, 0.15]),
  sidewalk: of(0, ["b", "palestone", -0.26, 0, 0, 0.5, 0.11, 0.56], ["b", "stone", 0.26, 0, 0, 0.5, 0.11, 0.56]),
  crossing: of(0, row(3, (k) => ["b", "stone", 0, 0, -0.42 + k * 0.42, 0.42, 0.13, 0.26, 0.06 * k])),
  wallfountain: of(0.55, ["b", "palestone", 0, 0, 0, 0.95, 0.42, 0.62], ["b", "water", 0, 0.38, 0.03, 0.75, 0.05, 0.42], ["b", "palestone", 0, 0, -0.32, 0.5, 1.05, 0.16], ["s", "stone", 0, 0.62, -0.22, 0.24, 0.24, 0.16], ["b", "water", 0, 0.42, -0.1, 0.05, 0.3, 0.04]),
  planter: of(0.4, ["b", "palestone", 0, 0, 0, 0.7, 0.34, 0.7], ["s", "darkleaf", 0, 0.2, 0, 0.7, 0.8, 0.7], ["s", "flowerA", 0.16, 0.7, 0.18, 0.2, 0.18, 0.2], ["s", "flowerB", -0.18, 0.6, 0.2, 0.2, 0.18, 0.2]),
  brazier: of(0.25, legs(0.24, 0.24, 0.5, 0.04, "iron"), ["c", "iron", 0, 0.48, 0, 0.28, 0.18, 0.42], ["s", "ember", 0, 0.54, 0, 0.32, 0.26, 0.32]),
  goods_cloth: of(0.5, ["b", "dyeA", 0, 0, 0, 1.05, 0.015, 0.75], row(4, (k) => ["c", k % 2 ? "clay" : "white", -0.36 + k * 0.24, 0.01, -0.16, 0.15, 0.17, 0.19]), row(3, (k) => ["b", (["dyeB", "linen", "dyeC"] as const)[k]!, -0.3 + k * 0.3, 0.01, 0.16, 0.22, 0.12, 0.24, 0.1 * k])),
  goods_baskets: of(0.5, basket(-0.32, -0.12, "fruit", 1.1), basket(0.1, -0.2, "cabbage", 1.1), basket(0.42, 0.05, "grain", 1), basket(-0.12, 0.24, "flowerB", 0.95), basket(0.26, 0.4, "fruit", 0.85)),
  clothrack: of(0.55, ["b", "wood", -0.52, 0, 0, 0.05, 1.15, 0.05], ["b", "wood", 0.52, 0, 0, 0.05, 1.15, 0.05], ["b", "wood", 0, 1.1, 0, 1.1, 0.05, 0.05], ["b", "dyeA", -0.33, 0.35, 0, 0.26, 0.76, 0.05], ["b", "dyeC", -0.02, 0.45, 0, 0.26, 0.66, 0.05], ["b", "dyeB", 0.3, 0.3, 0, 0.26, 0.81, 0.05]),

  // ---- the state of the streets ----
  rubbish: of(0, clods(7, 0.3, 0.12, ["filth", "ash", "earth"]), row(9, (k) => ["b", SCRAPS[k % 7]!, 0.55 * j(k, 2), 0.05 + 0.03 * (k % 3), 0.5 * j(k, 5), 0.13, 0.03, 0.06, k * 1.3, 0.5 * j(k)])),
  heap: of(0.45, clods(17, 0.52, 0.42, ["filth", "dung", "ash", "earth", "straw"]), row(14, (k) => ["b", SCRAPS[k % 7]!, 0.7 * j(k, 2), 0.36 - 0.55 * Math.max(Math.abs(j(k, 2)), Math.abs(j(k, 5))), 0.65 * j(k, 5), 0.15, 0.035, 0.07, k * 1.3, 0.8 * j(k)])),
  dung: of(0, row(3, (k) => ["s", "dung", 0.14 * j(k, 2), -0.02, 0.14 * j(k, 4), 0.15, 0.09, 0.14])),
  // Ground worn bare by feet, before a door and all over a yard; and the flags a square is laid with, two tiles each way.
  trodden: of(0, ["g", "earth", 0, 0.004, 0, 1.3, 0, 1.0], ["g", "earth", 0.42, 0.005, 0.2, 0.8, 0, 0.7], ["g", "earth", -0.4, 0.006, -0.18, 0.75, 0, 0.8]),
  paving: of(0, ...row(16, (k): PropPart => ["b", k % 5 === 2 ? "palestone" : k % 3 === 1 ? "darkstone" : "stone", ((k % 4) - 1.5) * 0.5 + (Math.floor(k / 4) % 2 ? 0.08 : -0.08), 0, (Math.floor(k / 4) - 1.5) * 0.5, 0.43 + 0.05 * (k % 2), 0.018 + 0.006 * (k % 3), 0.45])),
  mudpatch: of(0, ["g", "mud", 0, 0.012, 0, 1.25, 0, 0.8], ["g", "water", 0.1, 0.018, 0.03, 0.55, 0, 0.3]),
  slops: of(0, ["g", "filth", 0, 0.012, 0, 0.8, 0, 0.5], ["g", "mud", 0.25, 0.015, 0.12, 0.4, 0, 0.3]),
  stain: of(0, ["b", "filth", -0.2, 0, 0.012, 0.5, 0.34, 0.012], ["b", "moss", 0.22, 0, 0.012, 0.4, 0.22, 0.014], ["b", "filth", 0.05, 0.3, 0.01, 0.16, 0.5, 0.01]),
  broken: of(0, ["b", "pale", -0.12, 0, 0.26, 0.4, 0.2, 0.34, 0.3, 0.2], ["b", "wood", 0.28, 0, 0.34, 0.42, 0.04, 0.09, 0.9], ["b", "wood", 0.16, 0.02, 0.5, 0.36, 0.04, 0.09, -0.5], ["c", "dark", 0.34, 0, 0.16, 0.36, 0.05, 0.36, 0, 0.3]),
  weeds: of(0, row(6, (k) => ["c", k % 2 ? "leaf" : "moss", 0.7 * j(k, 2), 0, 0.12 + 0.12 * j(k, 3), 0.13, 0.26 + 0.12 * j(k), 0.01, k, 0.25 * j(k, 6)])),
  broom: of(0, ["c", "pale", 0, 0.2, 0.1, 0.035, 0.9, 0.035, 0, 0.05], ["c", "straw", 0, 0, 0.1, 0.24, 0.26, 0.08]),
  snowbank: of(0, row(3, (k) => ["s", "snow", -0.36 + k * 0.36, -0.16, 0.2, 0.62, 0.44 + 0.1 * j(k), 0.5])),
} as const satisfies Record<string, PropKind>;

export type PropId = keyof typeof PROPS;
export const PROP_IDS = Object.keys(PROPS) as PropId[];

/** What follows the ground it lies on, up hill and down: beds, fences, paving. The rest stands upright. */
export const PROP_LIES: ReadonlySet<PropId> = new Set(PROP_IDS.filter((k) => /^(fence|wall)_(?!fountain)|^hedge$|_bed$|^(bed_bare|gutter|crossing|paving|boardwalk|trodden|mudpatch|slops|terrace)$/.test(k)));

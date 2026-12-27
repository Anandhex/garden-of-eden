/**
 * The height of the land (G7 Part B), sent with each patch so every adapter draws the same hills: one small integer
 * a tile, in eighths of a tile (0 … HEIGHT_MAX). It is drawing, made from the map and the tile alone (integer noise,
 * the same on every machine), and no rule reads it: walking, sight and travel don't change.
 *
 * Open land rolls gently and rises over hills; water lies lowest, the land sloping down to it over a few tiles; fords
 * and marsh sit just above the water; a bridge's deck stands over it. In a place the land rolls less, and every
 * building's rectangle (and a tile round it) is levelled to one pad so its doors meet the ground. Interiors are flat.
 */
import { fractal, seedOf, valueNoise } from "@garden-of-eden/shared";

export const HEIGHT_MAX = 40;
export type LandKind = "water" | "ford" | "marsh" | "bridge" | "hill" | "road" | "land";

const WATER = 2;
/** How far (tiles) the land slopes down to water, and to the foot of a hill. */
const BANK = 3;
const HILL_R = 2;

export interface HeightCtx {
  seed: number;
  /** What the land is at a tile (anywhere: beyond the patch too). */
  kind: (x: number, y: number) => LandKind;
  /** Open land rolls more than a place. */
  open: boolean;
  /** Open land only (N106): how much a tile belongs to a settlement (1 inside, easing to 0 round it), where the land rolls less. */
  calm?: (x: number, y: number) => number;
  /** Buildings' rectangles, levelled to pads. */
  pads?: Array<{ x: number; y: number; w: number; h: number }>;
  /** The place's size in tiles (a place only): its rim rises into hills round the town. */
  bounds?: { w: number; h: number };
}

const clamp = (v: number) => Math.max(0, Math.min(HEIGHT_MAX, Math.round(v)));

/** The land's own roll and hills at a tile, before water and pads. */
function rise(c: HeightCtx, x: number, y: number): number {
  const roll = fractal(c.seed, x, y, 16) / 1023;
  const calm = c.calm?.(x, y) ?? 0;
  let h = c.open ? 6 + roll * 10 - calm * (1 + roll * 6) : 5 + roll * 4;
  if (c.open && calm < 1) {
    // Hills: how much of the ground round here is hill, so a hill swells rather than steps.
    let n = 0;
    for (let dy = -HILL_R; dy <= HILL_R; dy++) for (let dx = -HILL_R; dx <= HILL_R; dx++) if (c.kind(x + dx, y + dy) === "hill") n++;
    const share = n / (2 * HILL_R + 1) ** 2;
    h += share * (1 - calm) * (8 + (valueNoise(c.seed ^ 0x51ed, x, y, 5) / 1023) * 8);
  }
  return h;
}

/** Tiles to the nearest water within BANK (BANK + 1 when none). */
function toWater(c: HeightCtx, x: number, y: number): number {
  let best = BANK + 1;
  for (let dy = -BANK; dy <= BANK; dy++)
    for (let dx = -BANK; dx <= BANK; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      if (d < best && c.kind(x + dx, y + dy) === "water") best = d;
    }
  return best;
}

/** The height of one tile (eighths of a tile). */
export function heightAt(c: HeightCtx, x: number, y: number): number {
  const pad = c.pads?.find((b) => x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h);
  if (pad) return clamp(landHeight(c, Math.floor(pad.x + pad.w / 2), Math.floor(pad.y + pad.h / 2)));
  return clamp(landHeight(c, x, y));
}

function landHeight(c: HeightCtx, x: number, y: number): number {
  const k = c.kind(x, y);
  if (k === "water") return WATER;
  if (k === "ford") return WATER + 1;
  if (k === "bridge") return WATER + 4;
  let h = rise(c, x, y);
  if (k === "marsh") h = Math.min(h, WATER + 2);
  const d = toWater(c, x, y);
  // The bank: down to just above the water at its edge.
  if (d <= BANK) h = WATER + 1 + (h - WATER - 1) * (d / (BANK + 1));
  return h;
}

/** The heights of a patch, row by row (all 0 inside a building). */
export function patchHeights(c: HeightCtx | null, x0: number, y0: number, w: number, h: number): number[] {
  const out: number[] = [];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) out.push(c ? heightAt(c, x, y) : 0);
  return out;
}

export const heightSeed = (key: string): number => seedOf(`height|${key}`);


// ---------------------------------------------------------------------------------------------------------------
// Relief (Unity client): the same land with real depth. Same unit (eighths of a tile, so 1 = 0.15 m in the 3D client)
// but up to RELIEF_MAX (about 38 m): valleys and rolling hills in the open (tens of metres), a gentle roll inside a
// place (a few metres) rising into hills at its rim, softer banks, and every building's pad blended into the land over
// a few tiles so streets stay walkable and houses sit level. Still drawing only: no rule reads it. `height` (above) is
// unchanged for the other clients.

export const RELIEF_MAX = 255;
/** How far (tiles) the land eases down to water or marsh, and how far a pad blends into the land round it. */
const RELIEF_BANK = 22;
const PAD_BLEND = 4;

const sm = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const n01 = (seed: number, x: number, y: number, cell: number): number => valueNoise(seed, x, y, cell) / 1023;
const reliefClamp = (v: number) => Math.max(0, Math.min(RELIEF_MAX, Math.round(v)));

/** How high one ledge of a crag stands (5 m), and how far (tiles) crags and gorges keep from a road. */
const LEDGE = 34;
const ROAD_CLEAR = 9;

/** A road's bed: how far (tiles) along and across it is levelled, how wide its flat verge is, and how far out its banks ease back into the land. */
const BED = 6;
const VERGE = 1.5;
const ROAD_EASE = 13;

/** The land's own shape at a tile, before water and pads. `wild` is 1 far from roads and settlements, where the ground may break into crags. */
function reliefRise(c: HeightCtx, x: number, y: number, wild: number): number {
  if (c.open) {
    const calm = c.calm?.(x, y) ?? 0;
    const town = 24 + 16 * n01(c.seed ^ 0x6a5, x, y, 34) + 6 * n01(c.seed ^ 0x1c3, x, y, 13);
    if (calm >= 1) return town;
    const big = n01(c.seed ^ 0x9e37, x, y, 64);
    const mid = n01(c.seed ^ 0x51ed, x, y, 19);
    const small = n01(c.seed ^ 0x07a1, x, y, 7);
    const ridge = sm(0, 1, 1 - Math.abs(n01(c.seed ^ 0x0033, x, y, 31) * 2 - 1));
    let h = 22 + 8 * big + 124 * sm(0.3, 0.85, big) * (0.6 + 0.4 * ridge) + 28 * mid + 6 * small;
    let n = 0;
    for (let dy = -HILL_R; dy <= HILL_R; dy++) for (let dx = -HILL_R; dx <= HILL_R; dx++) if (c.kind(x + dx, y + dy) === "hill") n++;
    h += (n / (2 * HILL_R + 1) ** 2) * (30 + 24 * n01(c.seed ^ 0x2b, x, y, 5));
    // Crags: here and there the slope breaks into ledges with a rock face between them.
    const crag = wild * sm(0.42, 0.58, n01(c.seed ^ 0x0c4a6, x, y, 70));
    if (crag > 0) {
      const k = Math.floor(h / LEDGE);
      const f = h / LEDGE - k;
      const ledges = (k + 0.12 * f + 0.88 * sm(0.4, 0.6, f)) * LEDGE;
      h += (ledges - h) * crag;
    }
    return h + (town - h) * sm(0, 1, calm);
  }
  // A place: a gentle roll a few metres across, and the rim lifting into hills.
  let h = 22 + 24 * n01(c.seed ^ 0x6a5, x, y, 30) + 8 * n01(c.seed ^ 0x1c3, x, y, 11) + 2 * n01(c.seed ^ 0x77, x, y, 4);
  if (c.bounds) {
    const r = Math.hypot((x - c.bounds.w / 2) / (c.bounds.w / 2), (y - c.bounds.h / 2) / (c.bounds.h / 2));
    h += sm(0.62, 1.2, r) * (46 + 30 * n01(c.seed ^ 0x3d9, x, y, 24));
  }
  return h;
}

/** Distances (tiles) to the nearest low ground (water, marsh, ford) within RELIEF_BANK and how low it is, and to the nearest road. */
interface Near { d: number; low: number; road: number }

/** Every low or road tile that could matter to a box, and the nearest to a tile of it. */
function nearIn(c: HeightCtx, x0: number, y0: number, x1: number, y1: number): (x: number, y: number) => Near {
  const R = RELIEF_BANK;
  const lows: number[] = [];
  const roads: number[] = [];
  for (let y = y0 - R; y <= y1 + R; y++) for (let x = x0 - R; x <= x1 + R; x++) {
    const k = c.kind(x, y);
    if (k === "water") lows.push(x, y, WATER + 1);
    else if (k === "marsh" || k === "ford") lows.push(x, y, WATER + 3);
    if (k === "road" || k === "bridge" || k === "ford") roads.push(x, y);
  }
  return (x, y) => {
    let d = (R + 1) ** 2;
    let low = 0;
    for (let i = 0; i < lows.length; i += 3) {
      const q = (lows[i]! - x) ** 2 + (lows[i + 1]! - y) ** 2;
      if (q < d) { d = q; low = lows[i + 2]!; }
    }
    let road = (ROAD_CLEAR + 4) ** 2;
    for (let i = 0; i < roads.length; i += 2) {
      const q = (roads[i]! - x) ** 2 + (roads[i + 1]! - y) ** 2;
      if (q < road) road = q;
    }
    return { d: Math.sqrt(d), low, road: Math.sqrt(road) };
  };
}

/** The land before its roads are laid. */
function rawLand(c: HeightCtx, x: number, y: number, near: (x: number, y: number) => Near): number {
  const k = c.kind(x, y);
  if (k === "water") return WATER;
  if (k === "ford") return WATER + 1;
  if (k === "bridge") return WATER + 4;
  if (k === "marsh") return WATER + 3;
  const { d, low, road } = near(x, y);
  const wild = c.open ? sm(ROAD_CLEAR * 0.5, ROAD_CLEAR + 3, road) * (1 - sm(0, 0.5, c.calm?.(x, y) ?? 0)) : 0;
  let h = reliefRise(c, x, y, wild);
  // The land eases down to the water over the bank's width; in a gorge the bank is short and steep, and the rock stands over the water.
  const gorge = wild * sm(0.5, 0.64, n01(c.seed ^ 0x90e6, x, y, 80));
  const bank = RELIEF_BANK - (RELIEF_BANK - 5) * gorge;
  if (gorge > 0) h += gorge * 38;
  if (d <= bank) h = low + (h - low) * sm(0.12 * gorge, 1, d / (bank + 1));
  return h;
}

/**
 * The land with its roads laid, for the tiles of a box. A road is cut into the slope or banked up on it: level from side
 * to side with a flat verge, following the land along its length, and the ground beside it eases back to the hill.
 */
function landIn(c: HeightCtx, x0: number, y0: number, x1: number, y1: number): (x: number, y: number) => number {
  const plain = () => {
    const near = nearIn(c, x0, y0, x1, y1);
    return (x: number, y: number) => rawLand(c, x, y, near);
  };
  if (!c.open) return plain();
  // The roads whose bed can reach the box, and all the road their own level is taken from.
  const out = ROAD_EASE + BED / 2;
  const roads: Array<[number, number]> = [];
  for (let y = y0 - out; y <= y1 + out; y++) for (let x = x0 - out; x <= x1 + out; x++) if (isWay(c.kind(x, y))) roads.push([x, y]);
  if (roads.length === 0) return plain();
  const far = nearIn(c, x0 - out - BED, y0 - out - BED, x1 + out + BED, y1 + out + BED);
  const raws = new Map<number, number>();
  const raw = (x: number, y: number): number => {
    const key = (y - y0 + 512) * 2048 + (x - x0 + 512);
    let v = raws.get(key);
    if (v === undefined) raws.set(key, (v = rawLand(c, x, y, far)));
    return v;
  };
  // A road tile's level: the mean of all the road within BED of it, which is the same from one side of the road to the other.
  const levels = roads.map(() => -1);
  const level = (i: number): number => {
    if (levels[i]! >= 0) return levels[i]!;
    const [rx, ry] = roads[i]!;
    let n = 0;
    let sum = 0;
    for (let dy = -BED; dy <= BED; dy++) for (let dx = -BED; dx <= BED; dx++) {
      if (dx * dx + dy * dy > BED * BED || !isWay(c.kind(rx + dx, ry + dy))) continue;
      n++;
      sum += raw(rx + dx, ry + dy);
    }
    return (levels[i] = sum / n);
  };
  return (x, y) => {
    const h = raw(x, y);
    const k = c.kind(x, y);
    if (k !== "road" && k !== "land" && k !== "hill") return h;
    const calm = c.calm?.(x, y) ?? 0;
    let d = Infinity;
    for (const [rx, ry] of roads) d = Math.min(d, (rx - x) ** 2 + (ry - y) ** 2);
    d = Math.sqrt(d);
    // In a settlement the land is gentle already, and its houses set the level.
    const hold = (1 - sm(VERGE, ROAD_EASE, d)) * (1 - sm(0.5, 1, calm));
    if (hold <= 0) return h;
    let wsum = 0;
    let bed = 0;
    for (let i = 0; i < roads.length; i++) {
      const w = 1 - (Math.hypot(roads[i]![0] - x, roads[i]![1] - y) - d) / (BED / 2);
      if (w <= 0) continue;
      wsum += w;
      bed += w * level(i);
    }
    return h + (bed / wsum - h) * hold;
  };
}

const isWay = (k: LandKind): boolean => k === "road" || k === "bridge" || k === "ford";

/** The relief of one tile (eighths of a tile, 0 … RELIEF_MAX). */
export function reliefAt(c: HeightCtx, x: number, y: number, landAt: (x: number, y: number) => number = (px, py) => landIn(c, px, py, px, py)(px, py)): number {
  const land = landAt(x, y);
  if (!c.pads || c.pads.length === 0) return reliefClamp(land);
  // Pads: a building's rectangle and a tile round it are level at the height of its middle; beyond, the pad fades into
  // the land over PAD_BLEND tiles (weights from every pad near, so a street between two houses has no seam).
  let wsum = 0;
  let hsum = 0;
  for (const b of c.pads) {
    const dx = Math.max(b.x - 1 - x, 0, x - (b.x + b.w));
    const dy = Math.max(b.y - 1 - y, 0, y - (b.y + b.h));
    const d = Math.hypot(dx, dy);
    if (d > PAD_BLEND) continue;
    const padH = landAt(Math.floor(b.x + b.w / 2), Math.floor(b.y + b.h / 2));
    if (d === 0) return reliefClamp(padH);
    const w = (1 - sm(0, PAD_BLEND, d)) ** 3;
    wsum += w;
    hsum += w * padH;
  }
  if (wsum === 0) return reliefClamp(land);
  const mix = Math.min(1, wsum);
  return reliefClamp((hsum / wsum) * mix + land * (1 - mix));
}

/** The relief of a patch, row by row (nothing inside a building). */
export function patchRelief(c: HeightCtx | null, x0: number, y0: number, w: number, h: number): number[] {
  const out: number[] = [];
  if (!c) return out;
  // Each tile's kind is asked about many times by its neighbours: remember within the patch.
  const memo = new Map<number, LandKind>();
  const cc: HeightCtx = {
    ...c,
    kind: (x, y) => {
      const key = (y + 100000) * 200003 + (x + 100000);
      let k = memo.get(key);
      if (k === undefined) { k = c.kind(x, y); memo.set(key, k); }
      return k;
    },
  };
  const within = landIn(cc, x0, y0, x0 + w - 1, y0 + h - 1);
  const pads = new Map<string, number>();
  const landAt = (x: number, y: number): number => {
    if (x >= x0 && y >= y0 && x < x0 + w && y < y0 + h) return within(x, y);
    // The middle of a building over the patch's edge.
    const key = `${x},${y}`;
    let v = pads.get(key);
    if (v === undefined) pads.set(key, (v = landIn(cc, x, y, x, y)(x, y)));
    return v;
  };
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) out.push(reliefAt(cc, x, y, landAt));
  return out;
}

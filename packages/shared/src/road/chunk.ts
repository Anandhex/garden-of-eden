import { boundsOf, cumulative, pointAt } from "./geometry.js";
import { fractal, rand1024, valueNoise } from "./noise.js";
import { CHUNK } from "./scale.js";
import { wildPoiIn, type WildPoi } from "./wilds.js";
import { Ground, type Anchor, type Footprint, type RiverPath, type RoadData, type RoadPath, type RoadPlace } from "./types.js";

/**
 * A chunk of the open road (N26): `CHUNK × CHUNK` tiles of the land between places, made from the road data
 * and nothing else. It is a pure function of `(data, cx, cy)`: the server makes it to check a step, the browser
 * makes it to draw, and they agree because nothing here is random and nothing is floating-point-sensitive in a
 * threshold. Everything is drawn in global tile coordinates and clipped to the chunk, never per chunk with local
 * choices, so chunk edges line up.
 */
export interface Chunk {
  cx: number;
  cy: number;
  /** Row by row: `tiles[y * CHUNK + x]` is a `Ground` kind. */
  tiles: Uint8Array;
}

interface Boxed<T> {
  item: T;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Index {
  roads: Array<Boxed<RoadPath> & { cum: number[] }>;
  rivers: Array<Boxed<RiverPath>>;
  footprints: Array<Boxed<Footprint>>;
  places: Array<Boxed<RoadPlace>>;
  roadById: Map<string, RoadPath & { cum: number[] }>;
}

const indexes = new WeakMap<RoadData, Index>();

function indexOf(data: RoadData): Index {
  let ix = indexes.get(data);
  if (ix) return ix;
  const roads = data.roads.map((r) => {
    const b = boundsOf(r.pts, 6);
    return { item: r, ...b, cum: cumulative(r.pts) };
  });
  const roadById = new Map(roads.map((r) => [r.item.id, { ...r.item, cum: r.cum }]));
  ix = {
    roads,
    rivers: data.rivers.map((r) => ({ item: r, ...boundsOf(r.pts, r.half + 4) })),
    footprints: data.footprints.map((f) => ({ item: f, x0: f.x0 - 1, y0: f.y0 - 1, x1: f.x1 + 1, y1: f.y1 + 1 })),
    places: data.places.map((p) => ({ item: p, ...(isWorkings(p) ? boundsOf([p.at, ...minePath(p)], 8) : { x0: p.at.x - 6, y0: p.at.y - 6, x1: p.at.x + 6, y1: p.at.y + 6 }) })),
    roadById,
  };
  indexes.set(data, ix);
  return ix;
}

/** Anchors farther than this from a chunk's middle can't be the nearest to any of its tiles (places are closer together than that). */
const ANCHOR_REACH = 9000;
/** Farmland lies within this many tiles of a place. */
const FARMLAND = 900;

const hits = (b: { x0: number; y0: number; x1: number; y1: number }, x0: number, y0: number, x1: number, y1: number) => b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1;

/** The land's own tile at a point, by the terrain of the nearest place (bent by noise) and a roll. */
function land(seed: number, terrain: string, x: number, y: number, open: boolean): number {
  const r = rand1024(seed + 7, x, y);
  const wood = fractal(seed + 11, x, y, 40);
  switch (terrain) {
    case "forest": {
      // Dense in the middle of a wood, thin at its edge; a clearing now and then.
      const chance = Math.max(0, ((wood - 250) * 45) / 100);
      return r < chance ? Ground.tree : r > 1010 ? Ground.rock : Ground.grass;
    }
    case "hills": {
      if (r < 52) return Ground.rock;
      if (r < 110) return Ground.tree;
      return wood > 430 ? Ground.hill : Ground.grass;
    }
    case "marsh": {
      const pool = fractal(seed + 13, x, y, 30);
      if (pool > 820 && r < 700) return Ground.water;
      if (r < 120) return Ground.reeds;
      if (r < 140) return Ground.tree;
      return wood > 380 ? Ground.marsh : Ground.grass;
    }
    case "coast": {
      const shore = fractal(seed + 17, x, y, 60);
      if (shore > 780 && r < 500) return Ground.water;
      if (r < 80) return Ground.reeds;
      if (r < 100) return Ground.tree;
      return shore > 420 ? Ground.sand : Ground.grass;
    }
    case "valley":
      return r < 70 ? Ground.tree : r < 78 ? Ground.rock : open && wood > 450 ? Ground.field : Ground.grass;
    case "desert": {
      // Dunes and stony flats; now and then a spring with palms round it, and gardens near a place.
      const spring = fractal(seed + 13, x, y, 30);
      if (spring > 850) return r < 620 ? Ground.water : Ground.reeds;
      if (spring > 800) return r < 330 ? Ground.tree : r < 480 ? Ground.reeds : Ground.grass;
      if (r < 9) return Ground.rock;
      if (r < 16) return Ground.tree;
      return open && wood > 620 ? Ground.field : wood < 330 ? Ground.dry : Ground.sand;
    }
    case "snow": {
      const chance = Math.max(0, ((wood - 480) * 60) / 100);
      if (r < chance) return Ground.tree;
      if (r > 1006) return Ground.rock;
      return open && wood > 380 && wood < 440 ? Ground.field : wood > 330 ? Ground.snow : Ground.heath;
    }
    case "mountain": {
      if (r < 95) return Ground.rock;
      if (r < 95 + Math.max(0, (480 - wood) >> 1)) return Ground.tree;
      return wood > 640 ? Ground.snow : wood > 400 ? Ground.scree : wood > 320 ? Ground.hill : Ground.grass;
    }
    case "steppe":
      return r < 5 ? Ground.tree : r < 9 ? Ground.rock : open && wood > 560 ? Ground.field : wood > 330 ? Ground.dry : Ground.grass;
    case "moor": {
      const pool = fractal(seed + 13, x, y, 30);
      if (pool > 830 && r < 700) return Ground.water;
      if (pool > 720) return r < 90 ? Ground.reeds : Ground.marsh;
      if (r < 24) return Ground.rock;
      if (r < 34) return Ground.tree;
      return wood > 320 ? Ground.heath : Ground.grass;
    }
    case "jungle": {
      const pool = fractal(seed + 13, x, y, 30);
      if (pool > 850 && r < 700) return Ground.water;
      const chance = Math.max(0, ((wood - 180) * 70) / 100);
      return r < chance ? Ground.tree : r > 1014 ? Ground.rock : r > 990 ? Ground.reeds : Ground.grass;
    }
    case "volcanic": {
      // Warm pools, black ground on the slopes, rich fields where it has weathered.
      const pool = fractal(seed + 13, x, y, 24);
      if (pool > 870 && r < 700) return Ground.water;
      if (r < 58) return Ground.rock;
      if (r < 58 + Math.max(0, (430 - wood) >> 2)) return Ground.tree;
      return wood > 450 ? Ground.ash : open && wood < 400 ? Ground.field : Ground.grass;
    }
    case "badlands":
      return r < 64 ? Ground.rock : r < 74 ? Ground.tree : open && wood < 300 ? Ground.field : wood > 380 ? Ground.red : Ground.dry;
    case "lakeland": {
      const lake = fractal(seed + 13, x, y, 48);
      if (lake > 690) return Ground.water;
      if (lake > 650 && r < 420) return Ground.reeds;
      return r < 70 ? Ground.tree : r < 78 ? Ground.rock : open && wood > 480 ? Ground.field : Ground.grass;
    }
    default:
      // plains
      return r < 28 ? Ground.tree : r < 33 ? Ground.rock : open && wood > 400 ? Ground.field : Ground.grass;
  }
}

/** The terrain of the nearest anchor to a point (and its squared distance), with the point bent by broad noise so borders wander. */
function terrainNear(seed: number, anchors: Anchor[], x: number, y: number): { terrain: string; d: number } {
  const wx = x + ((valueNoise(seed + 31, x, y, 700) - 512) * 420) / 512;
  const wy = y + ((valueNoise(seed + 37, x, y, 700) - 512) * 420) / 512;
  let best = { terrain: "plains", d: Infinity };
  for (const a of anchors) {
    const d = (a.x - wx) * (a.x - wx) + (a.y - wy) * (a.y - wy);
    if (d < best.d) best = { terrain: a.terrain, d };
  }
  return best;
}

/** The country at a tile, as `land` has it: the terrain of the nearest settlement, with a wandering border. */
export const countryTerrain = (data: Pick<RoadData, "seed" | "anchors">, x: number, y: number): string => terrainNear(data.seed | 0, data.anchors, x, y).terrain;

/** How the country is drawn on a map (N126): grass, wood, hills, marsh, shore or farmland; and (N131) desert, snow, crags, ash, heath, dry grass, red rock or lake. */
export type CountryKind = "g" | "w" | "h" | "m" | "s" | "f" | "d" | "n" | "k" | "a" | "e" | "y" | "r" | "l";

/** The country at a point, broadly: the same terrain and noise `land` rolls its tiles by, without the rolls. For the player's map, a cell at a time. */
export function countryKindAt(data: RoadData, x: number, y: number): CountryKind {
  const seed = data.seed | 0;
  const here = terrainNear(seed, data.anchors, x, y);
  const wood = fractal(seed + 11, x, y, 40);
  const open = here.d < FARMLAND * FARMLAND;
  switch (here.terrain) {
    case "forest":
      return wood > 400 ? "w" : "g";
    case "hills":
      return wood > 430 ? "h" : "g";
    case "marsh":
      return wood > 380 ? "m" : "g";
    case "coast":
      return fractal(seed + 17, x, y, 60) > 420 ? "s" : "g";
    case "valley":
      return open && wood > 450 ? "f" : "g";
    case "desert":
      return open && wood > 620 ? "f" : wood < 330 ? "y" : "d";
    case "snow":
      return wood > 640 ? "w" : wood > 330 ? "n" : "e";
    case "mountain":
      return wood > 640 ? "n" : wood > 400 ? "k" : "h";
    case "steppe":
      return open && wood > 560 ? "f" : wood > 330 ? "y" : "g";
    case "moor":
      return fractal(seed + 13, x, y, 30) > 720 ? "m" : wood > 320 ? "e" : "g";
    case "jungle":
      return wood > 330 ? "w" : "g";
    case "volcanic":
      return wood > 450 ? "a" : open && wood < 400 ? "f" : "g";
    case "badlands":
      return wood > 380 ? "r" : "y";
    case "lakeland":
      return fractal(seed + 13, x, y, 48) > 690 ? "l" : open && wood > 480 ? "f" : "g";
    default:
      return open && wood > 400 ? "f" : "g";
  }
}

export function chunkAt(data: RoadData, cx: number, cy: number): Chunk {
  const ix = indexOf(data);
  const seed = data.seed | 0;
  const X0 = cx * CHUNK;
  const Y0 = cy * CHUNK;
  const X1 = X0 + CHUNK - 1;
  const Y1 = Y0 + CHUNK - 1;
  const tiles = new Uint8Array(CHUNK * CHUNK);
  const set = (x: number, y: number, g: number) => {
    if (x >= X0 && x <= X1 && y >= Y0 && y <= Y1) tiles[(y - Y0) * CHUNK + (x - X0)] = g;
  };
  const get = (x: number, y: number): number => (x >= X0 && x <= X1 && y >= Y0 && y <= Y1 ? tiles[(y - Y0) * CHUNK + (x - X0)]! : 255);

  // 1. The land. Anchors that could be the nearest anywhere in this chunk (the centre's nearest plus slack for the noise bend).
  const mx = X0 + CHUNK / 2;
  const my = Y0 + CHUNK / 2;
  const near = data.anchors.filter((a) => (a.x - mx) * (a.x - mx) + (a.y - my) * (a.y - my) <= ANCHOR_REACH * ANCHOR_REACH);
  const anchors = near.length > 0 ? near : data.anchors;
  const cell = 8;
  for (let gy = Y0; gy <= Y1; gy += cell) {
    for (let gx = X0; gx <= X1; gx += cell) {
      const here = terrainNear(seed, anchors, gx + cell / 2, gy + cell / 2);
      // Farmland near the places people live.
      const open = here.d < FARMLAND * FARMLAND;
      for (let y = gy; y < gy + cell; y++) for (let x = gx; x < gx + cell; x++) set(x, y, land(seed, here.terrain, x, y, open));
    }
  }

  // 2. Rivers: banks first, so a river's water is never covered by another's bank.
  const rivers = ix.rivers.filter((r) => hits(r, X0, Y0, X1, Y1));
  const stamp = (x: number, y: number, radius: number, paint: (x: number, y: number) => void) => {
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= radius * radius) paint(x + dx, y + dy);
  };
  /** Visit every tile along a polyline (half-tile steps), skipping the stretches that can't reach the chunk. */
  const along = (pts: Array<{ x: number; y: number }>, margin: number, each: (x: number, y: number) => void) => {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      if (Math.max(a.x, b.x) + margin < X0 || Math.min(a.x, b.x) - margin > X1 || Math.max(a.y, b.y) + margin < Y0 || Math.min(a.y, b.y) - margin > Y1) continue;
      const n = Math.max(1, Math.ceil(Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) * 2));
      for (let k = 0; k <= n; k++) each(Math.round(a.x + ((b.x - a.x) * k) / n), Math.round(a.y + ((b.y - a.y) * k) / n));
    }
  };
  for (const r of rivers) {
    along(r.item.pts, r.item.half + 3, (x, y) =>
      stamp(x, y, r.item.half + 2, (px, py) => {
        const g = get(px, py);
        if (g === 255 || g === Ground.water) return;
        const roll = rand1024(seed + 19, px, py);
        set(px, py, roll < 380 ? Ground.reeds : roll < 700 ? Ground.sand : Ground.grass);
      }),
    );
  }
  for (const r of rivers) along(r.item.pts, r.item.half + 1, (x, y) => stamp(x, y, r.item.half, (px, py) => set(px, py, Ground.water)));

  // 3. Roads over everything: on water, a bridge (main road) or a ford.
  const roads = ix.roads.filter((r) => hits(r, X0, Y0, X1, Y1));
  for (const r of roads) {
    const bridge = r.item.main ? Ground.bridge : Ground.ford;
    const radius = r.item.main ? 2 : 1;
    along(r.item.pts, radius + 1, (x, y) =>
      stamp(x, y, radius, (px, py) => {
        const g = get(px, py);
        if (g === 255) return;
        set(px, py, g === Ground.water ? bridge : g === Ground.bridge || g === Ground.ford ? g : Ground.road);
      }),
    );
  }

  // 4. Places beside the road (under the settlements, which are drawn over them).
  for (const p of ix.places.filter((q) => hits(q, X0, Y0, X1, Y1))) decorate(p.item, ix, set, get);

  // 4b. The wild place in this chunk, if any (N27): drawn whole inside its own chunk.
  const wild = wildPoiIn(data, cx, cy);
  if (wild) drawWild(wild, set, get);

  // 5. Settlements: a block of town inside a wall, a gate for each road.
  for (const f of ix.footprints.filter((q) => hits(q, X0, Y0, X1, Y1))) {
    const fp = f.item;
    for (let y = Math.max(Y0, fp.y0); y <= Math.min(Y1, fp.y1); y++) {
      for (let x = Math.max(X0, fp.x0); x <= Math.min(X1, fp.x1); x++) {
        const border = x === fp.x0 || x === fp.x1 || y === fp.y0 || y === fp.y1;
        set(x, y, border ? Ground.wall : rand1024(seed + 23, x, y) < 380 ? Ground.thatch : Ground.town);
      }
    }
    for (const g of Object.values(fp.gates)) set(g.x, g.y, Ground.gate);
  }
  return { cx, cy, tiles };
}

/** Draw a place beside the road into the chunk (clipped by `set`). */
function decorate(p: RoadPlace, ix: Index, set: (x: number, y: number, g: number) => void, get: (x: number, y: number) => number): void {
  const { x, y } = p.at;
  switch (p.kind) {
    case "milestone":
      return set(x, y, Ground.milestone);
    case "signpost":
      return set(x, y, Ground.signpost);
    case "shrine": {
      set(x, y, Ground.shrine);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) if (get(x + dx, y + dy) !== Ground.road) set(x + dx, y + dy, Ground.yard);
      return;
    }
    case "farmstead": {
      for (let dy = -3; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) if (get(x + dx, y + dy) !== Ground.road && get(x + dx, y + dy) !== 255) set(x + dx, y + dy, Ground.yard);
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 1; dx++) set(x + dx, y + dy, Ground.farmhouse);
      return;
    }
    case "tollgate": {
      // A bar across both verges, the road itself left open.
      const road = ix.roadById.get(p.road);
      if (!road) return;
      const a = pointAt(road.pts, road.cum, p.t - 2);
      const b = pointAt(road.pts, road.cum, p.t + 2);
      const len = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) || 1;
      const nx = -(b.y - a.y) / len;
      const ny = (b.x - a.x) / len;
      for (const side of [-1, 1]) for (let k = 4; k <= 8; k++) {
        const bx = Math.round(p.on.x + nx * k * side);
        const by = Math.round(p.on.y + ny * k * side);
        if (get(bx, by) !== 255) set(bx, by, Ground.bar);
      }
      set(p.at.x, p.at.y, Ground.signpost);
      return;
    }
    case "bridge":
    case "ferry": {
      // A keeper's hut on the bank.
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) set(x + dx, y + dy, Ground.farmhouse);
      return;
    }
    case "waystation":
      return set(x, y, Ground.signpost);
    case "stones":
      for (const [dx, dy] of [[0, 0], [2, 0], [-2, 1], [1, 2], [-1, -2]] as const) set(x + dx, y + dy, Ground.stones);
      return;
    case "ruin":
      for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
        const edge = Math.abs(dx) === 3 || Math.abs(dy) === 2;
        if (edge && (dx + dy) % 3 !== 0) set(x + dx, y + dy, Ground.ruin);
        else if (!edge) set(x + dx, y + dy, Ground.yard);
      }
      return;
    case "cave":
      for (let dy = -2; dy <= 0; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Ground.rock);
      set(x, y, Ground.cave);
      set(x, y + 1, Ground.grass);
      return;
    case "herbs":
      for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) if (get(x + dx, y + dy) !== Ground.road) set(x + dx, y + dy, Ground.herbs);
      return;
    case "ore":
      for (const [dx, dy] of [[0, 0], [1, 0], [0, -1], [-1, 0]] as const) set(x + dx, y + dy, Ground.ore);
      return;
    case "woods":
    case "mine":
    case "watchpost":
      if (isWorkings(p)) return drawWorkings(p, set, get);
      // A path off the road to it, and a sign where it leaves.
      for (let k = 0; k <= 6; k++) set(Math.round(p.on.x + ((x - p.on.x) * k) / 6), Math.round(p.on.y + ((y - p.on.y) * k) / 6), Ground.path);
      set(x, y, p.kind === "mine" ? Ground.cave : p.kind === "watchpost" ? Ground.farmhouse : Ground.path);
      return;
  }
}

/** A settlement's own working mine, where its miners go to work (not the old mine that is a dungeon). */
export const isWorkings = (p: Pick<RoadPlace, "id" | "kind">): boolean => p.kind === "mine" && p.id.startsWith("workings:");

/** The hill a working mine goes into: its mouth is in the south face, at the place's own tile. */
export const mineHill = (p: Pick<RoadPlace, "at">): { x: number; y: number; w: number; h: number } => ({ x: p.at.x - 4, y: p.at.y - 3, w: 8, h: 3 });

/** The way from the road to a working mine's mouth: straight there, or round the hill when the road runs behind it. */
export function minePath(p: Pick<RoadPlace, "at" | "on">): Array<{ x: number; y: number }> {
  const { at, on } = p;
  const front = { x: at.x, y: at.y + 1 };
  if (on.y >= at.y - 1) return [on, front];
  const side = on.x < at.x ? -1 : 1;
  const x = at.x + 6 * side;
  return [on, ...(Math.abs(on.x - at.x) > 6 && (on.x - at.x) * side > 0 ? [] : [{ x, y: at.y - 5 }]), { x, y: at.y + 1 }, front];
}

function drawWorkings(p: RoadPlace, set: (x: number, y: number, g: number) => void, get: (x: number, y: number) => number): void {
  const { x, y } = p.at;
  const taken = new Set<number>([255, Ground.road, Ground.bridge, Ground.ford, Ground.water]);
  const put = (tx: number, ty: number, g: number) => {
    if (!taken.has(get(tx, ty))) set(tx, ty, g);
  };
  const hill = mineHill(p);
  // The trodden yard before the mouth, and the hill itself.
  for (let dy = 0; dy <= 4; dy++) for (let dx = -5; dx <= 5; dx++) put(x + dx, y + dy, Ground.yard);
  const way = minePath(p);
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]!;
    const b = way[i]!;
    const n = Math.max(1, 2 * Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)));
    for (let k = 0; k <= n; k++) put(Math.round(a.x + ((b.x - a.x) * k) / n), Math.round(a.y + ((b.y - a.y) * k) / n), Ground.path);
  }
  for (let ty = hill.y; ty < hill.y + hill.h; ty++) for (let tx = hill.x; tx < hill.x + hill.w; tx++) put(tx, ty, Ground.rock);
  // What has been brought out, in a heap to each side.
  for (const [dx, dy] of [[-5, 1], [-5, 2], [5, 1], [5, 2]] as const) put(x + dx, y + dy, Ground.ore);
  put(x, y, Ground.cave);
}

/** Draw a wild place (N27) into its chunk. */
function drawWild(w: WildPoi, set: (x: number, y: number, g: number) => void, get: (x: number, y: number) => number): void {
  const { x, y } = w;
  switch (w.kind) {
    case "grove":
      // A ring of old trees round a clearing, with a way in from the south.
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const r2 = dx * dx + dy * dy;
        if (r2 <= 6) set(x + dx, y + dy, Ground.grass);
        else if (r2 <= 16 && !(dx === 0 && dy > 0)) set(x + dx, y + dy, Ground.tree);
      }
      return;
    case "hut":
      for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) if (get(x + dx, y + dy) !== 255) set(x + dx, y + dy, Ground.yard);
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) set(x + dx, y + dy, Ground.farmhouse);
      return;
    default:
      // The same marks as their roadside kin.
      return decorate({ id: w.id, kind: w.kind, name: w.name, road: "", t: 0, at: { x, y }, on: { x, y } } as RoadPlace, EMPTY_INDEX, set, get);
  }
}

const EMPTY_INDEX: Index = { roads: [], rivers: [], footprints: [], places: [], roadById: new Map() };

/** The tile kind at a global tile, from a chunk already made (`undefined` if the tile is outside it). */
export function groundIn(chunk: Chunk, x: number, y: number): number | undefined {
  const lx = x - chunk.cx * CHUNK;
  const ly = y - chunk.cy * CHUNK;
  return lx < 0 || ly < 0 || lx >= CHUNK || ly >= CHUNK ? undefined : chunk.tiles[ly * CHUNK + lx];
}

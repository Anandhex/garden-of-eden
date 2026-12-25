import { siteMap, VILLAGE_SIZE, type SiteMap } from "../../web/sites.js";
import { CHUNK, Ground, cumulative, pointAt, valueNoise, type Footprint, type Plot, type RiverPath, type RoadData, type RoadPath, type RoadPlace, type RoadPoint } from "@garden-of-eden/shared";
import type { Tile } from "../../web/map.js";
import type { Realm } from "../realm/types.js";
import type { AreaId } from "../schedule.js";
import { localitiesNear } from "./localities.js";

/**
 * One open world (N106): every settlement's own map, at its true size, set down on the road's global tile grid. The realm's road data
 * draws a place as a small block (13×9 for a hamlet); that block, its gates and the lengths of its roads stay what the simulation reads,
 * so nothing here changes a journey or a seeded world. What the player walks on and sees is the real map laid over the block:
 *
 * - `x0, y0` is where the map's tile 0, 0 lies on the grid: centred on the block, slid a few tiles when a road or river that only passes
 *   by would clip its edge.
 * - each road that crosses its rim is joined to the nearest street by a lane, and the ring of trees round the map is opened.
 * - a river that would run through it goes round, and what stood beside the road under it (the path to the woods, a signpost) moves out.
 * - its fields, laid out round the block, lie round the real map.
 *
 * All of it is worked out from the road data and the place's map, on demand for the places near the player, and never saved.
 */
export interface Way {
  /** The road, and the settlement at its other end (null: a road that only passes, or an inn's lane). */
  road: string;
  to: string | null;
  /** The last tile inside the rim, and the first outside (global tiles). */
  at: RoadPoint;
  out: RoadPoint;
  /** How far along the road (tiles from its `a` end) it leaves the map. */
  t: number;
}

export interface PlacedMap {
  /** A settlement's id, or `<settlement>:<area>` for its woods, a camp or a mine's mouth out on the land (N117, localities.ts). */
  id: string;
  site: string;
  area: AreaId;
  map: SiteMap;
  /** Its rectangle on the global grid (inclusive). */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  ways: Way[];
  /** Tiles of the map drawn and walked otherwise than the map says, by `y * w + x`: lanes to the roads, the opened rim. */
  over: Map<number, Tile>;
  /** The building on each tile (index + 1), 0 for none. */
  built: Uint16Array;
  /** 1 on the open ground along its rim that is left as the country round it, so a place has no straight edge. */
  wild: Uint8Array;
  /** Counts up each time a place is set down, so a view knows to draw it again. */
  rev: number;
}

/** What `placed.ts` keeps on the server's land (ground.ts). */
export interface OpenGround {
  /** The road data chunks are made from: the realm's, with rivers and roadside places moved clear of the maps set down. */
  draw: RoadData;
  placed: Map<string, PlacedMap>;
  /** The tracks from the roads to the woods and mines set down (N117), and the ids of the signs and marks they stand in for. */
  tracks?: Map<string, { path?: RoadPath; place?: string }>;
}

export interface LandLike extends OpenGround {
  data: RoadData;
  chunks: Map<string, unknown>;
  footprints: Map<string, Footprint>;
  placesAt: Map<string, RoadPlace[]>;
}

let revs = 0;
/** Maps kept set down before the far ones are lifted, and how far is far (tiles from the player to the map's middle). */
const KEEP_PLACED = 20;
const FAR = 1500;
const made = new WeakMap<SiteMap, { data: RoadData; p: PlacedMap }>();
/** Tiles a passing road is kept clear of a map's rim. */
const CLEAR = 3;
/** The farthest a map slides off the middle of its block. */
const SLIDE = 14;
/** Roadside things that follow the road out when a map covers them; the rest are left out. */
const MOVES = new Set<RoadPlace["kind"]>(["woods", "mine", "signpost", "farmstead", "shrine", "waystation"]);

export const inRect = (r: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad;

/** Does a polyline come within `pad` tiles of a rectangle? (Clipped segment by segment.) */
export function lineMeets(pts: RoadPoint[], r: { x0: number; y0: number; x1: number; y1: number }, pad: number): boolean {
  const [x0, y0, x1, y1] = [r.x0 - pad, r.y0 - pad, r.x1 + pad, r.y1 + pad];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    let lo = 0;
    let hi = 1;
    let hit = true;
    for (const [p, d, min, max] of [[a.x, b.x - a.x, x0, x1], [a.y, b.y - a.y, y0, y1]] as const) {
      if (d === 0) {
        if (p < min || p > max) hit = false;
        continue;
      }
      const u = (min - p) / d;
      const v = (max - p) / d;
      lo = Math.max(lo, Math.min(u, v));
      hi = Math.min(hi, Math.max(u, v));
    }
    if (hit && lo <= hi) return true;
  }
  return false;
}

/** The placed map a global tile is in, if any. */
export function placedAt(land: OpenGround, x: number, y: number): PlacedMap | undefined {
  for (const p of land.placed.values()) if (inRect(p, x, y)) return p;
  return undefined;
}

/** A placed map's tile (local coordinates), lanes and opened rim included; undefined off the map. */
export function tileIn(p: PlacedMap, lx: number, ly: number): Tile | undefined {
  return p.over.get(ly * p.map.w + lx) ?? p.map.tiles[ly]?.[lx];
}

export const isSolidTile = (t: Tile | undefined): boolean => t === undefined || t === "tree" || t === "wall" || t === "water";

const AS_GROUND: Record<Tile, number> = { grass: Ground.grass, path: Ground.path, water: Ground.water, tree: Ground.tree, wall: Ground.wall, door: Ground.gate };
/** A place's tile as a kind of ground, for everything that reads the land by `groundAt`. */
export const groundOfTile = (t: Tile | undefined): number => (t === undefined ? Ground.grass : AS_GROUND[t]);

/** The most a place's map reaches from its middle, before it is made. */
function reachOf(realm: Realm, f: Footprint): { x: number; y: number } {
  const size = VILLAGE_SIZE[f.kind] ?? VILLAGE_SIZE.village!;
  const scale = realm.settlements[f.id]?.mapScale ?? 2;
  const grown = realm.settlements[f.id]?.mapGrown;
  const more = (total: number | undefined, first: number) => (total === undefined ? 0 : Math.max(0, total - Math.round(first * scale)));
  return { x: (size.w * scale) / 2 + SLIDE + more(grown?.w, size.w), y: (size.h * scale) / 2 + SLIDE + more(grown?.h, size.h) };
}

/**
 * Set down the maps of the places whose edge could be within `reach` tiles of a point, and lift the ones far behind once there are many. `make`: false when only
 * looking (the view): a place whose map was never made is left for the player's next step, because making it fixes its layout in the realm.
 */
export function placeNear(realm: Realm, land: LandLike, at: RoadPoint, reach: number, make = true): void {
  for (const f of land.data.footprints) {
    const cx = (f.x0 + f.x1) >> 1;
    const cy = (f.y0 + f.y1) >> 1;
    const dx = Math.abs(cx - at.x);
    const dy = Math.abs(cy - at.y);
    if (dx > 1200 || dy > 1200) continue;
    const far = reachOf(realm, f);
    if (dx > far.x + reach || dy > far.y + reach) continue;
    if (land.placed.size >= KEEP_PLACED) for (const p of [...land.placed.values()]) if (Math.abs((p.x0 + p.x1) / 2 - at.x) > FAR || Math.abs((p.y0 + p.y1) / 2 - at.y) > FAR) land.placed.delete(p.id);
    laySettlement(realm, land, f, make);
  }
  localitiesNear(realm, land, at, reach, make);
}

/** One settlement's map set down as it is now; undefined when it was never made and `make` is false. */
export function laySettlement(realm: Realm, land: LandLike, f: Footprint, make: boolean): PlacedMap | undefined {
  const s = realm.settlements[f.id];
  if (!s || (!make && !s.mapFrozen)) return undefined;
  const map = siteMap(s, "village", realm);
  if (land.placed.get(f.id)?.map !== map) setDown(land, f, map);
  return land.placed.get(f.id);
}

/** Put a locality's map down (N117), with the track that leads to it. */
export function setLocality(land: LandLike, p: PlacedMap, track: { path?: RoadPath; place?: string }): void {
  land.placed.set(p.id, p);
  (land.tracks ??= new Map()).set(p.id, track);
  redraw(land);
}

/** Take one up again: its gang is gone, or its settlement has grown over it. */
export function liftLocality(land: LandLike, id: string): void {
  if (!land.placed.delete(id)) return;
  land.tracks?.delete(id);
  redraw(land);
}

/** A locality's map laid with its corner at a tile, joined to its track. */
export function placeLocality(data: RoadData, site: string, area: AreaId, map: SiteMap, corner: RoadPoint, path?: RoadPath): PlacedMap {
  const p = blank(site, area, map, corner.x, corner.y);
  if (path) {
    crossings(p, path);
    const streets = streetsOf(p);
    for (const w of p.ways) lane(p, w, streets, 1);
  }
  leaveWild(p, data.seed, 1, 4);
  return p;
}

/** A map at its corner, its houses marked and its ring of trees opened. */
function blank(site: string, area: AreaId, map: SiteMap, x0: number, y0: number): PlacedMap {
  const p: PlacedMap = { id: area === "village" ? site : `${site}:${area}`, site, area, map, x0, y0, x1: x0 + map.w - 1, y1: y0 + map.h - 1, ways: [], over: new Map(), built: new Uint16Array(map.w * map.h), wild: new Uint8Array(map.w * map.h), rev: ++revs };
  map.buildings.forEach((b, i) => {
    for (let y = Math.max(0, b.y); y < Math.min(map.h, b.y + b.h); y++) for (let x = Math.max(0, b.x); x < Math.min(map.w, b.x + b.w); x++) p.built[y * map.w + x] = i + 1;
  });
  openRim(p);
  return p;
}

function setDown(land: LandLike, f: Footprint, map: SiteMap): void {
  const hit = made.get(map);
  const p = hit?.data === land.data ? hit.p : placeOf(land.data, f, map);
  made.set(map, { data: land.data, p });
  land.placed.set(f.id, p);
  redraw(land);
}

/** Where a place's map lies, its ways out and its lanes. Pure: the same data and map, the same answer. */
export function placeOf(data: RoadData, f: Footprint, map: SiteMap): PlacedMap {
  const passing = data.roads.filter((r) => r.a !== f.id && r.b !== f.id);
  // By its first map, so a place that has grown outwards (web/outgrow.ts) stays where it was and the new streets lie round it.
  const { core } = map;
  const bx = ((f.x0 + f.x1) >> 1) - (core.w >> 1);
  const by = ((f.y0 + f.y1) >> 1) - (core.h >> 1);
  const at = (dx: number, dy: number) => ({ x0: bx + dx, y0: by + dy, x1: bx + dx + core.w - 1, y1: by + dy + core.h - 1 });
  const near = at(0, 0);
  const roads = passing.filter((r) => lineMeets(r.pts, near, SLIDE + 6));
  const rivers = data.rivers.filter((r) => lineMeets(r.pts, near, SLIDE + r.half + 6));
  const clips = (r: ReturnType<typeof at>) => roads.filter((x) => lineMeets(x.pts, r, CLEAR)).length * 4 + rivers.filter((x) => lineMeets(x.pts, r, x.half + 2)).length;
  let best = { r: near, n: clips(near) };
  for (let d = 1; d <= SLIDE && best.n > 0; d++) {
    for (const [dx, dy] of [[0, -d], [0, d], [-d, 0], [d, 0], [-d, -d], [d, -d], [-d, d], [d, d]] as const) {
      const r = at(dx, dy);
      const n = clips(r);
      if (n < best.n) best = { r, n };
    }
  }
  const p = blank(f.id, "village", map, best.r.x0 - core.x, best.r.y0 - core.y);
  for (const r of data.roads) crossings(p, r);
  const streets = streetsOf(p);
  for (const w of p.ways) lane(p, w, streets, data.roads.find((r) => r.id === w.road)?.main ? 2 : 1);
  leaveWild(p, data.seed);
  return p;
}

/** The open ground along the rim, in to a wandering line, stays the country's own: only what the rim's grass leads to, never by a house. */
function leaveWild(p: PlacedMap, seed: number, least = 4, more = 12): void {
  const { w, h } = p.map;
  const rim = (x: number, y: number) => Math.min(x, y, w - 1 - x, h - 1 - y);
  const open = (x: number, y: number): boolean => {
    const t = tileIn(p, x, y);
    if (t !== "grass" && t !== "tree") return false;
    if (rim(x, y) > least + (valueNoise(seed ^ 0x2e1d, p.x0 + x, p.y0 + y, 11) * more) / 1023) return false;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (p.built[(y + dy) * w + x + dx] && x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) return false;
    return true;
  };
  const stack: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h || p.wild[y * w + x] || !open(x, y)) return;
    p.wild[y * w + x] = 1;
    stack.push(y * w + x);
  };
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) visit(x, y);
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) visit(x, y);
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i - x) / w;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
}

/** What the country's tile is on a place's rim: its grass, crops and trees run on; roads, water and what stands by them do not. */
const RUNS_ON = new Set<number>([Ground.tree, Ground.reeds, Ground.sand, Ground.field, Ground.hill, Ground.marsh, Ground.snow, Ground.scree, Ground.ash, Ground.heath, Ground.dry, Ground.red]);
export const groundAtRim = (g: number): number => (RUNS_ON.has(g) ? g : Ground.grass);

/** The ring of trees round a map becomes open ground, a tree left here and there. */
function openRim(p: PlacedMap): void {
  const { w, h, tiles } = p.map;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x > 0 && y > 0 && x < w - 1 && y < h - 1) continue;
    if (tiles[y]![x] === "tree" && ((x * 7 + y * 13) ^ (x * y)) % 6 !== 0) p.over.set(y * w + x, "grass");
  }
}

/** Every place a road crosses the map's rim. */
function crossings(p: PlacedMap, r: RoadPath): void {
  if (!lineMeets(r.pts, p, 1)) return;
  const cum = cumulative(r.pts);
  const len = cum.at(-1)!;
  let was: { x: number; y: number; in: boolean } | null = null;
  const n = Math.ceil(len * 2);
  for (let k = 0; k <= n; k++) {
    const t = Math.min(len, k / 2);
    const q = pointAt(r.pts, cum, t);
    const here = { x: Math.round(q.x), y: Math.round(q.y), in: false };
    if (was && was.x === here.x && was.y === here.y) continue;
    here.in = inRect(p, here.x, here.y);
    if (was && was.in !== here.in) {
      const [inside, outside] = here.in ? [here, was] : [was, here];
      const to = r.a === p.id ? r.b : r.b === p.id ? r.a : null;
      p.ways.push({ road: r.id, to: r.id.startsWith("spur:") ? null : to, at: { x: inside.x, y: inside.y }, out: { x: outside.x, y: outside.y }, t });
    }
    was = here;
  }
}

/** The map's own network of streets: the made ground that can be walked from its gate road without crossing grass. */
function streetsOf(p: PlacedMap): Uint8Array {
  const { w, h, tiles, start } = p.map;
  const out = new Uint8Array(w * h);
  const street = (x: number, y: number) => {
    const t = tiles[y]?.[x];
    return t === "path" || (t === "door" && p.built[y * w + x] === 0);
  };
  // From the gate road: the start tile, or the made tile nearest it.
  let from = { x: start.x, y: start.y };
  if (!street(from.x, from.y)) {
    let best = Infinity;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.abs(x - start.x) + Math.abs(y - start.y);
      if (d < best && street(x, y)) {
        best = d;
        from = { x, y };
      }
    }
  }
  const stack = [from.y * w + from.x];
  out[stack[0]!] = 1;
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const j = (y + dy) * w + x + dx;
      if (x + dx < 0 || x + dx >= w || out[j] || !street(x + dx, y + dy)) continue;
      out[j] = 1;
      stack.push(j);
    }
  }
  return out;
}

/** A lane from where a road crosses the rim to the nearest street: the cheapest way over open ground, round buildings, water and walls. */
function lane(p: PlacedMap, way: Way, streets: Uint8Array, radius: number): void {
  const { w, h } = p.map;
  const start = (way.at.y - p.y0) * w + (way.at.x - p.x0);
  const costOf = (i: number): number => {
    if (p.built[i]) return Infinity;
    const x = i % w;
    const t = tileIn(p, x, (i - x) / w);
    return t === "path" ? 1 : t === "grass" ? 2 : t === "tree" ? 3 : Infinity;
  };
  // It makes for the street by the town's wall (or a little way in), not for the stub that ends at the rim, so it slants in as a road does.
  const depth = (x: number, y: number) => Math.min(x, y, w - 1 - x, h - 1 - y);
  let deep = 6;
  for (let x = w >> 1, y = 0; y < Math.min(24, h >> 2); y++) if (tileIn(p, x + 12, y) === "wall" && !p.built[y * w + x + 12]) deep = Math.max(6, y - 2);
  // Dijkstra with a bucket for each whole cost.
  // Straight steps cost 10 a point and slanting ones 14, so a lane cuts across to the street instead of following the rim.
  const best = new Map<number, number>([[start, 0]]);
  const prev = new Map<number, number>();
  const buckets: number[][] = [[start]];
  let end = -1;
  for (let c = 0; c < buckets.length && end < 0; c++) {
    for (const i of buckets[c] ?? []) {
      if (best.get(i) !== c) continue;
      const x = i % w;
      const y = (i - x) / w;
      if (streets[i] && depth(x, y) >= deep) {
        end = i;
        break;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        const cost = c + costOf(j) * (dx !== 0 && dy !== 0 ? 14 : 10);
        if (!Number.isFinite(cost) || cost >= (best.get(j) ?? Infinity)) continue;
        best.set(j, cost);
        prev.set(j, i);
        (buckets[cost] ??= []).push(j);
      }
    }
  }
  if (end < 0) return;
  for (let i: number | undefined = end; i !== undefined; i = prev.get(i)) {
    const x = i % w;
    const y = (i - x) / w;
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius + 1 || x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
      const j = (y + dy) * w + x + dx;
      const t = tileIn(p, x + dx, y + dy);
      if (!p.built[j] && (t === "grass" || t === "tree")) p.over.set(j, "path");
    }
  }
}

// ---- What the land draws round the maps ----

/** Make the road data chunks are drawn from again, for the maps now set down, and forget the chunks made before. */
function redraw(land: LandLike): void {
  let { rivers, places } = land.data;
  for (const p of land.placed.values()) {
    if (p.area !== "village") continue; // set down clear of them
    rivers = rivers.map((r) => goRound(r, p));
    places = moveOut(land.data, places, p);
  }
  // Woods and mines that lie on the land (N117) have a track to them, and are walked into: no mark by the road stands for them.
  const tracks = [...(land.tracks?.entries() ?? [])].filter(([id]) => land.placed.has(id)).map(([, t]) => t);
  const stood = new Set(tracks.flatMap((t) => (t.place ? [t.place] : [])));
  if (stood.size > 0) places = places.filter((p) => !stood.has(p.id));
  const paths = tracks.flatMap((t) => (t.path ? [t.path] : []));
  land.draw = { ...land.data, rivers, places, ...(paths.length > 0 ? { roads: [...land.data.roads, ...paths] } : {}) };
  land.chunks.clear();
  land.placesAt.clear();
  for (const p of places) {
    const k = `${Math.floor(p.on.x / CHUNK)},${Math.floor(p.on.y / CHUNK)}`;
    (land.placesAt.get(k) ?? land.placesAt.set(k, []).get(k)!).push(p);
  }
}

/** A river's course round a map it would run through: along the rim's outside, the shorter way. */
export function goRound(r: RiverPath, p: { x0: number; y0: number; x1: number; y1: number }): RiverPath {
  const pad = r.half + 4;
  if (!lineMeets(r.pts, p, pad)) return r;
  const box = { x0: p.x0 - pad - 1, y0: p.y0 - pad - 1, x1: p.x1 + pad + 1, y1: p.y1 + pad + 1 };
  const cum = cumulative(r.pts);
  const len = cum.at(-1)!;
  const inside = (t: number) => {
    const q = pointAt(r.pts, cum, t);
    return inRect(box, q.x, q.y);
  };
  let first = -1;
  let last = -1;
  for (let t = 0; t <= len; t += 2) if (inside(t)) {
    if (first < 0) first = t;
    last = t;
  }
  if (first < 0) return r;
  const before = r.pts.filter((_, i) => cum[i]! < first);
  const after = r.pts.filter((_, i) => cum[i]! > last);
  // A river that rises or ends under the map does so at its edge.
  if (before.length === 0 || after.length === 0) {
    const kept = before.length > 0 ? before : after;
    return { ...r, pts: kept.length > 1 ? kept : [] };
  }
  const W = box.x1 - box.x0;
  const H = box.y1 - box.y0;
  const round = 2 * (W + H);
  /** The nearest point of the box's edge, as a distance clockwise from its top left. */
  const onEdge = (q: RoadPoint): number => {
    const x = Math.max(box.x0, Math.min(box.x1, q.x));
    const y = Math.max(box.y0, Math.min(box.y1, q.y));
    const d = [y - box.y0, box.x1 - x, box.y1 - y, x - box.x0];
    const side = d.indexOf(Math.min(...d));
    return side === 0 ? x - box.x0 : side === 1 ? W + y - box.y0 : side === 2 ? W + H + box.x1 - x : 2 * W + H + box.y1 - y;
  };
  const edge = (e: number): RoadPoint => {
    const v = ((e % round) + round) % round;
    if (v <= W) return { x: box.x0 + v, y: box.y0 };
    if (v <= W + H) return { x: box.x1, y: box.y0 + v - W };
    if (v <= 2 * W + H) return { x: box.x1 - (v - W - H), y: box.y1 };
    return { x: box.x0, y: box.y1 - (v - 2 * W - H) };
  };
  const from = onEdge(pointAt(r.pts, cum, first));
  const to = onEdge(pointAt(r.pts, cum, last));
  const cw = (((to - from) % round) + round) % round;
  const way = cw <= round - cw ? cw : cw - round;
  const steps = Math.max(1, Math.ceil(Math.abs(way) / 12));
  const bend: RoadPoint[] = [];
  for (let k = 0; k <= steps; k++) {
    const e = edge(from + (way * k) / steps);
    // It wanders a little, away from the walls only.
    const swell = Math.round(3 + 3 * Math.sin((from + (way * k) / steps) / 17));
    bend.push({ x: e.x + (e.x <= box.x0 ? -swell : e.x >= box.x1 ? swell : 0), y: e.y + (e.y <= box.y0 ? -swell : e.y >= box.y1 ? swell : 0) });
  }
  return { ...r, pts: [...before, ...bend, ...after] };
}

/** What stands beside the road under a map moves out along its road, each a little farther than the last. */
export function moveOut(data: RoadData, places: RoadPlace[], p: PlacedMap): RoadPlace[] {
  const under = (q: RoadPlace) => inRect(p, q.at.x, q.at.y, 3) || inRect(p, q.on.x, q.on.y, 1);
  if (!places.some(under)) return places;
  const next = new Map<string, number>();
  const out: RoadPlace[] = [];
  for (const q of places) {
    if (!under(q)) {
      out.push(q);
      continue;
    }
    const road = data.roads.find((r) => r.id === q.road);
    const ways = p.ways.filter((w) => w.road === q.road);
    if (!road || !MOVES.has(q.kind) || (ways.length === 0 && q.kind !== "waystation")) continue;
    if (q.kind === "waystation") {
      // An inn's sign keeps its place on the road; only its side changes when the inn's own map is there.
      out.push({ ...q, at: { x: 2 * q.on.x - q.at.x, y: 2 * q.on.y - q.at.y } });
      continue;
    }
    const cum = cumulative(road.pts);
    const outward = road.a === p.id || (road.b !== p.id && q.t * 2 > road.length) ? 1 : -1;
    const rim = outward > 0 ? Math.max(...ways.map((w) => w.t)) : Math.min(...ways.map((w) => w.t));
    const k = next.get(road.id) ?? 1;
    next.set(road.id, k + 1);
    const t = rim + outward * 14 * k;
    if (t < 1 || t > road.length - 1) continue;
    const on = pointAt(road.pts, cum, t);
    const ahead = pointAt(road.pts, cum, Math.min(road.length, t + 3));
    const back = pointAt(road.pts, cum, Math.max(0, t - 3));
    const len = Math.hypot(ahead.x - back.x, ahead.y - back.y) || 1;
    const off = Math.max(4, Math.min(14, Math.hypot(q.at.x - q.on.x, q.at.y - q.on.y)));
    for (const side of k % 2 === 0 ? [-1, 1] : [1, -1]) {
      const at = { x: Math.round(on.x - ((ahead.y - back.y) / len) * off * side), y: Math.round(on.y + ((ahead.x - back.x) / len) * off * side) };
      if (inRect(p, at.x, at.y, 3)) continue;
      out.push({ ...q, t: Math.round(t), on: { x: Math.round(on.x), y: Math.round(on.y) }, at });
      break;
    }
  }
  return out;
}

/** A place's fields where they lie in the open world: laid out round its block, moved out to lie round its real map. */
export function fieldsRound(plots: Plot[], land: OpenGround & { footprints: Map<string, Footprint> }, site: string): Plot[] {
  const p = land.placed.get(site);
  const f = land.footprints.get(site);
  if (!p || !f) return plots;
  const shift = (v: number, size: number, lo: number, hi: number, toLo: number, toHi: number) => (v + size / 2 < lo ? v - (lo - toLo) : v + size / 2 > hi ? v + (toHi - hi) : v);
  return plots.map((q) => ({ ...q, x: shift(q.x, q.w, f.x0, f.x1, p.x0, p.x1), y: shift(q.y, q.h, f.y0, f.y1, p.y0, p.y1) }));
}


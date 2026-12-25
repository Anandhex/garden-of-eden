import { CHUNK, Ground, chunkAt, chunkOf, cumulative, isOpenGround, isSolidGround, project, type Chunk, type Footprint, type RoadData, type RoadPath, type RoadPlace, type RoadPoint } from "@garden-of-eden/shared";
import type { Realm } from "../realm/types.js";
import { roadDataOf } from "./generateRoads.js";
import { groveTree } from "./localities.js";
import { groundAtRim, groundOfTile, isSolidTile, placedAt, tileIn, type OpenGround } from "./placed.js";

/**
 * The server's view of the land (N26): chunks made on demand from the road data (the same `chunkAt` the browser
 * runs) and kept while they are near, plus the indexes a step needs: which gate a tile is, which places are near.
 */

interface Land extends OpenGround {
  data: RoadData;
  chunks: Map<string, Chunk>;
  gates: Map<string, string>;
  byRoad: Map<string, RoadPath & { cum: number[] }>;
  footprints: Map<string, Footprint>;
  placesAt: Map<string, RoadPlace[]>;
  roadsAt: Map<string, Set<string>>;
}

const lands = new WeakMap<RoadData, Land>();
/** Chunks kept per world: the nine round the player and a few behind. */
const KEEP = 36;

export function landOf(realm: Realm): Land {
  const data = roadDataOf(realm);
  let land = lands.get(data);
  if (!land) {
    const gates = new Map<string, string>();
    for (const f of data.footprints) for (const g of Object.values(f.gates)) gates.set(`${g.x},${g.y}`, f.id);
    const byRoad = new Map(data.roads.map((r) => [r.id, { ...r, cum: cumulative(r.pts) }]));
    const placesAt = new Map<string, RoadPlace[]>();
    for (const p of data.places) {
      const k = `${chunkOf(p.on.x)},${chunkOf(p.on.y)}`;
      (placesAt.get(k) ?? placesAt.set(k, []).get(k)!).push(p);
    }
    const roadsAt = new Map<string, Set<string>>();
    for (const r of data.roads) for (const q of r.pts) {
      const k = `${chunkOf(q.x)},${chunkOf(q.y)}`;
      (roadsAt.get(k) ?? roadsAt.set(k, new Set()).get(k)!).add(r.id);
    }
    land = { data, draw: data, placed: new Map(), chunks: new Map(), gates, byRoad, footprints: new Map(data.footprints.map((f) => [f.id, f])), placesAt, roadsAt };
    lands.set(data, land);
  }
  return land;
}

/** A chunk, made once and kept. */
export function chunkOfLand(land: Land, cx: number, cy: number): Chunk {
  const key = `${cx},${cy}`;
  let c = land.chunks.get(key);
  if (c) {
    // Most recently used last.
    land.chunks.delete(key);
    land.chunks.set(key, c);
    return c;
  }
  c = chunkAt(land.draw, cx, cy);
  land.chunks.set(key, c);
  if (land.chunks.size > KEEP) land.chunks.delete(land.chunks.keys().next().value!);
  return c;
}

/** The kind of tile at a global tile. */
export function groundAt(land: Land, x: number, y: number): number {
  // In a settlement whose real map is set down here (N106), that map's tile.
  const p = placedAt(land, x, y);
  if (p && !p.wild[(y - p.y0) * p.map.w + x - p.x0]) return groundOfTile(tileIn(p, x - p.x0, y - p.y0));
  const c = chunkOfLand(land, chunkOf(x), chunkOf(y));
  const g = c.tiles[(y - c.cy * CHUNK) * CHUNK + (x - c.cx * CHUNK)]!;
  // The woods of a place (N117) don't stop at their edge.
  if ((isOpenGround(g) || (p && isOpenGround(groundAtRim(g)))) && groveTree(land, x, y)) return Ground.tree;
  return p ? groundAtRim(g) : g;
}

/** Tiles a crop can't stand on once fields are moved round the real maps (N106): a settlement's own ground, roads and water. */
export function cropless(land: Land, x: number, y: number): boolean {
  if (land.placed.size === 0) return false;
  if (placedAt(land, x, y)) return true;
  const g = groundAt(land, x, y);
  return g === Ground.road || g === Ground.bridge || g === Ground.ford || g === Ground.water || g === Ground.path || g === Ground.farmhouse;
}

export function walkableAt(land: Land, x: number, y: number): boolean {
  const p = placedAt(land, x, y);
  return p && !p.wild[(y - p.y0) * p.map.w + x - p.x0] ? !isSolidTile(tileIn(p, x - p.x0, y - p.y0)) : !isSolidGround(groundAt(land, x, y));
}

/** The settlement whose gate is at this tile, if any. */
export const gateAt = (land: Land, x: number, y: number): string | undefined => land.gates.get(`${x},${y}`);

/** Places beside the road within `r` tiles of a point (looks in the chunks round it). */
export function placesNear(land: Land, p: RoadPoint, r: number): RoadPlace[] {
  const out: RoadPlace[] = [];
  const cx = chunkOf(p.x);
  const cy = chunkOf(p.y);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const pl of land.placesAt.get(`${cx + dx},${cy + dy}`) ?? []) if (Math.hypot(pl.on.x - p.x, pl.on.y - p.y) <= r) out.push(pl);
  return out;
}

/** The nearest road to a point within `within` tiles: which, how far along it, how far off. */
export function nearestRoad(land: Land, p: RoadPoint, within = 40): { road: RoadPath & { cum: number[] }; t: number; d: number } | null {
  let best: { road: RoadPath & { cum: number[] }; t: number; d: number } | null = null;
  const cx = chunkOf(p.x);
  const cy = chunkOf(p.y);
  const ids = new Set<string>();
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const id of land.roadsAt.get(`${cx + dx},${cy + dy}`) ?? []) ids.add(id);
  for (const id of ids) {
    const r = land.byRoad.get(id)!;
    const pr = project(r.pts, r.cum, p);
    if (pr.d <= within && (!best || pr.d < best.d)) best = { road: r, t: pr.t, d: pr.d };
  }
  return best;
}

export { Ground };

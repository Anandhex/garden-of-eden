import { hash2, seedOf, tileOf, landOfKind } from "@garden-of-eden/shared";
import { unitFor } from "../dice.js";
import { hasLand, regionIdAt, WILD_CELL } from "../ecology/model.js";
import { REALM_H, REALM_W } from "../realm/generate.js";
import { roadDataOf } from "../road/generateRoads.js";
import type { Realm, Terrain } from "../realm/types.js";
import type { Feature, WaterKind } from "./roster.js";

/**
 * Land cells (N79 decision 1): the whole realm map cut into a grid of `WILD_CELL` chunks a side (2,048 tiles, about a third
 * of a day's walk), the same cells N60's wild regions use. Every cell is made once, from the seed and the settlements: its
 * terrain (the country of the nearest place, as the road map draws it), its waters (rivers from the road data, lakes and
 * pools by the dice, the sea on a coast), its features (peaks, caves, old woods, barrows), and its owner: the place whose
 * land (N60 region) it is, or none for the wild. Herds, bands, stands and deposits live in cells.
 */
export const CELL_TILES = WILD_CELL * 64;

export interface Cell {
  /** `cx:cy`. */
  id: string;
  cx: number;
  cy: number;
  terrain: Terrain;
  /** The N60 region it is part of: a place's id, or the wild region `wild:cx:cy`. */
  region: string;
  /** The place whose land it is, or null for the wild. */
  owner: string | null;
  /** The places that stand in it. */
  places: string[];
  waters: WaterKind[];
  features: Feature[];
}

export const cellKey = (cx: number, cy: number): string => `${cx}:${cy}`;
export const cellOfTile = (t: number): number => Math.floor(t / CELL_TILES);
/** The grid's size in cells. */
export const gridSize = (): { cols: number; rows: number } => ({ cols: Math.ceil(tileOf(REALM_W) / CELL_TILES), rows: Math.ceil(tileOf(REALM_H) / CELL_TILES) });

/** The country at a tile: the terrain of the nearest place, as the road map's anchors give it. */
function terrainAt(realm: Realm, x: number, y: number): Terrain {
  let best: Terrain = "plains";
  let d = Infinity;
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    const e = (tileOf(s.pos.x) - x) ** 2 + (tileOf(s.pos.y) - y) ** 2;
    if (e < d) {
      d = e;
      best = s.terrain;
    }
  }
  return best;
}

/** Lakes and pools by country (a share of cells). */
const LAKE: Record<Terrain, number> = { forest: 0.25, valley: 0.3, hills: 0.2, plains: 0.12, coast: 0.1, marsh: 0.5, desert: 0.06, snow: 0.3, mountain: 0.2, steppe: 0.1, moor: 0.35, jungle: 0.3, volcanic: 0.25, badlands: 0.03, lakeland: 0.95 };
/** Barrows and old battlefields: plains and hills hold the most. */
const BARROW: Record<Terrain, number> = { plains: 0.14, hills: 0.12, valley: 0.06, forest: 0.05, marsh: 0.06, coast: 0.05, desert: 0.14, snow: 0.08, mountain: 0.06, steppe: 0.2, moor: 0.18, jungle: 0.1, volcanic: 0.05, badlands: 0.12, lakeland: 0.05 };
const CAVES: Record<Terrain, number> = { hills: 0.55, coast: 0.25, forest: 0.15, valley: 0.1, plains: 0.05, marsh: 0.03, desert: 0.18, snow: 0.2, mountain: 0.65, steppe: 0.04, moor: 0.12, jungle: 0.15, volcanic: 0.5, badlands: 0.6, lakeland: 0.05 };

/** Every cell of the realm, made from the seed and the settlements (no dice spent from any other stream). */
export function makeCells(realm: Realm): Record<string, Cell> {
  const { cols, rows } = gridSize();
  // Which cells a river runs through: the road map's rivers, point by point.
  const rivers = new Set<string>();
  try {
    for (const r of roadDataOf(realm).rivers) for (const p of r.pts) rivers.add(cellKey(cellOfTile(p.x), cellOfTile(p.y)));
  } catch {
    // A realm too small for a road map (some tests) has no rivers drawn: lakes and the dice give it water.
  }
  const placesIn = new Map<string, string[]>();
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    if (!hasLand(s)) continue;
    const k = cellKey(cellOfTile(tileOf(s.pos.x)), cellOfTile(tileOf(s.pos.y)));
    (placesIn.get(k) ?? placesIn.set(k, []).get(k)!).push(s.id);
  }
  const out: Record<string, Cell> = {};
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const id = cellKey(cx, cy);
      const mx = cx * CELL_TILES + CELL_TILES / 2;
      const my = cy * CELL_TILES + CELL_TILES / 2;
      const terrain = terrainAt(realm, mx, my);
      const region = regionIdAt(realm, mx, my);
      const places = placesIn.get(id) ?? [];
      // A cell with a place in it is that place's land even when its middle is nearer another's.
      const owner = region.startsWith("wild:") ? (places[0] ?? null) : region;
      const u = (what: string) => unitFor(realm.seed, "wild-cell", id, what);
      const waters: WaterKind[] = [];
      if (rivers.has(id)) waters.push("river");
      if (u("lake") < LAKE[terrain]) waters.push("lake");
      if (terrain === "marsh") waters.push("marsh");
      if (terrain === "coast") waters.push("coast");
      // Brooks run through most country; a place always has one at least (its people fish somewhere).
      if (!waters.includes("river") && terrain !== "coast" && (owner || u("stream") < (landOfKind(terrain).dry ? 0.15 : 0.5))) waters.push("stream");
      const features: Feature[] = [...waters];
      if (waters.length > 0) features.push("water");
      if (landOfKind(terrain).high && u("peaks") < (terrain === "mountain" ? 0.8 : 0.4)) features.push("peaks");
      if (u("caves") < CAVES[terrain]) features.push("caves");
      if (u("barrow") < BARROW[terrain]) features.push("barrow");
      out[id] = { id, cx, cy, terrain, region: owner && region.startsWith("wild:") ? owner : region, owner, places, waters, features };
    }
  }
  // The deep wild: no place's land in the cell or next to it. Old woods are forest there.
  for (const c of Object.values(out)) {
    const near = neighbours(out, c).some((n) => n.owner !== null);
    if (c.owner === null && !near) {
      c.features.push("deep");
      if ((c.terrain === "forest" || c.terrain === "jungle") && unitFor(realm.seed, "wild-cell", c.id, "oldwood") < 0.6) c.features.push("oldwood");
    }
  }
  return out;
}

/** The up to eight cells round one. */
export function neighbours(cells: Record<string, Cell>, c: Pick<Cell, "cx" | "cy">): Cell[] {
  const out: Cell[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) {
    const n = cells[cellKey(c.cx + dx, c.cy + dy)];
    if (n) out.push(n);
  }
  return out;
}

/** The cell a point of the road map (tiles) lies in. */
export const cellAt = (cells: Record<string, Cell>, x: number, y: number): Cell | undefined => cells[cellKey(cellOfTile(x), cellOfTile(y))];

/** The cell a place stands in. */
export const homeCell = (cells: Record<string, Cell>, pos: { x: number; y: number }): Cell | undefined => cellAt(cells, tileOf(pos.x), tileOf(pos.y));

/** How far (tiles) a cell's middle is from a place: a place's land reaches CATCHMENT. */
export function cellDistance(c: Pick<Cell, "cx" | "cy">, pos: { x: number; y: number }): number {
  return Math.hypot(c.cx * CELL_TILES + CELL_TILES / 2 - tileOf(pos.x), c.cy * CELL_TILES + CELL_TILES / 2 - tileOf(pos.y));
}

/** A stable unit number for a cell and a key, without the dice of any stream (for tie-breaks). */
export const cellHash = (seed: number, c: Pick<Cell, "cx" | "cy">, what: string): number => (hash2((seed ^ seedOf(what)) | 0, c.cx, c.cy) >>> 0) / 2 ** 32;


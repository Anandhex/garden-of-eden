import type { RoadPoint } from "@garden-of-eden/shared";
import { Ground, groundAt, walkableAt, type landOf } from "./ground.js";
import { placedAt } from "./placed.js";
import { wayToWork } from "./leaving.js";

/**
 * Where a place's fishers work (N124): the banks of the water nearest to where its people go out, a pool of the marsh or the shore or a
 * river. Read off the land itself, so whoever is fishing always stands on dry ground with water before them.
 */
type Land = ReturnType<typeof landOf>;

export interface Bank extends RoadPoint {
  facing: "n" | "e" | "s" | "w";
  /** How they come to it, from the first of the banks. */
  way: RoadPoint[];
  /** A step along the bank, where there is water before them too: they shift between the two. */
  next?: RoadPoint & { facing: Bank["facing"] };
}

export interface Shore {
  /** Where they leave their place. */
  gate: RoadPoint;
  /** The first of the banks: they walk there, and then along to their own. */
  at: RoadPoint;
  banks: Bank[];
}

/** How far from the gate they go for water, how far along its banks they spread, and the most banks kept (the rest of a big crew are out on the water). */
const FAR = 160;
const SPREAD = 22;
const MOST = 24;
/** Water tiles within four of a bank for it to be water worth fishing. */
const WORTH = 14;

const SIDES = [["n", 0, -1], ["e", 1, 0], ["s", 0, 1], ["w", -1, 0]] as const;

const inTown = (land: Land, site: string, x: number, y: number): boolean => {
  if (placedAt(land, x, y)) return true;
  const f = land.placed.has(site) ? undefined : land.footprints.get(site);
  return !!f && x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1;
};

const isWater = (land: Land, x: number, y: number) => !placedAt(land, x, y) && groundAt(land, x, y) === Ground.water;

/** The side of a dry tile the water is on, if someone could stand there and fish. */
function sideOfWater(land: Land, site: string, x: number, y: number): Bank["facing"] | null {
  if (inTown(land, site, x, y) || !walkableAt(land, x, y)) return null;
  const g = groundAt(land, x, y);
  if (g === Ground.road || g === Ground.bridge || g === Ground.ford) return null;
  for (const [side, dx, dy] of SIDES) if (isWater(land, x + dx, y + dy) && isWater(land, x + 2 * dx, y + 2 * dy)) return side;
  return null;
}

function worthIt(land: Land, x: number, y: number): boolean {
  let n = 0;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (isWater(land, x + dx, y + dy) && ++n >= WORTH) return true;
  return false;
}

/** Can they go straight there over open country: neither through the town nor through water? */
function clearWay(land: Land, site: string, a: RoadPoint, b: RoadPoint): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
  for (let i = 1; i < n; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / n);
    const y = Math.round(a.y + ((b.y - a.y) * i) / n);
    if (isWater(land, x, y) || (i > 1 && inTown(land, site, x, y))) return false;
  }
  return true;
}

/** The tiles `r` away from a point, all the way round. */
function* ring(c: RoadPoint, r: number): Generator<RoadPoint> {
  if (r === 0) yield c;
  for (let i = -r; i < r; i++) {
    yield { x: c.x + i, y: c.y - r };
    yield { x: c.x + r, y: c.y + i };
    yield { x: c.x - i, y: c.y + r };
    yield { x: c.x - r, y: c.y - i };
  }
}

function look(land: Land, site: string): Shore | null {
  const placed = land.placed.get(site);
  const f = land.footprints.get(site);
  // Out by the way their town's crowd has them leave (leaving.ts).
  const gates = placed ? [wayToWork(placed, land.draw, `workings:${site}`)?.out] : Object.values(f?.gates ?? {});
  let found: { gate: RoadPoint; at: RoadPoint; r: number } | null = null;
  for (const gate of gates) {
    if (!gate) continue;
    search: for (let r = 1; r <= FAR && (!found || r < found.r); r++) {
      for (const p of ring(gate, r)) {
        if (!sideOfWater(land, site, p.x, p.y) || !worthIt(land, p.x, p.y) || !clearWay(land, site, gate, p)) continue;
        found = { gate, at: p, r };
        break search;
      }
    }
  }
  if (!found) return null;
  const { gate, at } = found;
  // On foot from there along the dry ground, nearest first: round a pool, never over it.
  const from = new Map<string, RoadPoint | null>([[`${at.x},${at.y}`, null]]);
  const queue: RoadPoint[] = [at];
  const banks: Bank[] = [];
  // Room between them to throw a net.
  const crowded = (p: RoadPoint) => banks.some((b) => [b, b.next].some((q) => q && Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) < 2));
  for (let i = 0; i < queue.length && banks.length < MOST; i++) {
    const p = queue[i]!;
    const facing = crowded(p) ? null : sideOfWater(land, site, p.x, p.y);
    if (facing) {
      const way: RoadPoint[] = [];
      for (let q: RoadPoint | null = p; q; q = from.get(`${q.x},${q.y}`) ?? null) way.unshift(q);
      const bank: Bank = { ...p, facing, way };
      for (const [, dx, dy] of SIDES) {
        const q = { x: p.x + dx, y: p.y + dy };
        const side = crowded(q) ? null : sideOfWater(land, site, q.x, q.y);
        if (side) {
          bank.next = { ...q, facing: side };
          break;
        }
      }
      banks.push(bank);
    }
    for (const [, dx, dy] of SIDES) {
      const q = { x: p.x + dx, y: p.y + dy };
      const key = `${q.x},${q.y}`;
      if (from.has(key) || Math.max(Math.abs(q.x - at.x), Math.abs(q.y - at.y)) > SPREAD || !walkableAt(land, q.x, q.y) || inTown(land, site, q.x, q.y)) continue;
      from.set(key, p);
      queue.push(q);
    }
  }
  return { gate, at, banks };
}

const known = new WeakMap<Land, Map<string, { key: string; shore: Shore | null }>>();

/** The water a place's fishers go to, or null when there is none in reach. Looked for once, and again when the ground round it changes. */
export function shoreOf(land: Land, site: string): Shore | null {
  const key = [...land.placed.values()].map((p) => `${p.id}:${p.rev}`).sort().join(",");
  const per = known.get(land) ?? known.set(land, new Map()).get(land)!;
  const hit = per.get(site);
  if (hit?.key === key) return hit.shore;
  const shore = look(land, site);
  per.set(site, { key, shore });
  return shore;
}

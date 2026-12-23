import { pointAt, type RoadPoint } from "@garden-of-eden/shared";
import type { NpcPersona, PlayerState, WorldSnapshot } from "../../npc/types.js";
import { hearOfPlace } from "../known/model.js";
import type { Realm } from "../realm/types.js";
import { learnRoadsNear } from "./fast.js";
import { groundAt, landOf, placesNear } from "./ground.js";
import { sightAt } from "./hostiles.js";
import type { PlacedMap } from "./placed.js";
import { countryRound, learnPlace, mapOf, wildNear, type MapSheet, type WildState } from "./wildPlaces.js";

/**
 * The player's own map (N126). It starts empty and fills in: the country within sight as they walk goes on it a cell at a time, the places
 * they stand at are marked as visited, and a map drawn for them by a friend (or bought) shows the country round it before they have been.
 * What they have seen, what a map shows and what they were only told of are kept apart, so the map can say which is which.
 *
 * Kept on `player.map` with N27's places off the road; the view reads it (view/known/chart.ts) and never writes it.
 */

/** Tiles to a cell of the map, and cells to a side of a stored block. */
export const CHART_CELL = 32;
const BLOCK = 8;
/** How near they must come to have been at something: its own ground, or the road beside it for what stands on the road. */
const AT = 6;
const ON_ROAD = new Set(["waystation", "tollgate", "bridge", "ferry"]);

export const cellOf = (t: number): number => Math.floor(t / CHART_CELL);

const slot = (cx: number, cy: number) => {
  const bx = Math.floor(cx / BLOCK);
  const by = Math.floor(cy / BLOCK);
  const i = (cy - by * BLOCK) * BLOCK + (cx - bx * BLOCK);
  return { key: `${bx},${by}`, i };
};

/** Has the player seen this cell of the country? */
export function cellSeen(m: Pick<WildState, "seen"> | undefined, cx: number, cy: number): boolean {
  const { key, i } = slot(cx, cy);
  const bits = m?.seen?.[key];
  return !!bits && (parseInt(bits[i >> 2]!, 16) & (1 << (i & 3))) !== 0;
}

/** Each cell in sight of a point: the one it is in, and those whose middle is near enough to see. */
export function cellsInSight(at: RoadPoint, sight: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const [hx, hy] = [cellOf(at.x), cellOf(at.y)];
  const r = Math.ceil(sight / CHART_CELL);
  for (let cy = hy - r; cy <= hy + r; cy++)
    for (let cx = hx - r; cx <= hx + r; cx++)
      if ((cx === hx && cy === hy) || Math.hypot((cx + 0.5) * CHART_CELL - at.x, (cy + 0.5) * CHART_CELL - at.y) <= sight) out.push([cx, cy]);
  return out;
}

function see(m: WildState, at: RoadPoint, sight: number): void {
  const seen = (m.seen ??= {});
  for (const [cx, cy] of cellsInSight(at, sight)) {
    if (cellSeen(m, cx, cy)) continue;
    const { key, i } = slot(cx, cy);
    const bits = seen[key] ?? "0".repeat((BLOCK * BLOCK) / 4);
    seen[key] = bits.slice(0, i >> 2) + (parseInt(bits[i >> 2]!, 16) | (1 << (i & 3))).toString(16) + bits.slice((i >> 2) + 1);
    m.cells = (m.cells ?? 0) + 1;
  }
}

/** The player stands here: what is in sight goes on the map, and what they stand at is visited. `inside`: the settlement, woods, camp or mine they are in: they have been there, and know the lie of all of it. */
export function lookAbout(realm: Realm, p: PlayerState, at: RoadPoint, day: number, hour: number, inside?: Pick<PlacedMap, "id" | "x0" | "y0" | "x1" | "y1">): void {
  const m = mapOf(p);
  const land = landOf(realm);
  see(m, at, sightAt(groundAt(land, at.x, at.y), hour));
  const been = (m.been ??= {});
  const close = (q: RoadPoint) => Math.hypot(q.x - at.x, q.y - at.y) <= AT;
  if (inside) {
    been[inside.id] = day;
    for (let y = inside.y0 + CHART_CELL / 2; y <= inside.y1; y += CHART_CELL) for (let x = inside.x0 + CHART_CELL / 2; x <= inside.x1; x += CHART_CELL) see(m, { x, y }, 0);
  }
  for (const pl of placesNear(land, at, 24)) if (close(pl.at) || (ON_ROAD.has(pl.kind) && close(pl.on))) been[pl.id] = day;
  for (const [id, k] of Object.entries(m.pois)) if (close(k)) been[id] = day;
}

/** Carried along a road (fast travel, a coach): the country beside it as far as `d` tiles is seen going by. */
export function seeAlong(p: PlayerState, line: { pts: RoadPoint[]; cum: number[] }, d: number): void {
  const m = mapOf(p);
  for (let t = 0; t < d; t += CHART_CELL) see(m, pointAt(line.pts, line.cum, t), CHART_CELL);
  see(m, pointAt(line.pts, line.cum, d), CHART_CELL);
}

/** Does a map the player holds show this point? The newest that does. */
export function sheetAt(m: Pick<WildState, "sheets"> | undefined, x: number, y: number): MapSheet | undefined {
  return m?.sheets?.filter((s) => Math.hypot(s.x - x, s.y - y) <= s.reach).at(-1);
}

// ---------- a map drawn by a friend ----------

/** How far round a friend can draw, in tiles (a day's walk is 4,200); those whose work takes them out know half as far again. */
const FRIEND_REACH = 1600;
const CLOSE_REACH = 2600;
const ROAMS = /hunt|herb|forest|wood|mine|cart|pedl|peddl|trader|merchant|guard|soldier|scout|courier|shepherd|trapp|charcoal|adventur|ranger/i;
/** What a friend leaves off: what is well hidden. A close friend draws that in too, and the lairs, ruins and battlefields people here know of. */
const PLAIN = 0.2;
/** The land holds far more than anyone would draw: of each kind of place they put on the nearest few, spaced out. */
const FEW = { friend: 3, close: 6 };
const APART = 160;

export const drawReach = (persona: Pick<NpcPersona, "role">, close: boolean): number => Math.round((close ? CLOSE_REACH : FRIEND_REACH) * (ROAMS.test(persona.role) ? 1.5 : 1));

/** The wider realm, on a saved world (a snapshot made by hand has none). */
const realmIn = (world: WorldSnapshot): Realm | undefined => (world as { realm?: Realm }).realm;

/** Where the map is drawn from: the middle of the settlement they are in, or where they stand on the road. */
function drawnFrom(world: WorldSnapshot): RoadPoint | null {
  const p = world.player;
  const realm = realmIn(world);
  if (!realm) return null;
  if (p.road) return { x: p.road.x, y: p.road.y };
  const f = p.site ? landOf(realm).footprints.get(p.site) : undefined;
  return f ? { x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 } : null;
}

export const mapPlace = (world: WorldSnapshot): string => {
  const at = drawnFrom(world);
  return at ? countryRound(realmIn(world)!, at) : "the country round";
};

/** Could they draw the player anything here they haven't already? */
export function canDraw(world: WorldSnapshot, persona: Pick<NpcPersona, "id" | "role">, close: boolean): "yes" | "done" | "nowhere" {
  const at = drawnFrom(world);
  if (!at) return "nowhere";
  const reach = drawReach(persona, close);
  return (world.player.map?.sheets ?? []).some((s) => s.who === persona.id && s.reach >= reach && Math.hypot(s.x - at.x, s.y - at.y) < reach / 2) ? "done" : "yes";
}

/** They draw it: the sheet, the places on it and the roads across it. Returns what it shows, in words. */
export function drawMap(world: WorldSnapshot, persona: Pick<NpcPersona, "id" | "name" | "role">, close: boolean): string {
  const realm = realmIn(world);
  const at = drawnFrom(world);
  if (!realm || !at) return "";
  const p = world.player;
  const m = mapOf(p);
  const reach = drawReach(persona, close);
  const land = landOf(realm);
  // A better map by the same hand takes the old one's place.
  m.sheets = (m.sheets ?? []).filter((s) => !(s.who === persona.id && Math.hypot(s.x - at.x, s.y - at.y) < reach / 2));
  m.sheets.push({ who: persona.id, by: persona.name, of: countryRound(realm, at), day: world.day, x: at.x, y: at.y, reach });
  let n = 0;
  const far = (x: RoadPoint) => Math.hypot(x.x - at.x, x.y - at.y);
  const drawn = new Map<string, RoadPoint[]>();
  for (const x of wildNear(realm, at.x, at.y, reach).sort((a, b) => far(a) - far(b) || (a.id < b.id ? -1 : 1))) {
    const local = x.kind === "lair" || x.kind === "battlefield" || x.kind === "abandoned";
    if (x.kind === "dungeon" || (!close && (local || x.hidden > PLAIN))) continue;
    const same = drawn.get(x.kind) ?? [];
    if (same.length >= (close ? FEW.close : FEW.friend) || same.some((q) => Math.hypot(q.x - x.x, q.y - x.y) < APART)) continue;
    drawn.set(x.kind, [...same, { x: x.x, y: x.y }]);
    if (learnPlace(p, x, "map", world.day)) n++;
  }
  for (const f of land.data.footprints) {
    const s = realm.settlements[f.id];
    if (s && !s.way && !s.abandoned && Math.hypot((f.x0 + f.x1) / 2 - at.x, (f.y0 + f.y1) / 2 - at.y) <= reach) hearOfPlace(p, f.id, world.day, persona.name);
  }
  learnRoadsNear(p, land.data, at, reach);
  return n > 0 ? `It marks ${n} place${n === 1 ? "" : "s"} off the road that they didn't know.` : "It shows the roads and what stands beside them.";
}

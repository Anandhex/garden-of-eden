import { STEPS_PER_GAME_MINUTE, type Footprint, type RoadData, type RoadPath, type RoadPoint } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import { formatMoney } from "../money.js";
import type { Realm } from "../realm/types.js";
import type { AreaId } from "../schedule.js";
import { gateAt, groundAt, landOf, nearestRoad, placesNear, walkableAt } from "./ground.js";
import { driftAt, floodAt, floodRoadWords, highRoadWords } from "./snow.js";
import { placedAt, placeNear, type PlacedMap } from "./placed.js";
import type { RoadState } from "./state.js";

/**
 * Walking the open road (N26 Part A3). One step is one tile, and seven pass a game minute, the pace of everyone on the road (scale.ts). The server
 * checks every step against the same chunk the browser draws, enters a settlement by its gate, takes tolls, and
 * records the stretches of road the player has walked (for fast travel). `player.site` stays where the player set
 * out from; arriving is `Town.arriveAt` (the caller's job when `entered` comes back).
 */

/** How close (tiles) to the road counts as being on it for recording walked stretches. */
const ON_ROAD = 10;
/** Tiles of give when deciding a stretch was walked end to end. */
const SLACK = 30;
/** A toll is asked within this many tiles of its gate. */
export const TOLL_REACH = 3.5;

/** Tiles the player walks in a game minute: seven, as every traveller does (N111). */
export const PLAYER_PACE = 1 / config.roadStepMinutes;

export interface RoadStep {
  ok: boolean;
  reason?: string;
  /** Whole game minutes this step passed (the caller lets the world live them). */
  minutes: number;
  /** The walk tells on them now: food, rest and the mount, once every seven steps. */
  tired: boolean;
  /** The player walked onto this settlement's gate. */
  entered?: string;
  /** They walked into this one of its woods, camp or mine mouth instead (N117). */
  area?: AreaId;
  /** Where on that settlement's own map they come in (N106: anywhere along its edge). */
  at?: RoadPoint;
  /** Lines for the log: tolls paid, a stretch of road reached. */
  lines: string[];
}

/** The tile a settlement's gate toward a road leads out to (a couple of tiles beyond the wall). */
function outside(f: Footprint, g: RoadPoint, by = 2): RoadPoint {
  if (g.x === f.x0) return { x: g.x - by, y: g.y };
  if (g.x === f.x1) return { x: g.x + by, y: g.y };
  if (g.y === f.y0) return { x: g.x, y: g.y - by };
  return { x: g.x, y: g.y + by };
}

/** How far ahead of the player (tiles) places are set down on the open land (N106): beyond the farthest tile a view asks for. */
export const PLACE_REACH = 140;

/** The road out of a placed settlement toward `toward`: where it leaves the map. Undefined when no road crosses its edge. */
export function wayToward(p: PlacedMap, f: Footprint, toward?: string) {
  const own = p.ways.filter((w) => w.to !== null).sort((a, b) => a.road.localeCompare(b.road));
  const gate = toward ? Object.keys(f.gates).find((id) => id.split("~").includes(toward)) : undefined;
  return (gate && own.find((w) => w.road === gate)) || own[0] || p.ways[0];
}

/** Put the player on the open land at a tile just outside a settlement's map (N106). */
export function startRoadAt(player: PlayerState, site: string, at: RoadPoint, toward?: string): RoadState {
  const state: RoadState = { x: at.x, y: at.y, steps: 0, from: site, ...(toward ? { dest: toward } : {}), paid: player.road?.paid ?? {}, met: player.road?.met ?? {}, seen: player.road?.seen ?? {} };
  player.road = state;
  return state;
}

/**
 * Stand the player clear of the maps set down on the land (N106): a journey, a coach or an older save can leave them on the road where a
 * settlement's real map now lies. They are moved to where the road leaves it.
 */
export function standClear(realm: Realm, player: PlayerState): void {
  const road = player.road;
  if (!road) return;
  const land = landOf(realm);
  placeNear(realm, land, road, PLACE_REACH);
  const p = placedAt(land, road.x, road.y);
  if (!p) return;
  const best = [...p.ways].sort((a, b) => Math.hypot(a.out.x - road.x, a.out.y - road.y) - Math.hypot(b.out.x - road.x, b.out.y - road.y))[0];
  const out = best?.out ?? { x: p.x0 - 1, y: Math.round((p.y0 + p.y1) / 2) };
  road.x = out.x;
  road.y = out.y;
}

/** Put the player on the road outside a settlement, at the gate of the road toward `toward` (a settlement id) if there is one. */
export function startRoad(realm: Realm, player: PlayerState, site: string, toward?: string): RoadState | null {
  const land = landOf(realm);
  const f = land.footprints.get(site);
  if (!f) return null;
  const gates = Object.entries(f.gates).filter(([id]) => !id.startsWith("spur:")).sort(([a], [b]) => a.localeCompare(b));
  const pick = (toward && gates.find(([id]) => id.split("~").includes(toward))) || gates[0] || Object.entries(f.gates)[0];
  if (!pick) return null;
  const at = outside(f, pick[1]);
  const state: RoadState = { x: at.x, y: at.y, steps: 0, from: site, ...(toward ? { dest: toward } : {}), paid: player.road?.paid ?? {}, met: player.road?.met ?? {}, seen: player.road?.seen ?? {} };
  player.road = state;
  return state;
}

/** Take one step on the road. `today`: the game day, for tolls. */
export function stepOnRoad(realm: Realm, player: PlayerState, dx: number, dy: number, today: number, speed = 1, open = false): RoadStep {
  const road = player.road;
  if (!road) return { ok: false, reason: "You're not on the road.", minutes: 0, tired: false, lines: [] };
  if (Math.abs(dx) + Math.abs(dy) !== 1) return { ok: false, reason: "One step at a time.", minutes: 0, tired: false, lines: [] };
  const land = landOf(realm);
  if (open) placeNear(realm, land, road, PLACE_REACH);
  const nx = road.x + dx;
  const ny = road.y + dy;
  if (!walkableAt(land, nx, ny)) return { ok: false, minutes: 0, tired: false, lines: [] };
  // A high road snowed in (N30): the drift at the pass can't be got through until the thaw.
  const drift = driftAt(realm, land.data, today, nx, ny);
  if (drift && !driftAt(realm, land.data, today, road.x, road.y)) return { ok: false, reason: `Snow lies deep across ${highRoadWords(realm, drift)} at the pass. It won't open until the snow stops for a couple of days.`, minutes: 0, tired: false, lines: [] };
  // A ford or ferry under a flood (N62): the river is over it until the water goes down.
  const flooded = floodAt(realm, land.data, today, nx, ny);
  if (flooded && !floodAt(realm, land.data, today, road.x, road.y)) return { ok: false, reason: `The river is over the ford on ${floodRoadWords(realm, flooded)}. Nobody crosses until the flood goes down.`, minutes: 0, tired: false, lines: [] };
  const lines: string[] = [];
  // A toll asked on stepping into a gate's reach (once a day).
  for (const p of placesNear(land, { x: nx, y: ny }, TOLL_REACH)) {
    if (!p.toll || road.paid[p.id] === today) continue;
    if (Math.hypot(p.on.x - road.x, p.on.y - road.y) <= TOLL_REACH) continue; // already inside its reach
    if (player.money < p.toll) return { ok: false, reason: `${cap(p.name)} wants ${formatMoney(p.toll)} to pass, and you can't pay it.`, minutes: 0, tired: false, lines };
    player.money -= p.toll;
    road.paid[p.id] = today;
    lines.push(`You pay ${formatMoney(p.toll)} at ${p.name}.`);
  }
  road.x = nx;
  road.y = ny;
  const into = open ? placedAt(land, nx, ny) : undefined;
  const gate = into ? into.site : open ? undefined : gateAt(land, nx, ny);
  if (gate) {
    // Onto a gate, or (N106) onto the settlement's own map anywhere along its edge.
    commitTrack(realm, player);
    return { ok: true, minutes: 0, tired: false, entered: gate, ...(into ? { at: { x: nx - into.x0, y: ny - into.y0 }, ...(into.area !== "village" ? { area: into.area } : {}) } : {}), lines: [...lines] };
  }
  road.steps += speed;
  const tired = road.steps >= STEPS_PER_GAME_MINUTE;
  if (tired) road.steps -= STEPS_PER_GAME_MINUTE;
  const clock = (road.clock ?? 0) + speed * config.roadStepMinutes;
  const minutes = Math.floor(clock + 1e-9);
  road.clock = Math.max(0, clock - minutes);
  track(realm, player);
  return { ok: true, minutes, tired, lines };
}

const cap = (t: string) => t.replace(/^./, (c) => c.toUpperCase());

// ---- Walked stretches (for fast travel) ----

/** The waypoints of a road, as distances along it: both ends, waystations and crossings. Segments run between them. */
export function waypointsOf(data: RoadData, road: RoadPath): number[] {
  const ts = [0, road.length];
  for (const p of data.places) if (p.road === road.id && p.kind === "waystation") ts.push(p.t);
  for (const c of data.crossings) if (c.road === road.id) ts.push(c.t);
  ts.sort((a, b) => a - b);
  return ts.filter((t, i) => i === 0 || t - ts[i - 1]! >= 30);
}

/** Segment ids of a road: `road#0`, `road#1`... one for each stretch between waypoints. */
export const segmentId = (road: string, i: number) => `${road}#${i}`;

/** Follow the player along the road they are on, noting how much of it they have walked without a break. */
function track(realm: Realm, player: PlayerState): void {
  const road = player.road!;
  const near = nearestRoad(landOf(realm), road, ON_ROAD);
  if (!near || near.road.id.startsWith("spur:")) {
    if (road.track) commitTrack(realm, player);
    return;
  }
  if (!road.track || road.track.road !== near.road.id) {
    commitTrack(realm, player);
    road.track = { road: near.road.id, lo: near.t, hi: near.t };
    return;
  }
  // A jump of more than a few tiles along the road (a coach, a fall) is not walked.
  if (near.t < road.track.lo - 12 || near.t > road.track.hi + 12) {
    commitTrack(realm, player);
    road.track = { road: near.road.id, lo: near.t, hi: near.t };
    return;
  }
  road.track.lo = Math.min(road.track.lo, near.t);
  road.track.hi = Math.max(road.track.hi, near.t);
}

/** Write down the stretches the player has walked end to end since they last left the road. */
export function commitTrack(realm: Realm, player: PlayerState): void {
  const road = player.road;
  const tr = road?.track;
  if (!road || !tr) return;
  delete road.track;
  const land = landOf(realm);
  const r = land.byRoad.get(tr.road);
  if (!r) return;
  const wp = waypointsOf(land.data, r);
  // Where a settlement's real map covers the end of the road (N106), its edge is the end.
  for (const id of [r.a, r.b]) {
    const ts = land.placed.get(id)?.ways.filter((w) => w.road === r.id).map((w) => w.t) ?? [];
    if (ts.length === 0) continue;
    if (id === r.a && tr.lo <= Math.max(...ts) + SLACK) tr.lo = 0;
    if (id === r.b && tr.hi >= Math.min(...ts) - SLACK) tr.hi = r.length;
  }
  const walked = (player.walked ??= []);
  for (let i = 0; i + 1 < wp.length; i++) {
    if (tr.lo <= wp[i]! + SLACK && tr.hi >= wp[i + 1]! - SLACK) {
      const id = segmentId(r.id, i);
      if (!walked.includes(id)) walked.push(id);
    }
  }
}

export { groundAt };

/**
 * One open world (N106): outdoors there is one map, the land, and everything on it stands at its place on the global tile grid. The player's
 * own position is still kept two ways (a village's own tiles inside it, global tiles on the road), so this is where the two become one: the
 * frame of a village is built in its own tiles as ever and moved to where the village lies, and a village near the road is built the same way
 * and added to the road's frame; woods, camps and mine mouths lie on it the same way (N117), and the room the player is in lies where its house stands (N118). The land itself is sent as a square of patches
 * round the player.
 */
import { LAND_LOAD, LAND_PATCH, landFar, TERRAIN_IDS, type Frame, type Patch } from "@garden-of-eden/shared/view";
import { CHUNK, isWorkings, mineHill, type CrowdDay, type CrowdSim, type Snapshot } from "@garden-of-eden/shared";
import { groundAt, walkableAt } from "../game/road/ground.js";
import { placedAt, tileIn, type PlacedMap } from "../game/road/placed.js";
import { buildFrame, CrowdClock, fieldArt, MARGIN, placeArt, ROAD_LAND, roadArt, roomArt, solidOf, travellerActors, travellersNow, type FrameInput, type SentFrame } from "./frame.js";
import { floraTile, landGround, patchFlora, seatGround } from "./flora.js";
import type { FloraTile } from "@garden-of-eden/shared";
import { heightSeed, patchHeights, patchRelief, type HeightCtx, type LandKind } from "./height.js";
import type { Land, ViewHost } from "./host.js";

/** Where the player is on the open land. */
export interface Outdoors {
  land: Land;
  /** From the snapshot's tiles to the land's: a village's corner, or nothing on the road. */
  off: { x: number; y: number };
  /** The player, in the land's tiles. */
  at: { x: number; y: number };
  /** The settlement the player is in. */
  here: PlacedMap | null;
  /** Indoors (N118): the room's floor laid where the building stands, its door on the building's door. `off` is then the room's own corner. */
  room?: Room;
}

export interface Room {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The building and floor, so the land under it is drawn again when they change. */
  key: string;
}

/** A settlement as seen from outside it: its map and its people now, with the view's questions answered for it. */
export interface SeenPlace {
  map: Snapshot["map"];
  crowd: CrowdSim | null;
  day: CrowdDay;
  /** Its talkers and creatures now, in its own tiles. */
  npcs: Snapshot["npcs"];
  creatures: Snapshot["creatures"];
  host: Partial<ViewHost>;
}

export function outdoorsOf(host: ViewHost, s: Snapshot): Outdoors | null {
  const o = host.outdoors?.() ?? null;
  return o && !!s.inside === !!o.room ? o : null;
}

const inRoom = (r: Room, x: number, y: number) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

type Box = Frame["box"];
const shiftBox = (b: Box, dx: number, dy: number): Box => ({ x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy });

/** A street laid with stone (N135). */
const PAVED: [number, number] = [TERRAIN_IDS.indexOf("terrain/town"), 0];

/** The frame for wherever the player is: on the open land when there is one, else as the map stands. */
export function buildWorldFrame(f: FrameInput, far: CrowdClock): Frame {
  const o = outdoorsOf(f.host, f.s);
  if (!o) return buildFrame(f);
  const own = buildFrame({ ...f, open: true });
  const frame = o.here ? moved(own, o.off) : own;
  const place = o.here ?? nearestPlace(o, frame.box);
  if (o.room) roomInPlace(frame, f, o, o.room, far);
  else if (o.here) {
    // Whoever is on the road outside, seen from inside.
    const out = { ...f.s, road: {} as NonNullable<Snapshot["road"]>, position: o.at };
    const near = travellersNow(f.host, out, Math.max(f.view.w, f.view.h) + MARGIN * 2, o.at);
    const have = new Set(frame.actors.upsert.map((a) => a.id));
    frame.actors.upsert.push(...travellerActors(near, frame.box, undefined, f.host).filter((a) => !have.has(a.id)));
  } else if (place) addPlace(frame, f, o, place, far);
  // The working mines in view (N26F): each a hill with a timbered mouth, drawn as the mine mouths of N117 are.
  frame.buildings = [...(frame.buildings ?? []), ...minesIn(o.land, frame.box).map((p) => ({ id: MINE_IDS + o.land.data.places.findIndex((q) => q.id === p.id), ...mineHill(p), color: "#5a5550", kind: "mine", lit: false, label: p.name, tip: p.name, door: { x: p.at.x, y: p.at.y - 1 } }))];
  if (!o.here) frame.signs = [];
  frame.signs = [...(frame.signs ?? []), ...waySigns(f.host, o, frame.box)];
  frame.map = { ...frame.map, id: "road", kind: "road", w: null, h: null, ...(o.room ? { room: roomInside(o.room, f.s.inside) } : {}) };
  frame.patches = landPatches(f, o, frame.box);
  return frame;
}

/** The room as the frame has it: where it lies, what the building is, and what stands in it. */
function roomInside(r: Room, ins: Snapshot["inside"]): NonNullable<Frame["map"]["room"]> {
  const at = { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 };
  if (!ins) return at;
  return {
    ...at,
    ...(ins.ground ? { ground: ins.ground } : {}),
    house: { kind: ins.kind, ...(ins.style ? { style: ins.style } : {}), ...(ins.trade ? { trade: ins.trade } : {}), wealth: ins.wealth ?? 1, floor: ins.floor },
    rooms: (ins.rooms ?? []).map(({ kind, x, y, w, h }) => ({ kind, x, y, w, h })),
    things: ins.furniture.map(({ kind, x, y }) => ({ kind, x, y })),
  };
}

/**
 * Indoors the village stays where it is (N118): the roof is off the building the player is in, its floor and furniture lie on its own plot,
 * and the street goes on outside. The room is as big as the building, with its walls in the tiles round it, and what stands in those is lifted with the roof.
 */
function roomInPlace(frame: Frame, f: FrameInput, o: Outdoors, room: Room, far: CrowdClock): void {
  const own = new Set(frame.actors.upsert.map((a) => a.id));
  const lights = frame.lights ?? [];
  frame.lights = [];
  if (o.here) addPlace(frame, f, o, o.here, far);
  frame.actors.upsert = frame.actors.upsert.filter((a) => own.has(a.id) || !inRoom(room, Math.round(a.x), Math.round(a.y)));
  frame.buildings = (frame.buildings ?? []).filter((b) => b.x > room.x1 || b.x + b.w - 1 < room.x0 || b.y > room.y1 || b.y + b.h - 1 < room.y0);
  frame.lights = [...lights, ...frame.lights.filter((l) => !inRoom(room, Math.round(l.x), Math.round(l.y)))];
  if (frame.stands) frame.stands = frame.stands.filter((k) => !inRoom(room, Math.round(k.x), Math.round(k.y)));
  if (frame.marks) frame.marks = frame.marks.filter((k) => !inRoom(room, Math.round(k.x), Math.round(k.y)));
}

/** Buildings are numbered as their settlement has them; a mine out on the land is numbered from here. */
const MINE_IDS = 1_000_000;

/** The working mines whose hill is in (or by) a box. */
function minesIn(land: Land, b: Box): Land["draw"]["places"] {
  return land.draw.places.filter((p) => isWorkings(p) && p.at.x >= b.x0 - 6 && p.at.x <= b.x1 + 6 && p.at.y >= b.y0 - 2 && p.at.y <= b.y1 + 5);
}

/** A place's things where it lies on the land: the same object for the same things, as `diff` in frame.ts asks. */
const laid = new WeakMap<object, { x: number; y: number; to: NonNullable<Frame["dressing"]> }>();
function shifted(q: NonNullable<Frame["dressing"]>, d: { x: number; y: number }): NonNullable<Frame["dressing"]> {
  const hit = laid.get(q);
  if (hit && hit.x === d.x && hit.y === d.y) return hit.to;
  const to = { kinds: q.kinds, at: q.at.map(([k, x, y, ...r]) => [k!, Math.round((x! + d.x) * 100) / 100, Math.round((y! + d.y) * 100) / 100, ...r]) };
  laid.set(q, { ...d, to });
  return to;
}

/** A frame built in a settlement's own tiles, moved to where it lies. */
function moved(frame: Frame, d: { x: number; y: number }): Frame {
  const at = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + d.x, y: p.y + d.y });
  const withDoor = <T extends { x: number; y: number; door?: { x: number; y: number } | null | undefined }>(b: T): T => ({ ...at(b), ...(b.door ? { door: at(b.door) } : {}) });
  return {
    ...frame,
    box: shiftBox(frame.box, d.x, d.y),
    buildings: frame.buildings?.map(withDoor),
    lights: frame.lights?.map(at),
    signs: frame.signs?.map(at),
    plan: frame.plan?.map(withDoor),
    ...(frame.stage
      ? {
          stage: {
            ...frame.stage,
            spots: Object.fromEntries(Object.entries(frame.stage.spots).map(([id, q]) => [id, at(q)])),
            ring: frame.stage.ring.map((r) => ({ ...r, x0: r.x0 + d.x, y0: r.y0 + d.y, x1: r.x1 + d.x, y1: r.y1 + d.y })),
          },
        }
      : {}),
    ...(frame.dressing ? { dressing: shifted(frame.dressing, d) } : {}),
    ...(frame.stands ? { stands: frame.stands.map(at) } : {}),
    ...(frame.marks ? { marks: frame.marks.map(at) } : {}),
    actors: { ...frame.actors, upsert: frame.actors.upsert.map(at) },
    player: at(frame.player),
    prompt: frame.prompt ? at(frame.prompt) : null,
  };
}

/** The settlement in view from the road: the one whose edge is nearest. */
function nearestPlace(o: Outdoors, box: Box): PlacedMap | null {
  let best: { p: PlacedMap; d: number } | null = null;
  for (const p of o.land.placed.values()) {
    if (p.x1 < box.x0 || p.x0 > box.x1 || p.y1 < box.y0 || p.y0 > box.y1) continue;
    const d = Math.max(p.x0 - o.at.x, o.at.x - p.x1, p.y0 - o.at.y, o.at.y - p.y1);
    if (!best || d < best.d) best = { p, d };
  }
  return best?.p ?? null;
}

/** A settlement seen from the road: its buildings, lights, people, marks and works, built as if the player stood just outside it. */
function addPlace(frame: Frame, f: FrameInput, o: Outdoors, p: PlacedMap, far: CrowdClock): void {
  const seen = f.host.seen?.(p.id);
  if (!seen) return;
  const s: Snapshot = {
    ...f.s,
    road: null,
    inside: null,
    map: seen.map,
    position: { x: o.at.x - p.x0, y: o.at.y - p.y0 },
    crowd: seen.crowd ? { map: seen.crowd.map.id, count: seen.crowd.roster.people.length, day: seen.day } : null,
    npcs: seen.npcs,
    creatures: seen.creatures,
  };
  const there = moved(buildFrame({ ...f, s, host: { ...f.host, ...seen.host, crowd: () => seen.crowd }, crowd: far, talking: null, chatter: [], gossip: [], open: true }), { x: p.x0, y: p.y0 });
  const have = new Set(frame.actors.upsert.map((a) => a.id));
  frame.actors.upsert.push(...there.actors.upsert.filter((a) => a.kind !== "player" && !have.has(a.id)));
  frame.buildings = there.buildings;
  frame.lights = [...(frame.lights ?? []), ...(there.lights ?? [])];
  frame.plan = there.plan;
  frame.stage = there.stage;
  frame.dressing = there.dressing;
  frame.stands = there.stands;
  if (there.marks) frame.marks = there.marks;
  if (there.map.locale) frame.map = { ...frame.map, locale: there.map.locale };
}

/** Signs where the roads cross a settlement's edge: its name for whoever comes, where the road goes for whoever leaves. */
function waySigns(host: ViewHost, o: Outdoors, box: Box): NonNullable<Frame["signs"]> {
  const out: NonNullable<Frame["signs"]> = [];
  for (const p of o.land.placed.values()) {
    if (p.x1 < box.x0 - 20 || p.x0 > box.x1 + 20 || p.y1 < box.y0 - 20 || p.y0 > box.y1 + 20) continue;
    p.ways.forEach((w, k) => {
      if (o.here === p) {
        if (!w.to) return;
        // A signpost beside the road, with where it leads: the village has no edge to leave by.
        out.push({ id: `way:${p.id}:${k}`, x: w.out.x + 0.5, y: w.out.y - 0.2, text: `Road to ${host.placeName(w.to)}`, kind: "place" });
      } else out.push({ id: `place:${p.id}:${k}`, x: w.out.x + 0.5, y: w.out.y - 0.2, text: p.area === "village" ? host.placeName(p.id) : p.map.name, kind: "place" });
    });
  }
  return out;
}

// ---------- the land ----------

/** Ring patches (beyond the view box) made in one frame, so walking never waits on the land ahead. */
const AHEAD = 2;

const landKey = (o: Outdoors, px: number, py: number): string => {
  const x0 = px * LAND_PATCH;
  const y0 = py * LAND_PATCH;
  // A place set down again (it grew a street) is drawn again.
  let rev = "";
  for (const p of o.land.placed.values()) if (p.x1 >= x0 && p.x0 < x0 + LAND_PATCH && p.y1 >= y0 && p.y0 < y0 + LAND_PATCH) rev += `:${p.rev}`;
  // And the ground under the room the player is in (N118).
  const r = o.room;
  if (r && r.x1 >= x0 && r.x0 < x0 + LAND_PATCH && r.y1 >= y0 && r.y0 < y0 + LAND_PATCH) rev += `:${r.key}`;
  return `road:${px}:${py}${rev}`;
};

/** The square of land round the player: what the box shows at once, the rest of the ring nearest first, a few a frame. */
function landPatches(f: FrameInput, o: Outdoors, box: Box): Patch[] {
  const want: Array<{ px: number; py: number; key: string; seen: boolean; d: number }> = [];
  const x0 = Math.min(box.x0, o.at.x - LAND_LOAD);
  const x1 = Math.max(box.x1, o.at.x + LAND_LOAD);
  const y0 = Math.min(box.y0, o.at.y - LAND_LOAD);
  const y1 = Math.max(box.y1, o.at.y + LAND_LOAD);
  for (let py = Math.floor(y0 / LAND_PATCH); py <= Math.floor(y1 / LAND_PATCH); py++) {
    for (let px = Math.floor(x0 / LAND_PATCH); px <= Math.floor(x1 / LAND_PATCH); px++) {
      const key = landKey(o, px, py);
      if (f.hasPatch(key)) continue;
      const tx = px * LAND_PATCH;
      const ty = py * LAND_PATCH;
      if (landFar(tx, ty, o.at)) continue;
      const seen = tx <= box.x1 && tx + LAND_PATCH > box.x0 && ty <= box.y1 && ty + LAND_PATCH > box.y0;
      want.push({ px, py, key, seen, d: Math.max(Math.abs(tx + LAND_PATCH / 2 - o.at.x), Math.abs(ty + LAND_PATCH / 2 - o.at.y)) });
    }
  }
  const ahead = want.filter((w) => !w.seen).sort((a, b) => a.d - b.d).slice(0, AHEAD);
  return [...want.filter((w) => w.seen), ...ahead].map((w) => landPatch(f.host, o.land, w.px, w.py, w.key, o.room, f.s));
}

function landPatch(host: ViewHost, land: Land, px: number, py: number, key: string, room?: Room, s?: Snapshot): Patch {
  const x0 = px * LAND_PATCH;
  const y0 = py * LAND_PATCH;
  const crops = new Map<string, string>();
  const fields = host.fieldStages?.(x0, y0, LAND_PATCH, LAND_PATCH, crops);
  const hills = minesIn(land, { x0, y0, x1: x0 + LAND_PATCH, y1: y0 + LAND_PATCH }).map(mineHill);
  const ground: number[] = [];
  const objects: number[] = [];
  const grown: FloraTile[] = [];
  const under = landGround(host, { x: x0 + (LAND_PATCH >> 1), y: y0 + (LAND_PATCH >> 1) });
  for (let y = y0; y < y0 + LAND_PATCH; y++) {
    for (let x = x0; x < x0 + LAND_PATCH; x++) {
      if (room && s && inRoom(room, x, y)) {
        const [g, o] = roomArt(s, x - room.x0, y - room.y0);
        ground.push(g);
        objects.push(o);
        grown.push("none");
        continue;
      }
      const p = placedAt(land, x, y);
      const field = p ? undefined : fields?.get(`${x},${y}`);
      const own = !!p && !p.wild[(y - p.y0) * p.map.w + x - p.x0];
      const built = own && p.built[(y - p.y0) * p.map.w + x - p.x0] !== 0;
      const [art, o] = !p && hills.some((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) ? placeArt("wall", true) : own ? (tileIn(p, x - p.x0, y - p.y0) === "path" && host.pavedLand?.(x, y) ? PAVED : placeArt(tileIn(p, x - p.x0, y - p.y0), built)) : field !== undefined ? fieldArt(field) : roadArt(groundAt(land, x, y), x, y, host);
      const g = under(art, o, own && p.area === "village");
      ground.push(g);
      objects.push(o);
      // A settlement's woods and camps (an area of it) are country, not its gardens.
      grown.push(floraTile(g, o, own && p.area === "village", built));
    }
  }
  seatGround(ground, objects, LAND_PATCH);
  const heights = heightsOf(land, x0, y0, room);
  return { key, x0, y0, w: LAND_PATCH, h: LAND_PATCH, ground, objects, ...patchFlora(host, { x0, y0, w: LAND_PATCH, h: LAND_PATCH }, grown, fields, crops), height: patchHeights(heights, x0, y0, LAND_PATCH, LAND_PATCH), relief: patchRelief(heights, x0, y0, LAND_PATCH, LAND_PATCH) };
}

/** Tiles over which the open country's roll eases into a settlement's gentler one. */
const EASE = 24;

/** The land's height for one patch: the open country's, eased and levelled where a settlement lies. */
function heightsOf(land: Land, x0: number, y0: number, room?: Room): HeightCtx {
  const near = [...land.placed.values()].filter((p) => p.x1 >= x0 - EASE - CHUNK && p.x0 <= x0 + LAND_PATCH + EASE + CHUNK && p.y1 >= y0 - EASE - CHUNK && p.y0 <= y0 + LAND_PATCH + EASE + CHUNK);
  const kinds = new Map<number, LandKind>();
  const kind = (x: number, y: number): LandKind => {
    const k = (y - y0 + 512) * 2048 + (x - x0 + 512);
    let v = kinds.get(k);
    if (v === undefined) kinds.set(k, (v = ROAD_LAND[groundAt(land, x, y)] ?? "land"));
    return v;
  };
  return {
    seed: heightSeed(`road:${land.gates.keys().next().value ?? ""}`),
    open: true,
    kind,
    pads: [...minesIn(land, { x0: x0 - 1, y0: y0 - 1, x1: x0 + LAND_PATCH + 1, y1: y0 + LAND_PATCH + 1 }).map(mineHill), ...(room ? [{ x: room.x0, y: room.y0, w: room.x1 - room.x0 + 1, h: room.y1 - room.y0 + 1 }] : []), ...near.flatMap((p) => p.map.buildings.filter((b) => b.x + p.x0 <= x0 + LAND_PATCH + 4 && b.x + b.w + p.x0 >= x0 - 5 && b.y + p.y0 <= y0 + LAND_PATCH + 4 && b.y + b.h + p.y0 >= y0 - 5).map((b) => ({ x: b.x + p.x0, y: b.y + p.y0, w: b.w, h: b.h })))],
    calm: (x, y) => {
      let c = 0;
      for (const p of near) c = Math.max(c, 1 - Math.max(0, p.x0 - x, x - p.x1, p.y0 - y, y - p.y1) / EASE);
      return c;
    },
  };
}

// ---------- for the session ----------

/** Forget the patches the client has dropped too (the same rule on both sides). */
export function dropFarLand(sent: SentFrame, player: { x: number; y: number }): void {
  for (const key of sent.patches) {
    const [map, px, py] = key.split(":");
    if (map === "road" && landFar(Number(px) * LAND_PATCH, Number(py) * LAND_PATCH, player)) sent.patches.delete(key);
  }
}

/** Tiles a walker can't enter, in the snapshot's own tiles: on the open land, past the settlement's edge too. */
export function solidHere(host: ViewHost, s: Snapshot): (x: number, y: number) => boolean {
  const o = outdoorsOf(host, s);
  if (o?.room) return solidOf(s, null);
  return o ? (x, y) => !walkableAt(o.land, x + o.off.x, y + o.off.y) : solidOf(s, s.road ? host.land() : null);
}

/** The same, in the tiles frames are sent in. */
export function solidShown(host: ViewHost, s: Snapshot): (x: number, y: number) => boolean {
  const o = outdoorsOf(host, s);
  if (o?.room) {
    const { room, land } = o;
    const floor = solidOf(s, null);
    return (x, y) => (inRoom(room, x, y) ? floor(x - room.x0, y - room.y0) : !walkableAt(land, x, y));
  }
  return o ? (x, y) => !walkableAt(o.land, x, y) : solidOf(s, s.road ? host.land() : null);
}


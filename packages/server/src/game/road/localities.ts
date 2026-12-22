import { rand1024, type RoadData, type RoadPath, type RoadPlace, type RoadPoint } from "@garden-of-eden/shared";
import { siteMap, type SiteMap } from "../../web/sites.js";
import { gangOf } from "../realm/haunts.js";
import type { Realm } from "../realm/types.js";
import type { AreaId } from "../schedule.js";
import { inRect, laySettlement, lineMeets, liftLocality, moveOut, placeLocality, setLocality, type LandLike, type OpenGround, type PlacedMap } from "./placed.js";
import { territoriesNow } from "./territories.js";

/**
 * Woods, camps and mine mouths on the open land (N117). Each settlement's woods, the old mine near it and the camp of its gang were maps of
 * their own, reached by a word on the road. Here the same maps are set down on the land where the road data says they are: the woods and the
 * mine at the end of a track beside their road, the camp where its gang's territory has it, hidden off the road with no track. The player
 * walks in and out over any edge, and sees who is there from outside. A place with no room for its map (a river, a town grown over it) keeps
 * the old way in, from the road.
 */

/** The farthest a settlement's map moves the woods and mine on its roads outward, for what to look at (tiles). */
const MOVED = 320;
/** Clear ground kept to a road, and to whatever else is there (tiles). */
const ROOM = 4;
/** How far out from the road the woods' own trees thicken the country round them (tiles). */
const GROVE = 30;

/** The nearest tile of a rectangle, `inset` tiles in, to a point. */
const inTo = (r: { x0: number; y0: number; x1: number; y1: number }, q: RoadPoint, inset: number): RoadPoint => ({ x: Math.max(r.x0 + inset, Math.min(r.x1 - inset, q.x)), y: Math.max(r.y0 + inset, Math.min(r.y1 - inset, q.y)) });

interface Want {
  site: string;
  area: AreaId;
  /** Where it would lie: its mark by the road, or the camp's own spot. */
  mark?: RoadPlace;
  camp?: RoadPoint;
}

/** What was worked out for a locality, and from what: again only when one of them changes. */
interface Laid {
  map: SiteMap;
  parent: PlacedMap | undefined;
  spot: string;
  p: PlacedMap | null;
  track: { path?: RoadPath; place?: string };
}
const laid = new WeakMap<RoadData, Map<string, Laid>>();
const marked = new WeakMap<RoadData, RoadPlace[]>();

const near = (a: RoadPoint, b: RoadPoint, d: number) => Math.abs(a.x - b.x) <= d && Math.abs(a.y - b.y) <= d;

/** Set down the woods, camps and mine mouths whose edge could be within `reach` tiles of a point. */
export function localitiesNear(realm: Realm, land: LandLike, at: RoadPoint, reach: number, make: boolean): void {
  const wants = wantsOf(realm, land, (p, more) => near(p, at, reach + more));
  const wanted = new Set(wants.map((w) => `${w.site}:${w.area}`));
  // A camp whose gang is broken or gone is no longer there.
  for (const p of [...land.placed.values()]) if (p.area === "camp" && near({ x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2 }, at, reach) && !wanted.has(p.id)) liftLocality(land, p.id);
  for (const w of wants) lay(realm, land, w, make);
}

/** One locality, set down wherever it lies: the one the player is in. */
export function localityOf(realm: Realm, land: LandLike, site: string, area: AreaId): PlacedMap | undefined {
  const w = wantsOf(realm, land, () => true).find((x) => x.site === site && x.area === area);
  if (w) lay(realm, land, w, true);
  return land.placed.get(`${site}:${area}`);
}

function wantsOf(realm: Realm, land: LandLike, within: (p: RoadPoint, more: number) => boolean): Want[] {
  let marks = marked.get(land.data);
  if (!marks) marked.set(land.data, (marks = land.data.places.filter((p) => p.area)));
  const wants: Want[] = [];
  for (const m of marks) if (within(m.on, MOVED)) wants.push({ site: m.area!.site, area: m.kind === "mine" ? "mine" : (m.area!.id as AreaId), mark: m });
  for (const t of territoriesNow(realm, land.data)) if (t.kind === "gang" && t.camp && within(t.camp, 40) && gangOf(realm, t.near)?.id === t.owner) wants.push({ site: t.near, area: "camp", camp: t.camp });
  return wants;
}

function lay(realm: Realm, land: LandLike, w: Want, make: boolean): void {
  const s = realm.settlements[w.site];
  const f = land.footprints.get(w.site);
  // The settlement's own map moves what stands by its roads out from under it; a camp lies where it lies.
  const parent = f && !w.camp ? laySettlement(realm, land, f, make) : undefined;
  if (!s || (!parent && !w.camp)) return;
  const map = siteMap(s, w.area, realm);
  if (map.area !== w.area) return; // the dungeon or gang isn't there now
  const id = `${w.site}:${w.area}`;
  const spot = w.camp ? `${w.camp.x},${w.camp.y}` : "";
  let all = laid.get(land.data);
  if (!all) laid.set(land.data, (all = new Map()));
  let hit = all.get(id);
  if (!hit || hit.map !== map || hit.parent !== parent || hit.spot !== spot) all.set(id, (hit = find(land, w, map, parent, spot)));
  if (!hit.p) return void (land.placed.has(id) && liftLocality(land, id));
  if (land.placed.get(id) !== hit.p) setLocality(land, hit.p, hit.track);
}

/** The nearest room for its map to where it should be, clear of roads, rivers, places and what stands by the road. */
function find(land: LandLike, w: Want, map: SiteMap, parent: PlacedMap | undefined, spot: string): Laid {
  const none: Laid = { map, parent, spot, p: null, track: {} };
  const { data } = land;
  // Under the settlement's own map its mark has moved out along the road (placed.ts).
  const mark = w.mark && parent && moveOut(data, data.places.filter((p) => p.road === w.mark!.road), parent).find((p) => p.id === w.mark!.id);
  const from = w.camp ?? mark?.on;
  if (!from) return none;
  let mid: RoadPoint = from;
  let out = { x: 0, y: 1 };
  if (mark) {
    const len = Math.hypot(mark.at.x - mark.on.x, mark.at.y - mark.on.y) || 1;
    out = { x: (mark.at.x - mark.on.x) / len, y: (mark.at.y - mark.on.y) / len };
    // Its middle far enough out that its near edge is a short walk from the road.
    const d = 9 + Math.abs(out.x) * (map.w / 2) + Math.abs(out.y) * (map.h / 2);
    mid = { x: from.x + out.x * d, y: from.y + out.y * d };
  }
  const R = 90;
  const box = { x0: mid.x - R, y0: mid.y - R, x1: mid.x + R, y1: mid.y + R };
  const roads = data.roads.filter((r) => lineMeets(r.pts, box, 0));
  const rivers = land.draw.rivers.filter((r) => r.pts.length > 1 && lineMeets(r.pts, box, r.half));
  const things = data.places.filter((p) => p !== w.mark && inRect(box, p.at.x, p.at.y));
  const id = `${w.site}:${w.area}`;
  const others = [...land.placed.values()].filter((p) => p.id !== id && p.x1 >= box.x0 && p.x0 <= box.x1 && p.y1 >= box.y0 && p.y0 <= box.y1);
  const blocks = data.footprints.filter((f) => f.id !== w.site && f.x1 >= box.x0 && f.x0 <= box.x1 && f.y1 >= box.y0 && f.y0 <= box.y1);
  const fits = (r: { x0: number; y0: number; x1: number; y1: number }) =>
    !roads.some((x) => lineMeets(x.pts, r, ROOM)) &&
    !rivers.some((x) => lineMeets(x.pts, r, x.half + ROOM)) &&
    !things.some((p) => inRect(r, p.at.x, p.at.y, 3)) &&
    ![...others, ...blocks].some((p) => p.x1 >= r.x0 - ROOM && p.x0 <= r.x1 + ROOM && p.y1 >= r.y0 - ROOM && p.y0 <= r.y1 + ROOM);
  // Outward first, then to either side: a spiral of eights, nearest first.
  for (let d = 0; d <= 48; d += 4) {
    for (const [a, b] of d === 0 ? [[0, 0] as const] : ([[1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 0], [-1, 1], [-1, -1]] as const)) {
      const cx = mid.x + (out.x * a - out.y * b) * d;
      const cy = mid.y + (out.y * a + out.x * b) * d;
      const corner = { x: Math.round(cx - map.w / 2), y: Math.round(cy - map.h / 2) };
      const r = { x0: corner.x, y0: corner.y, x1: corner.x + map.w - 1, y1: corner.y + map.h - 1 };
      if (!fits(r)) continue;
      if (!mark) return { map, parent, spot, p: placeLocality(data, w.site, w.area, map, corner), track: {} };
      const to = inTo(r, mark.on, 3);
      const pts = [mark.on, to];
      // Its track may cross no water and no other road.
      if (rivers.some((x) => lineMeets(x.pts, { x0: Math.min(mark.on.x, to.x), y0: Math.min(mark.on.y, to.y), x1: Math.max(mark.on.x, to.x), y1: Math.max(mark.on.y, to.y) }, x.half + 1))) continue;
      const path: RoadPath = { id: `spur:${id}`, a: w.site, b: id, main: false, pts, length: Math.hypot(to.x - mark.on.x, to.y - mark.on.y) };
      return { map, parent, spot, p: placeLocality(data, w.site, w.area, map, corner, path), track: { path, place: w.mark!.id } };
    }
  }
  return none;
}

/** Whether the wood round a settlement's woods has a tree on this tile of open grass: thick by its edge, thinning out into the country. */
export function groveTree(land: OpenGround & { data: RoadData }, x: number, y: number): boolean {
  for (const p of land.placed.values()) {
    if (p.area !== "woods") continue;
    const d = Math.max(p.x0 - x, x - p.x1, p.y0 - y, y - p.y1);
    if (d > GROVE) continue;
    if (rand1024((land.data.seed | 0) + 41, x, y) < 380 * (1 - Math.max(0, d) / GROVE)) return true;
  }
  return false;
}

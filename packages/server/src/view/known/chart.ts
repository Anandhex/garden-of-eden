import { countryKindAt, type CountryKind, type RoadData, type RoadPoint } from "@garden-of-eden/shared";
import type { Chart } from "@garden-of-eden/shared/view";
import { placeKnown } from "../../game/known/model.js";
import type { Realm } from "../../game/realm/types.js";
import { cellOf, cellSeen, cellsInSight, CHART_CELL, sheetAt } from "../../game/road/chart.js";
import { groundAt, landOf } from "../../game/road/ground.js";
import { sightAt } from "../../game/road/hostiles.js";
import { territoriesNow } from "../../game/road/territories.js";
import type { PlayerState } from "../../npc/types.js";

/**
 * The player's map of the country round them (N126), as the adapter draws it: a window of cells with the player in the middle, the known
 * stretches of road and river, and the places on it with how they are known. Built from `player.map` and `player.places`; nothing they
 * don't know is sent, so there is nothing to hide in the browser. Reads only: where they stand now counts as seen without being written.
 */

/** Cells from the player's to the window's edge: about 3,000 tiles, as far as a bought map reaches. */
const HALF = 96;
/** Settlements they know of are sent this far off (tiles; three days' walk). */
const TOWNS_WITHIN = 12600;
/** Roadside things too small to mark, and a gang's hidden camp, which is only there once found. */
const UNMARKED = new Set(["milestone", "signpost", "camp"]);

const kinds = new WeakMap<RoadData, Map<number, CountryKind>>();
function kindOf(data: RoadData, cx: number, cy: number): CountryKind {
  let m = kinds.get(data);
  if (!m) kinds.set(data, (m = new Map()));
  const key = (cy + 32768) * 65536 + cx + 32768;
  let k = m.get(key);
  if (!k) m.set(key, (k = countryKindAt(data, (cx + 0.5) * CHART_CELL, (cy + 0.5) * CHART_CELL)));
  return k;
}

let last: { player: PlayerState; data: RoadData; key: string; chart: Chart } | null = null;

export function chartOf(realm: Realm, p: PlayerState, at: RoadPoint, day: number, hour: number): Chart {
  const land = landOf(realm);
  const { data } = land;
  const m = p.map;
  const [hx, hy] = [cellOf(at.x), cellOf(at.y)];
  const now = new Set(cellsInSight(at, sightAt(groundAt(land, at.x, at.y), hour)).map(([x, y]) => `${x},${y}`));
  const count = (o: object | undefined) => Object.keys(o ?? {}).length;
  // Made again only when the player crosses into another cell or learns something.
  const key = [hx, hy, day, m?.cells ?? 0, now.size, count(m?.pois), count(m?.been), m?.sheets?.map((s) => `${s.who}/${s.day}/${s.reach}`).join(), count(p.places), p.site, !!p.road, count(p.known), !!m?.lost, land.placed.size].join("|");
  if (last && last.player === p && last.data === data && last.key === key) return last.chart;

  const [cx0, cy0] = [hx - HALF, hy - HALF];
  const n = HALF * 2 + 1;
  const [x0, y0] = [cx0 * CHART_CELL, cy0 * CHART_CELL];
  const size = n * CHART_CELL;
  const inWindow = (q: RoadPoint) => q.x >= x0 && q.y >= y0 && q.x < x0 + size && q.y < y0 + size;
  const seen = (q: RoadPoint) => cellSeen(m, cellOf(q.x), cellOf(q.y)) || now.has(`${cellOf(q.x)},${cellOf(q.y)}`);
  const shown = (q: RoadPoint) => seen(q) || !!sheetAt(m, q.x, q.y);

  const rows: string[] = [];
  for (let cy = cy0; cy < cy0 + n; cy++) {
    let row = "";
    for (let cx = cx0; cx < cx0 + n; cx++) {
      if (cellSeen(m, cx, cy) || now.has(`${cx},${cy}`)) row += kindOf(data, cx, cy).toUpperCase();
      else row += sheetAt(m, (cx + 0.5) * CHART_CELL, (cy + 0.5) * CHART_CELL) ? kindOf(data, cx, cy) : " ";
    }
    rows.push(row.trimEnd());
  }

  const ways: Chart["ways"] = [];
  const nameOf = (id: string) => realm.settlements[id]?.name;
  const known = (id: string) => placeKnown(p, id) !== null;
  /** The known stretches of a line, as flat x, y lists; `cut` hears where each one ends short of the line's own end. */
  const stretches = (pts: RoadPoint[], cut?: (end: RoadPoint, toStart: boolean) => void): number[][] => {
    const out: number[][] = [];
    let run: number[] = [];
    let prev: RoadPoint | null = null;
    const flush = () => {
      if (run.length >= 4) out.push(run);
      run = [];
    };
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)]!;
      const b = pts[i]!;
      const steps = i === 0 ? 1 : Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / CHART_CELL));
      for (let k = 1; k <= steps; k++) {
        const q = { x: Math.round(a.x + ((b.x - a.x) * k) / steps), y: Math.round(a.y + ((b.y - a.y) * k) / steps) };
        if (inWindow(q) && shown(q)) {
          if (run.length === 0 && prev) cut?.(q, true);
          run.push(q.x, q.y);
        } else if (run.length > 0) {
          if (prev) cut?.(prev, false);
          flush();
        }
        prev = q;
      }
    }
    flush();
    return out;
  };
  const meets = (pts: RoadPoint[]) => {
    let [lx, ly, ux, uy] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const q of pts) (lx = Math.min(lx, q.x)), (ly = Math.min(ly, q.y)), (ux = Math.max(ux, q.x)), (uy = Math.max(uy, q.y));
    return ux >= x0 && lx < x0 + size && uy >= y0 && ly < y0 + size;
  };
  const roads: Chart["roads"] = [];
  for (const r of data.roads) {
    if (r.id.startsWith("spur:") || !meets(r.pts)) continue;
    // The far ends of what they know of a road, with where it goes on to: only a place they have heard of.
    const ends = new Map<string, RoadPoint>();
    for (const pts of stretches(r.pts, (q, toStart) => {
      const to = toStart ? r.a : r.b;
      if (known(to) && (!toStart || !ends.has(to))) ends.set(to, q);
    })) roads.push({ pts, main: r.main });
    for (const [id, q] of ends) ways.push({ ...q, text: `to ${nameOf(id) ?? "the next place"}` });
  }
  const rivers: Chart["rivers"] = [];
  for (const r of land.draw.rivers) if (meets(r.pts)) for (const pts of stretches(r.pts)) rivers.push({ pts, half: r.half });

  const places: Chart["places"] = [];
  const onSheet = (q: RoadPoint) => {
    const s = sheetAt(m, q.x, q.y);
    return s ? (s.who ? `on the map ${s.by} drew you` : "on the map you bought") : null;
  };
  const visited = (d: number) => (d >= day ? "you were here today" : `you were here on day ${d}`);
  for (const f of data.footprints) {
    const s = realm.settlements[f.id];
    const q = { x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 };
    // Towns past the window are sent too: the adapter points to them from its edge.
    if (!s || s.way || Math.hypot(q.x - at.x, q.y - at.y) > TOWNS_WITHIN) continue;
    const how = placeKnown(p, f.id);
    const map = onSheet(q);
    const base = { id: f.id, kind: s.kind, name: s.name, ...q };
    const note = p.places?.[f.id];
    if (how === "visited") places.push({ ...base, known: "been", note: p.site === f.id && !p.road ? "you are here" : visited(note?.visited ?? day) });
    else if (seen(q)) places.push({ ...base, known: "seen", note: "you have seen it from outside" });
    else if (map) places.push({ ...base, known: "map", note: map });
    else if (how === "heard") places.push({ ...base, known: "told", note: `heard of from ${note?.heard?.from ?? "others"}` });
  }
  for (const pl of data.places) {
    if (UNMARKED.has(pl.kind) || !inWindow(pl.at)) continue;
    const local = pl.area ? `${pl.area.site}:${pl.kind === "mine" ? "mine" : pl.area.id}` : undefined;
    const lies = local ? land.placed.get(local) : undefined;
    const q = lies ? { x: (lies.x0 + lies.x1) >> 1, y: (lies.y0 + lies.y1) >> 1 } : { x: Math.round(pl.at.x), y: Math.round(pl.at.y) };
    const been = Math.max(m?.been?.[pl.id] ?? -1, (local ? m?.been?.[local] : undefined) ?? -1, (pl.site ? p.places?.[pl.site]?.visited : undefined) ?? -1);
    const base = { id: pl.id, kind: pl.kind, name: pl.name, ...q };
    const map = onSheet(q);
    if (been >= 0) places.push({ ...base, known: "been", note: visited(been) });
    else if (seen(pl.on) || seen(q)) places.push({ ...base, known: "seen", note: "you have passed it" });
    else if (map) places.push({ ...base, known: "map", note: map });
  }
  // Off the road (N27): what they have found, been told of or have marked on a map.
  for (const [id, k] of Object.entries(m?.pois ?? {})) {
    if (!inWindow(k)) continue;
    const been = m?.been?.[id];
    const base = { id, kind: k.kind, name: k.name, x: k.x, y: k.y };
    if (been !== undefined) places.push({ ...base, known: "been", note: visited(been) });
    else if (k.how === "found" || seen(k)) places.push({ ...base, known: "seen", note: "you have seen it from a way off" });
    else places.push({ ...base, known: k.how === "map" ? "map" : "told", note: k.how === "map" ? (onSheet(k) ?? "on a map you hold") : `you were told of it on day ${k.day}` });
  }
  // A gang's camp, once they have come upon it (N26F).
  for (const t of territoriesNow(realm, data)) {
    if (t.kind !== "gang" || !t.camp || !p.known?.[`camp:${t.owner}`] || !inWindow(t.camp)) continue;
    places.push({ id: `camp:${t.owner}`, kind: "camp", name: `the camp of ${realm.factions[t.owner]?.name ?? "outlaws"}`, x: Math.round(t.camp.x), y: Math.round(t.camp.y), known: "seen", note: "you have found it" });
  }

  const chart: Chart = { cell: CHART_CELL, x0, y0, w: n, h: n, rows, roads, rivers, ways, places, at: { x: at.x, y: at.y }, lost: !!m?.lost };
  last = { player: p, data, key, chart };
  return chart;
}

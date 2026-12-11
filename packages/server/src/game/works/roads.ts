import type { RoadData, RoadPath } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { peekDisasters } from "../disaster/model.js";
import { roadDataOf, TOLL } from "../road/generateRoads.js";
import { dayStartMinute, journeysOf } from "../road/journeys.js";
import { transfer } from "../realm/ledger.js";
import { hear, realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { dueToday } from "../liveness/common.js";
import { buildOf, builtOf, logRealm, peekBuild, ROAD_WORDS, roadStateOf, SCALE, type BuildState, type RoadState, type Site } from "./built.js";
import { townBuilder, townsfolk } from "./builders.js";
import { sitesAt, startSite, type SiteOpts } from "./sites.js";

/**
 * Roads, bridges, inns and tolls (N96 R1, R2, R4, E18).
 *
 * - R1: each road has a quality (overgrown, track, road, paved), a condition and its traffic (journeys over it in a week, and the trade
 *   its two ends make). Traffic and winter wear it; a busy road is mended and improved by the bigger end (by forced labour where the lord
 *   has no coin), and an unused one grows over and goes back to a track. Hours on the road follow its quality (`routePace`).
 * - R2: a flood may wash a bridge away: the road is cut (`brokenRoads`, closed with the snow and the flooded fords) until it is rebuilt; a
 *   busy ford gets a bridge built over it, and floods no longer shut it.
 * - E18: the lord at the bigger end sets the toll at its bridges, ferries and toll gates: up when the coffers are low, down when the trade
 *   goes elsewhere. A heavy toll cuts the traffic, some of it is smuggled past, and the toll is paid by the other end's merchants.
 * - R4: an inn lives on its roads' traffic; one whose road dies closes; a busy one hears the news its neighbours have.
 */

const MAIN = new Set(["town", "city", "capital"]);
const ends = (realm: Realm, r: RoadPath): [Settlement, Settlement] | null => {
  const a = realm.settlements[r.a];
  const b = realm.settlements[r.b];
  if (!a || !b || a.abandoned || b.abandoned) return null;
  return [a, b];
};
const bigger = (a: Settlement, b: Settlement): Settlement => ((SCALE[b.kind] ?? 1) * b.population > (SCALE[a.kind] ?? 1) * a.population ? b : a);
const other = (r: RoadPath, s: Settlement, realm: Realm): Settlement | undefined => realm.settlements[r.a === s.id ? r.b : r.a];

/** A road's state, made on first need: a main road starts as a road, a lane as a track. */
function stateOf(st: BuildState, r: RoadPath): RoadState {
  return (st.roads[r.id] ??= { q: r.main ? 2 : 1, cond: 80, use: r.main ? 6 : 2 });
}

/** Journeys over each road in the last week. */
function weekTraffic(realm: Realm, day: number): Map<string, number> {
  const from = dayStartMinute(day - 7);
  const out = new Map<string, number>();
  for (const j of journeysOf(realm)) {
    if (j.depart < from || j.depart >= dayStartMinute(day + 1)) continue;
    const n = Math.max(1, j.party?.length ?? 1);
    for (const r of j.roads ?? []) out.set(r.id, (out.get(r.id) ?? 0) + n);
  }
  return out;
}

/** What a road takes in tolls (copper a traveller at the old rate), from its crossings and gates. */
function baseToll(data: RoadData, roadId: string, st: BuildState): number {
  let t = 0;
  for (const c of data.crossings) if (c.road === roadId && c.toll && st.crossings[c.id]?.broken === undefined) t += c.toll;
  for (const p of data.places) if (p.road === roadId && p.kind === "tollgate") t += p.toll ?? TOLL.border;
  return t;
}

/** The day's roads: those whose week it is. */
export function roadsDay(realm: Realm, day: number, opts: SiteOpts): void {
  if (!config.society.roadWear) return;
  const data = roadDataOf(realm);
  const st = buildOf(realm);
  floods(realm, data, st, day);
  const due = data.roads.filter((r) => !r.id.startsWith("spur:") && dueToday(r.id, day));
  if (due.length === 0) return;
  const traffic = weekTraffic(realm, day);
  for (const r of due) {
    const e = ends(realm, r);
    if (!e) continue;
    roadWeek(realm, data, st, r, e, traffic.get(r.id) ?? 0, day, opts);
  }
}

function roadWeek(realm: Realm, data: RoadData, st: BuildState, r: RoadPath, [a, b]: [Settlement, Settlement], journeys: number, day: number, opts: SiteOpts): void {
  const s = stateOf(st, r);
  // Trade between the two ends besides the journeys: their size and how well they live.
  const trade = ((a.population + b.population) / 150) * ((a.prosperity + b.prosperity) / 120);
  const toll = s.toll ?? 1;
  // A heavy toll sends trade another way (E18).
  const week = (journeys + trade) / toll ** 0.7;
  s.use = Math.round((s.use * 0.75 + week * 0.25) * 100) / 100;
  // Wear: traffic and winter; an unused road grows over.
  s.cond = Math.max(0, s.cond - (0.4 + week * 0.04) * (seasonOf(day) === "winter" ? 1.5 : 1) - (s.use < 1 ? 3 : 0));
  if (s.cond <= 0 && s.q > 0) {
    s.q--;
    s.cond = 60;
    tally(realm, "roads_decayed");
    logRealm(st, day, `the road from ${a.name} to ${b.name} has gone back to ${s.q === 0 ? "grass" : `a ${ROAD_WORDS[s.q]}`}`);
    realmNews(realm, day, a.id, "building", s.q === 0 ? `Grass has grown over the road from ${a.name} to ${b.name}: hardly anyone goes that way now.` : `The road from ${a.name} to ${b.name} has worn back to a ${ROAD_WORDS[s.q]}.`, 1, [a.name, b.name], { why: s.use < 1 ? "nobody uses it" : "nobody mended it" });
  }
  const lord = bigger(a, b);
  const open = sitesAt(realm).filter((x) => x.road === r.id);
  // A washed-out bridge is rebuilt first (R2).
  for (const c of data.crossings) {
    if (c.road !== r.id || st.crossings[c.id]?.broken === undefined || open.some((x) => x.crossing === c.id)) continue;
    const cost = Math.round(400 * (SCALE[lord.kind] ?? 1) * 0.5);
    if (startSite(realm, lord, day, { kind: "bridge", road: r.id, crossing: c.id, by: lord.treasury > cost ? townBuilder(lord) : townsfolk(lord), why: `to open the road to ${other(r, lord, realm)?.name ?? "its neighbour"} again`, cost }, opts)) return;
  }
  if (open.length > 0) return;
  // A busy ford gets a bridge (R2).
  const ford = data.crossings.find((c) => c.road === r.id && c.kind === "ford" && st.crossings[c.id]?.bridged === undefined);
  if (ford && s.use >= 8 && unitFor(realm.seed, "ford-bridge", r.id, day) < 0.3) {
    const cost = Math.round(400 * (SCALE[lord.kind] ?? 1) * 0.5);
    if (startSite(realm, lord, day, { kind: "bridge", road: r.id, crossing: ford.id, by: lord.treasury > cost * 2 ? townBuilder(lord) : townsfolk(lord), why: "over the ford, that floods every spring", cost }, opts)) return;
  }
  // Mend a busy road that is wearing out; improve one busy for its quality (R1, G9 where the lord has no coin).
  const cost = Math.round((r.length / 400 + 1) * 30 * (SCALE[lord.kind] ?? 1));
  const by = { ...townBuilder(lord), kind: "lord" as const, name: lord.leader ? (realm.figures[lord.leader]?.name ?? `the lord of ${lord.name}`) : `the lord of ${lord.name}` };
  if (s.cond < 40 && s.use >= 2) startSite(realm, lord, day, { kind: "mend_road", road: r.id, by, why: `to mend the road to ${other(r, lord, realm)?.name}`, cost }, opts);
  else if (s.q < 3 && s.use >= [2, 5, 10][s.q]! && (s.q < 2 || (MAIN.has(a.kind) && MAIN.has(b.kind))) && unitFor(realm.seed, "road-improve", r.id, day) < 0.4) {
    startSite(realm, lord, day, { kind: "road", road: r.id, by, why: `to make the way to ${other(r, lord, realm)?.name} a ${ROAD_WORDS[s.q + 1]}`, cost: cost * (s.q + 1) * 2 }, opts);
  }
  tolls(realm, data, st, r, s, lord, lord === a ? b : a, day);
}

/** E18: the toll set, paid and smuggled. */
function tolls(realm: Realm, data: RoadData, st: BuildState, r: RoadPath, s: RoadState, lord: Settlement, payer: Settlement, day: number): void {
  const base = baseToll(data, r.id, st);
  if (base <= 0) return;
  const toll = s.toll ?? 1;
  // Up when the coffers are low, down when the trade has gone elsewhere.
  if (lord.treasury < lord.population && toll < 3 && unitFor(realm.seed, "toll-up", r.id, day) < 0.25) {
    s.toll = toll + 0.5;
    tally(realm, "tolls_raised");
    realmNews(realm, day, lord.id, "building", `${lord.name} has raised its toll on the road to ${payer.name}: merchants grumble and some look for another way.`, 2, [lord.name, payer.name], { why: "its coffers are low" });
  } else if (toll > 1 && s.use < 2) {
    s.toll = toll - 0.5;
    if (s.toll <= 1) delete s.toll;
    realmNews(realm, day, lord.id, "building", `${lord.name} has lowered its toll on the road to ${payer.name}, the trade having gone elsewhere.`, 1, [lord.name, payer.name]);
  }
  const t = s.toll ?? 1;
  // The week's tolls: the other end's merchants pay; under a heavy toll some slip past (N47).
  const smuggled = t >= 2 ? 0.3 : 0;
  const due = Math.min(Math.floor(payer.treasury * 0.02), Math.round(s.use * base * t * 0.1 * (1 - smuggled)));
  if (due > 0) transfer(realm, `s:${payer.id}`, `s:${lord.id}`, due, `tolls on the road to ${lord.name}`, undefined, day);
  if (smuggled > 0 && unitFor(realm.seed, "toll-smuggle", r.id, day) < 0.15) {
    tally(realm, "tolls_smuggled");
    realmNews(realm, day, lord.id, "crime", `Smugglers are taking goods round the toll on the road from ${payer.name} to ${lord.name} by night.`, 1, [lord.name, payer.name], { why: "the toll is heavy" });
  }
}

/** R2: a flood since yesterday may wash away the bridges on its place's roads. */
function floods(realm: Realm, data: RoadData, st: BuildState, day: number): void {
  for (const d of peekDisasters(realm)?.list ?? []) {
    if (d.kind !== "flood" || d.day < day - 2 || d.day > day || st.seen.includes(d.id)) continue;
    st.seen.push(d.id);
    if (st.seen.length > 60) st.seen.splice(0, st.seen.length - 60);
    const s = realm.settlements[d.site];
    if (!s) continue;
    for (const c of data.crossings) {
      const road = data.roads.find((r) => r.id === c.road);
      if (!road || (road.a !== s.id && road.b !== s.id)) continue;
      const cs = st.crossings[c.id];
      const bridge = c.kind === "bridge" || cs?.bridged !== undefined;
      if (!bridge || cs?.broken !== undefined) continue;
      const cond = st.roads[road.id]?.cond ?? 80;
      if (unitFor(realm.seed, "bridge-wash", c.id, d.id) >= 0.25 * (1.3 - cond / 100)) continue;
      (st.crossings[c.id] ??= {}).broken = day;
      tally(realm, "bridges_lost");
      const o = realm.settlements[road.a === s.id ? road.b : road.a];
      logRealm(st, day, `the bridge on the road from ${s.name} to ${o?.name} was washed away`);
      realmNews(realm, day, s.id, "disaster", `The flood at ${s.name} has washed away the bridge on the road to ${o?.name ?? "its neighbour"}: the road is cut until it is rebuilt.`, 4, [s.name, ...(o ? [o.name] : [])], { why: d.cause });
    }
  }
}

/** A road or bridge site done. */
export function finishRoad(realm: Realm, x: Site, day: number): void {
  const st = buildOf(realm);
  const s = realm.settlements[x.site];
  if (!s) return;
  if (x.kind === "bridge" && x.crossing) {
    const c = (st.crossings[x.crossing] ??= {});
    const was = c.broken !== undefined;
    delete c.broken;
    if (!was) c.bridged = day;
    tally(realm, "bridges_built");
    realmNews(realm, day, s.id, "building", was ? `The bridge on the road from ${s.name} has been rebuilt, and the road is open again.` : `A bridge has been built over the ford near ${s.name}: floods will not shut the road now.`, 3, [s.name], { why: x.why });
    return;
  }
  const r = x.road ? st.roads[x.road] : undefined;
  if (!r) return;
  r.cond = 100;
  if (x.kind === "road") r.q = Math.min(3, r.q + 1);
  tally(realm, x.kind === "road" ? "roads_improved" : "roads_mended");
  if (x.kind === "road") realmNews(realm, day, s.id, "building", `The way out of ${s.name} is now a ${ROAD_WORDS[r.q]}${x.corvee ? `, laid by the households' unpaid days` : ""}.`, 2, [s.name], { why: x.why });
}

/** R4: a place's inn, on its roads' traffic. */
export function innWeek(realm: Realm, s: Settlement, day: number): void {
  if (!config.society.roadWear) return;
  const isInn = !!s.way || (s.buildings.inn ?? 0) > 0;
  if (!isInn) return;
  let use = 0;
  if (s.way) {
    const data = roadDataOf(realm);
    const p = data.places.find((x) => x.kind === "waystation" && x.site === s.id);
    const r = p ? data.roads.find((x) => x.id === p.road) : undefined;
    if (r) use = roadStateOf(realm, r.a, r.b)?.use ?? (r.main ? 6 : 2);
  } else for (const n of s.roads) use += roadStateOf(realm, s.id, n)?.use ?? 2;
  const busy = Math.round(Math.min(1, use / 12) * 100) / 100;
  const b = builtOf(s);
  const inn = (b.inn ??= { busy });
  inn.busy = busy;
  const year = config.daysPerYear;
  if (busy < 0.1) inn.low ??= day;
  else delete inn.low;
  if (inn.shut === undefined && inn.low !== undefined && day - inn.low > year) {
    inn.shut = day;
    tally(realm, "inns_shut");
    realmNews(realm, day, s.id, "building", `The inn at ${s.name} has closed its doors and its sign hangs crooked: nobody comes this way now.`, 2, [s.name], { why: "the road has died" });
  } else if (inn.shut !== undefined && busy >= 0.25) {
    delete inn.shut;
    realmNews(realm, day, s.id, "building", `The inn at ${s.name} has opened again, with the traffic back on the road.`, 1, [s.name]);
  }
  // A busy innkeeper hears everything: the newest news its neighbours have, passed on.
  if (busy >= 0.4 && inn.shut === undefined) {
    const heard = realm.heard[s.id] ?? {};
    for (const n of s.roads) {
      const there = realm.heard[n] ?? {};
      const newest = Object.entries(there).filter(([id]) => !heard[id]).sort((x, y) => y[1][0] - x[1][0] || (x[0] < y[0] ? -1 : 1))[0];
      if (newest && hear(realm, s.id, newest[0], day, n, "the inn")) {
        tally(realm, "inn_news");
        break;
      }
    }
  }
}

/** A place's roads for the view: the other end, quality, traffic, toll and crossing. */
export function roadsOfPlace(realm: Realm, s: Settlement): Array<{ to: string; quality: number; use: number; toll?: number; crossing?: string }> {
  const st = peekBuild(realm);
  if (!config.society.roadWear || !st) return [];
  const data = roadDataOf(realm);
  const out: Array<{ to: string; quality: number; use: number; toll?: number; crossing?: string }> = [];
  for (const r of data.roads) {
    if (r.id.startsWith("spur:") || (r.a !== s.id && r.b !== s.id)) continue;
    const o = realm.settlements[r.a === s.id ? r.b : r.a];
    if (!o) continue;
    const rs = st.roads[r.id];
    const c = data.crossings.find((x) => x.road === r.id);
    const cs = c ? st.crossings[c.id] : undefined;
    const open = c ? sitesAt(realm).some((x) => x.crossing === c.id) : false;
    const crossing = c ? (cs?.broken !== undefined ? (open ? "building" : "broken") : cs?.bridged !== undefined ? "bridge" : c.kind) : undefined;
    out.push({ to: o.name, quality: rs?.q ?? (r.main ? 2 : 1), use: Math.round((rs?.use ?? 0) * 10) / 10, ...(rs?.toll ? { toll: rs.toll } : {}), ...(crossing ? { crossing } : {}) });
  }
  return out.slice(0, 8);
}

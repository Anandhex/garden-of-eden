import { landOfKind } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { knob } from "../../catalog/tuning.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { check, unitFor, type Rng } from "../dice.js";
import { squalorOf } from "../epidemic/model.js";
import { peekEcology } from "../ecology/model.js";
import { repairDays } from "../marks/rules.js";
import { killPerson } from "../people/index.js";
import { owedOf } from "../office/repute.js";
import { crowding } from "../realm/houses.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { siteMap } from "../../web/sites.js";
import { dailyChance, seasonOf, weatherAtSite, yearNo } from "../weather.js";
import type { PlayerState } from "../../npc/types.js";
import { BUCKET_JOBS, fightersOf, spreadFire, type FireResult } from "./fire.js";
import { heldToday } from "../live/model.js";
import { holdFire } from "../live/hold.js";
import { crowdHands, handsFrom } from "../realm/crowd.js";
import { disastersOf, inDrought, openCollapse, type Disaster, type DisasterState } from "./model.js";
import { roadDataOf } from "../road/generateRoads.js";
import { bridgedCrossings, fireWorksMod } from "../works/built.js";
import type { BandData } from "../unrest/bands.js";
import type { Rec } from "../../store/recordStore.js";

/**
 * The disasters' day (N62), for the whole realm, run by society/day.ts. Each kind's chance comes from the place (plan decision 1):
 *
 * - **Fire:** dense wooden places, forges and inns, dry days and droughts, winter hearths, dirt. It spreads on the place's real map
 *   (fire.ts); the burned buildings get `burned` marks and are rebuilt as N31's marks are (sooner in a place doing well); some die; a
 *   burned granary loses stores.
 * - **Drought:** on the first day of autumn a place whose spring and summer had too few wet days is in drought for the year: its harvest
 *   is cut (harvest.ts reads `inDrought`), its land carries less (N60), and fires come easier.
 * - **Flood:** river valleys, marshes and coasts in spring, after storms and days of rain: stores spoiled, a few drowned.
 * - **Mine collapse:** deeper and older (worked-down, N60) mines more; it traps the miners working there (named rows where the people are
 *   rows), who die a few a day unless dug out by their fellows or the player (`rescueMiners`); the mine is shut while it's shored up.
 * - **Aftermath:** the liege sends relief (coin moved from its coffers: N69's ledger) or doesn't, and then the families of the dead bear a
 *   grievance against it (N58 reads them).
 */

export const FIRE_YEARLY = knob("disaster.fire_yearly", 0.05, [0, 1], "A place's yearly chance of a fire, before crowding, forges, inns, dry weather and dirt raise it.");
export const FLOOD_YEARLY = knob("disaster.flood_yearly", 0.08, [0, 1], "A low wet place's yearly chance of a flood, taken on stormy spring days.");
export const COLLAPSE_YEARLY = knob("disaster.collapse_yearly", 0.03, [0, 1], "A mine's yearly chance of falling in, per level of mine, raised as the seam is worked out.");
/** Wet days (rain, storm or snow) in spring and summer under this share of the half year: a drought. */
export const DROUGHT_WET = knob("disaster.drought_wet", 0.18, [0, 1], "Wet days (rain, storm or snow) in spring and summer under this share of the half year: a drought.");
/** Each day trapped, a trapped miner's chance of dying (air, injuries); after this many days nobody is left alive down there. */
export const TRAPPED_DEATH = knob("disaster.trapped_death", 0.12, [0, 1], "Each day trapped, a trapped miner's chance of dying.");
export const TRAPPED_DAYS = knob("disaster.trapped_days", 6, [0, 24], "TRAPPED_DAYS in game/disaster/day.ts", { int: true });

const DENSE: Record<string, number> = { hamlet: 0.4, village: 0.7, town: 1.1, city: 1.4, capital: 1.5 };

/** Low wet land that floods with the melt and the storms of spring; dry country whose gullies fill in an hour when a storm breaks. */
const SPRING_FLOODS: ReadonlySet<string> = new Set(["valley", "marsh", "coast", "lakeland"]);
const FLASH_FLOODS: ReadonlySet<string> = new Set(["badlands", "desert"]);

export interface DisasterDayOptions {
  store?: WorldStore;
  live?: ReadonlySet<string>;
}

export function disastersDay(realm: Realm, day: number, opts: DisasterDayOptions = {}): void {
  const st = disastersOf(realm);
  const season = seasonOf(day);
  const year = yearNo(day);
  const autumnBegins = season === "autumn" && seasonOf(day - 1) !== "autumn";
  const droughtNow: string[] = [];
  // Sworn bands by place, read once a day (N62 arson): only those that have left threats can light a fire.
  const bandsBy = new Map<string, Array<Rec<BandData>>>();
  if (opts.store && config.society.unrest) for (const b of opts.store.records.open<BandData>("band", (r) => r.data.threats >= 2).sort((a, b) => (a.id < b.id ? -1 : 1))) bandsBy.set(b.site ?? "", [...(bandsBy.get(b.site ?? "") ?? []), b]);
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (s.abandoned || s.way || s.nomadic) continue;
    if (autumnBegins && judgeDrought(realm, st, s, day, year)) droughtNow.push(s.id);
    const u = (k: string) => unitFor(realm.seed, "disaster", k, s.id, day);
    // Fire, and fires set on purpose.
    const dry = dryness(realm, s, day, year);
    const bands = bandsBy.get(s.id);
    if (bands) bandArson(realm, s, day, opts, bands);
    if (s.population >= 10 && u("fire") < fireChance(s, day, dry)) {
      // On the day being lived it breaks out at an hour of the day and burns by the clock (game/live/fire.ts).
      if (heldToday(realm, s.id, day)) holdFire(realm, s.id, day, dry);
      else fire(realm, st, s, day, dry, opts);
    }
    // Flood: wet low land in spring, after the storms.
    if ((SPRING_FLOODS.has(s.terrain) ? season === "spring" : FLASH_FLOODS.has(s.terrain) && season !== "winter") && stormy(realm, s.id, day) && u("flood") < dailyChance(FLOOD_YEARLY() * 4)) flood(realm, st, s, day, opts);
    // A mine falls in.
    const mine = s.buildings.mine ?? 0;
    if (mine > 0 && !openCollapse(realm, s.id) && !st.list.some((d) => d.kind === "collapse" && d.site === s.id && (d.shutUntil ?? 0) > day)) {
      const dep = peekEcology(realm)?.deposits[s.id];
      const worked = dep && dep.start > 0 ? 1 - dep.ore / dep.start : 0.3;
      if (dep?.ore !== 0 && u("collapse") < dailyChance(COLLAPSE_YEARLY() * mine * (1 + 2 * worked))) collapse(realm, st, s, day, opts);
    }
  }
  if (droughtNow.length > 0) droughtNews(realm, droughtNow, day);
  for (const d of st.list.filter((x) => x.kind === "collapse" && x.ended === undefined)) trappedDay(realm, d, day, opts);
  if (st.list.length > 300) st.list = st.list.filter((d) => d.ended === undefined || day - d.ended < 4 * config.daysPerYear);
}

/** A place's chance of a fire today: dense and wooden, forges and inns, dry, winter hearths, dirt (plan step 1). */
export function fireChance(s: Settlement, day: number, dry: number): number {
  const yearly = FIRE_YEARLY() * (DENSE[s.kind] ?? 1) * Math.max(0.6, Math.min(1.6, crowding(s))) * (1 + 0.15 * ((s.buildings.smithy ?? 0) + (s.buildings.inn ?? 0))) * dry * (seasonOf(day) === "winter" ? 1.2 : 1) * (1 + 0.5 * squalorOf(s));
  // A cistern and a well at hand (N96 B5).
  return dailyChance(Math.min(0.6, yearly * fireWorksMod(s)));
}

/** How dry it is for a fire: days since the last rain, a drought, a storm's wind. 1 on an ordinary day. */
export function dryness(realm: Realm, s: Settlement, day: number, year = yearNo(day)): number {
  let since = 0;
  for (let d = day; d > day - 6; d--) {
    const w = weatherAtSite(realm, s.id, d);
    if (w === "rain" || w === "snow") break;
    since++;
  }
  const storm = weatherAtSite(realm, s.id, day) === "storm" ? 1.3 : 1;
  return (0.8 + 0.1 * since) * (inDrought(realm, s.id, year) ? 1.6 : 1) * storm;
}

const wet = (w: string) => w === "rain" || w === "storm" || w === "snow";
function stormy(realm: Realm, site: string, day: number): boolean {
  if (weatherAtSite(realm, site, day) !== "storm") return false;
  let n = 0;
  for (let d = day - 1; d >= day - 4; d--) if (wet(weatherAtSite(realm, site, d))) n++;
  return n >= 1;
}

/** A fire: spread on the map, the toll, marks, news, the liege's answer. */
export function fire(realm: Realm, st: DisasterState, s: Settlement, day: number, dry: number, opts: DisasterDayOptions, start?: number, arson?: Disaster["arson"]): Disaster {
  // The bucket line is the place's own people by id where they are rows (user rule 2026-12-01: every NPC tracked); a number where they're a number.
  // (The player's own fire is lit outside the realm's day: the place's rows are read as they are, the place being the player's own.)
  const want = { site: s.id, n: fightersOf(s), jobs: BUCKET_JOBS, ref: `fire:${s.id}` };
  const line = crowdHands(realm, day, want) ?? (opts.store && opts.live?.has(s.id) ? handsFrom(opts.store.people.loadSite(s.id, "full") as PersonRow[], realm.seed, day, want) : null);
  const r = spreadFire(realm, s, day, { dry, fighters: line ? line.length : fightersOf(s), ...(start !== undefined ? { start } : {}) });
  return fireToll(realm, st, s, day, dry, r, line, opts, arson);
}

/** What a fire that is out leaves: the dead, the burned homes, the news, the liege's answer. */
export function fireToll(realm: Realm, st: DisasterState, s: Settlement, day: number, dry: number, r: FireResult, line: ReadonlyArray<{ id: string }> | null, opts: DisasterDayOptions, arson?: Disaster["arson"], saved = 0): Disaster {
  const cause = arson ? `a fire set by ${arson.by === "player" ? "a stranger's hand" : arson.name}${arson.against ? ` against ${arson.against}` : ""}` : r.startKind === "smithy" ? "a spark from the forge" : r.startKind === "inn" ? "the inn's kitchen" : dry > 1.4 ? "a dry wind and a hearth left burning" : "a hearth left burning";
  const d: Disaster = { id: `ds${st.next++}`, kind: "fire", site: s.id, day, cause, burned: r.burned, houses: r.houses, of: r.of, dead: 0, ended: day, ...(arson ? { arson } : {}), ...(line ? { fought: line.map((x) => x.id) } : {}) };
  if (line) tally(realm, "bucket_line", line.length);
  if (arson) tally(realm, "arsons");
  st.list.push(d);
  tally(realm, "fires");
  if (r.burned.length === 0) return d;
  // Some inside don't get out: one in ten burned houses, more at night (by the dice).
  const dead = r.burned.filter((i) => unitFor(realm.seed, "fire-dead", s.id, day, i) < 0.1).slice(saved).length;
  d.dead = dead;
  if (dead > 0) die(realm, s, dead, `fire:${day}:${s.id}`, day, opts);
  if (r.burned.some((i) => /granary|market/.test(siteMap(s, "village", realm).buildings[i]?.kind ?? ""))) {
    d.food = Math.min(s.food, 10);
    s.food -= d.food;
  }
  if (opts.store) {
    const m = siteMap(s, "village", realm);
    for (const i of r.burned) {
      const b = m.buildings[i]!;
      opts.store.marks.add({ id: `fire:${s.id}:${day}:${i}`, site: s.id, kind: "burned", x: b.x, y: b.y, w: b.w, h: b.h, building: i, ref: `fire:${day}:${s.id}`, label: "burned in the fire", since: day, ends: day + repairDays(s), data: null });
    }
  }
  const big = r.burned.length >= 6;
  realmNews(realm, day, s.id, "disaster", `Fire in ${s.name}: ${d.cause} set ${r.burned.length === 1 ? "a building" : `${r.burned.length} buildings`} burning${r.houses > 0 ? ` (${r.houses} of them homes)` : ""}${dead > 0 ? `, and ${dead} died` : ""}.`, big ? 6 : 3, [s.name], { why: d.cause });
  if (r.houses >= 3 || dead > 0) aftermath(realm, s, d, day);
  return d;
}

/** The dead of a disaster: picked among the rows by the people's day (a casualty order), or taken off the number. */
function die(realm: Realm, s: Settlement, n: number, event: string, day: number, opts: DisasterDayOptions): void {
  if (opts.live?.has(s.id)) realm.casualties.push({ site: s.id, cause: "accident", count: n, event, day });
  else s.population = Math.max(0, s.population - n);
  tally(realm, "disaster_dead", n);
}

/** Did the spring and summer bring too little rain? Then this place is in drought for the year. */
function judgeDrought(realm: Realm, st: DisasterState, s: Settlement, day: number, year: number): boolean {
  const half = Math.round(config.daysPerYear / 2);
  let w = 0;
  for (let d = day - half; d < day; d++) if (wet(weatherAtSite(realm, s.id, d))) w++;
  // Dry country is used to little rain: it takes less still to call it a drought there.
  const land = landOfKind(s.terrain);
  if (w / half >= DROUGHT_WET() * (land.dry ? 0.25 + land.wet * 1.6 : 1)) return false;
  st.droughts[s.id] = year;
  st.list.push({ id: `ds${st.next++}`, kind: "drought", site: s.id, day, cause: `${w} wet days in the spring and summer`, dead: 0, ended: day + Math.round(config.daysPerYear / 4) });
  tally(realm, "droughts");
  return true;
}

function droughtNews(realm: Realm, sites: string[], day: number): void {
  const names = sites.map((x) => realm.settlements[x]!.name);
  const by = new Map<string, string[]>();
  for (const x of sites) by.set(realm.settlements[x]!.kingdom ?? "", [...(by.get(realm.settlements[x]!.kingdom ?? "") ?? []), x]);
  for (const [, xs] of [...by].sort()) {
    const ns = xs.map((x) => realm.settlements[x]!.name);
    realmNews(realm, day, xs[0]!, "disaster", `Drought: the spring and summer were too dry round ${ns.length > 3 ? `${ns.slice(0, 3).join(", ")} and ${ns.length - 3} more places` : ns.join(" and ")}; the harvest will be thin.`, 5, ns.slice(0, 3));
  }
  void names;
}

/** A flood: the low part of the place under water for days: stores spoiled, a few drowned. */
export function flood(realm: Realm, st: DisasterState, s: Settlement, day: number, opts: DisasterDayOptions): void {
  const lost = Math.min(s.food, 6 + Math.round(unitFor(realm.seed, "flood-food", s.id, day) * 8));
  s.food -= lost;
  const dead = Math.floor(s.population * 0.004 * unitFor(realm.seed, "flood-dead", s.id, day));
  const d: Disaster = { id: `ds${st.next++}`, kind: "flood", site: s.id, day, cause: s.terrain === "coast" ? "a storm tide" : FLASH_FLOODS.has(s.terrain) ? "a cloudburst in the dry gullies" : "the spring melt and the storms", food: lost, dead, ended: day + FLOOD_DAYS() };
  const roads = floodRoadsOf(realm, s);
  if (roads.length > 0) d.roads = roads;
  st.list.push(d);
  tally(realm, "floods");
  if (roads.length > 0) tally(realm, "roads_flooded", roads.length);
  if (dead > 0) die(realm, s, dead, `flood:${day}:${s.id}`, day, opts);
  const shut = roads.map((id) => realm.settlements[roadOther(id, s.id)]?.name).filter((x): x is string => !!x);
  realmNews(realm, day, s.id, "disaster", `Flood at ${s.name}: ${d.cause} put the low streets under water; stores are spoiled${dead > 0 ? ` and ${dead} drowned` : ""}.${shut.length > 0 ? ` The fords are under water: the road${shut.length > 1 ? "s" : ""} to ${shut.join(" and ")} ${shut.length > 1 ? "are" : "is"} closed for ${FLOOD_DAYS()} days.` : ""}`, 4, [s.name, ...shut.slice(0, 3)], { why: d.cause });
  if (dead > 0 || lost >= 10) aftermath(realm, s, d, day);
}

/** Days a flood lasts (the low streets under water, the fords impassable). */
export const FLOOD_DAYS = knob("disaster.flood_days", 3, [0, 12], "Days a flood lasts (the low streets under water, the fords impassable).", { int: true });

/** The roads out of a place that a flood closes: those that cross a river at a ford or by a ferry (a bridge stands). */
export function floodRoadsOf(realm: Realm, s: Settlement): string[] {
  const data = roadDataOf(realm);
  // A ford with a bridge built over it (N96 R2) stands.
  const bridged = bridgedCrossings(realm);
  const wet = new Set(data.crossings.filter((c) => (c.kind === "ford" || c.kind === "ferry") && !bridged.has(c.id)).map((c) => c.road));
  return data.roads.filter((r) => (r.a === s.id || r.b === s.id) && wet.has(r.id)).map((r) => r.id).sort();
}
const roadOther = (id: string, site: string): string => {
  const [a, b] = id.split("~");
  return a === site ? (b ?? "") : (a ?? "");
};

/**
 * Arson (N62 with N38's `burn`): someone sets a fire in a building of a place. The same fire as any other, started there; the arsonist is
 * named on the record. `by` is a row or figure id, or "player".
 */
export function arson(realm: Realm, s: Settlement, building: number, day: number, by: { id: string; name: string; against?: string }, opts: DisasterDayOptions = {}): Disaster {
  return fire(realm, disastersOf(realm), s, day, dryness(realm, s, day), opts, building, { by: by.id, name: by.name, ...(by.against ? { against: by.against } : {}) });
}

/**
 * Bands set fires (N56's threats gone further): a sworn band that has left threats and is not lying low may burn its target's house (a
 * row's home) or the head's hall (a figure). The band's leader lights it; the record and news name them as the place does once it knows.
 */
export const ARSON_DAILY = knob("disaster.arson_daily", 0.04, [0, 1], "A sworn band's daily chance of burning its target's house or the head's hall.");
function bandArson(realm: Realm, s: Settlement, day: number, opts: DisasterDayOptions, bands: ReadonlyArray<Rec<BandData>>): void {
  const store = opts.store;
  if (!store || !opts.live?.has(s.id)) return;
  for (const b of bands) {
    const d = b.data;
    if (d.threats < 2 || (d.watched ?? 0) > day || d.revolt) continue;
    if (unitFor(realm.seed, "arson", b.id, day) >= ARSON_DAILY()) continue;
    const lead = store.people.get(d.leader);
    if (!lead || lead.death !== null) continue;
    const m = siteMap(s, "village", realm);
    const home = d.as === "row" ? store.people.get(d.target)?.home : null;
    const hall = m.buildings.findIndex((x) => /hall|manor|keep|palace|castle/.test(x.kind ?? ""));
    const at = home !== null && home !== undefined && m.buildings[home] ? home : hall >= 0 ? hall : -1;
    if (at < 0) continue;
    const by = { id: lead.id, name: lead.name, against: d.targetName };
    if (heldToday(realm, s.id, day)) holdFire(realm, s.id, day, dryness(realm, s, day), at, by);
    else arson(realm, s, at, day, by, opts);
    return;
  }
}

/** A mine falls in: the miners down it are trapped. */
export function collapse(realm: Realm, st: DisasterState, s: Settlement, day: number, opts: DisasterDayOptions): Disaster {
  const level = s.buildings.mine ?? 1;
  const want = 2 + level;
  const d: Disaster = { id: `ds${st.next++}`, kind: "collapse", site: s.id, day, cause: level >= 3 ? "a deep gallery giving way" : "an old shaft giving way", dead: 0, rescued: [], lost: [], shutUntil: day + 8 };
  if (opts.store && opts.live?.has(s.id)) {
    const miners = (opts.store.people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive && r.job === "miner").sort((a, b) => unitFor(realm.seed, "trapped", a.id, day) - unitFor(realm.seed, "trapped", b.id, day));
    d.trapped = miners.slice(0, want).map((r) => r.id);
  } else d.trappedCount = want;
  st.list.push(d);
  tally(realm, "collapses");
  const named = (d.trapped ?? []).map((id) => opts.store?.people.get(id)?.name ?? id);
  realmNews(realm, day, s.id, "disaster", `The mine at ${s.name} has fallen in: ${named.length > 0 ? `${named.slice(0, 4).join(", ")}${named.length > 4 ? ` and ${named.length - 4} more` : ""} are` : `${want} miners are`} trapped below.`, 6, [s.name, ...named.slice(0, 4)], { why: d.cause });
  if ((d.trapped?.length ?? d.trappedCount ?? 0) === 0) d.ended = day;
  return d;
}

/** A day of the trapped: their fellows dig (a chance to bring one or two out), some die; after TRAPPED_DAYS nobody is left alive. */
function trappedDay(realm: Realm, d: Disaster, day: number, opts: DisasterDayOptions): void {
  if (day <= d.day) return;
  const s = realm.settlements[d.site];
  const u = (k: string, i = 0) => unitFor(realm.seed, "trapped-day", d.id, k, day, i);
  const late = day - d.day >= TRAPPED_DAYS();
  if (d.trapped) {
    const still = d.trapped.filter((id) => !d.rescued!.includes(id) && !d.lost!.includes(id));
    still.forEach((id, i) => {
      if (!late && u("dig", i) < 0.15) return void d.rescued!.push(id);
      if (late || u("die", i) < TRAPPED_DEATH()) {
        d.lost!.push(id);
        if (opts.store) killPerson(realm, opts.store, id, { cause: "accident", day, note: `trapped in the mine at ${s?.name ?? d.site}`, event: `collapse:${d.day}:${d.site}` });
      }
    });
  } else {
    let n = d.trappedCount ?? 0;
    let out = 0;
    let died = 0;
    for (let i = 0; i < n; i++) {
      if (!late && u("dig", i) < 0.15) out++;
      else if (late || u("die", i) < TRAPPED_DEATH()) died++;
    }
    n -= out + died;
    d.trappedCount = n;
    d.rescued!.push(...Array.from({ length: out }, () => "a miner"));
    d.lost!.push(...Array.from({ length: died }, () => "a miner"));
    if (s && died > 0) s.population = Math.max(0, s.population - died);
  }
  d.dead = d.lost!.length;
  const left = d.trapped ? d.trapped.filter((id) => !d.rescued!.includes(id) && !d.lost!.includes(id)).length : (d.trappedCount ?? 0);
  if (left === 0) endCollapse(realm, d, day);
}

/** The digging is over (everyone out or lost): the news, and the liege's answer. Board rescues end it too (boardjobs/resolve.ts). */
export function endCollapse(realm: Realm, d: Disaster, day: number): void {
  d.ended = day;
  const s = realm.settlements[d.site];
  tally(realm, "disaster_dead", d.dead);
  realmNews(realm, day, d.site, "disaster", `The digging at ${s?.name ?? d.site}'s mine is over: ${d.rescued!.length} brought out alive, ${d.dead} lost.`, d.dead > 0 ? 5 : 4, [s?.name ?? d.site]);
  if (s && d.dead > 0) aftermath(realm, s, d, day);
}

/**
 * The player helps dig out the trapped miners (plan step 5): a hard check on strength (athletics or mining help), a day's work; on a
 * success one or two are brought out alive (named), on a failure nobody, and the player is hurt. Returns lines to show.
 */
export function rescueMiners(realm: Realm, store: WorldStore | undefined, player: PlayerState, day: number, rng: Rng): { ok: boolean; lines: string[]; saved: string[] } {
  const site = player.site;
  const d = site ? openCollapse(realm, site) : undefined;
  if (!d || !site) return { ok: false, lines: ["Nobody is trapped in a mine here."], saved: [] };
  const still = d.trapped ? d.trapped.filter((id) => !d.rescued!.includes(id) && !d.lost!.includes(id)) : [];
  const res = check(rng, player.attributes.strength, 14);
  if (!res.success) {
    const hurt = Math.ceil(player.maxHp * 0.1);
    player.hp = Math.max(1, player.hp - hurt);
    return { ok: false, lines: [`You dig all day with the miners' kin, but the rock keeps coming down (−${hurt} HP). Nobody is reached.`], saved: [] };
  }
  const n = res.total >= 18 ? 2 : 1;
  const saved: string[] = [];
  if (d.trapped) saved.push(...still.slice(0, n));
  else if ((d.trappedCount ?? 0) > 0) {
    const k = Math.min(n, d.trappedCount!);
    d.trappedCount! -= k;
    saved.push(...Array.from({ length: k }, () => "a miner"));
  }
  d.rescued!.push(...saved);
  player.renown = Math.min(100, (player.renown ?? 0) + 3 * saved.length);
  const names = saved.map((id) => store?.people.get(id)?.name ?? id);
  realmNews(realm, day, site, "disaster", `${player.name} dug ${names.join(" and ")} out of the fallen mine at ${realm.settlements[site]?.name ?? site}.`, 5, [player.name, ...names]);
  const left = d.trapped ? d.trapped.filter((id) => !d.rescued!.includes(id) && !d.lost!.includes(id)).length : (d.trappedCount ?? 0);
  if (left === 0) endCollapse(realm, d, day);
  return { ok: true, lines: [`You shore up the gallery and break through: ${names.join(" and ")} ${saved.length > 1 ? "are" : "is"} brought out alive.`], saved };
}

/**
 * The liege's answer (decision 6): relief (coin moved from its coffers to the stricken place) when it can spare it and its head is
 * minded to, otherwise none; then the families of the dead bear a grievance against the liege's head.
 */
function aftermath(realm: Realm, s: Settlement, d: Disaster, day: number): void {
  const liege = s.liege ? realm.settlements[s.liege] : undefined;
  if (!liege || liege.abandoned) return;
  const need = Math.round(40 * ((d.houses ?? 0) + d.dead * 2 + (d.food ?? 0) / 2));
  const minded = unitFor(realm.seed, "relief", d.id) < 0.6;
  if (minded && liege.treasury > need * 3) {
    const moved = transfer(realm, `s:${liege.id}`, `s:${s.id}`, need, `relief after the ${d.kind} at ${s.name}`, undefined, day);
    if (moved > 0) {
      d.relief = { from: liege.id, coin: moved };
      tally(realm, "reliefs");
      realmNews(realm, day, s.id, "disaster", `${liege.name} sent ${s.name} help after the ${d.kind === "collapse" ? "mine fell in" : d.kind}.`, 3, [liege.name, s.name]);
      return;
    }
  }
  d.relief = { from: liege.id, none: true };
  tally(realm, "neglects");
  if (liege.leader) {
    const owed = owedOf(realm);
    const event = `${d.kind}:${d.day}:${s.id}`;
    if (owed.grievances.length < 400) owed.grievances.push({ site: s.id, day, causes: [event], against: liege.leader, cause: `neglect:${event}`, weight: 0.3 });
  }
  realmNews(realm, day, s.id, "disaster", `No help came to ${s.name} from ${liege.name} after the ${d.kind === "collapse" ? "mine fell in" : d.kind}.`, 3, [s.name, liege.name], { why: "neglect" });
}

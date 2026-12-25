import type { WorldStore } from "../db.js";
import { knob } from "../../catalog/tuning.js";
import { streamFor, unitFor } from "../dice.js";
import { ecologyOf, newDeposit, peekEcology } from "../ecology/model.js";
import { departHouseholds } from "../people/migration.js";
import { residents } from "../realm/figures.js";
import { sink, transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { placeName } from "../realm/names.js";
import type { Realm, Settlement } from "../realm/types.js";
import { roadDataOf } from "../road/generateRoads.js";
import { dailyChance, perDay } from "../weather.js";
import { tileOf, TILES_PER_UNIT, landOfKind } from "@garden-of-eden/shared";
import { breakAway } from "../realm/politics.js";
import { noteBirth } from "../kingdoms/model.js";
import { peekDisasters } from "../disaster/model.js";
import { dungeonName } from "../realm/names.js";
import { exploreOf, FIND_TERRAIN, FIND_WORDS, type Expedition, type ExploreState, type Find, type FindKind } from "./model.js";
import { revealDeposit } from "../wild/deposits.js";

/**
 * Exploration, roads and new settlements (N63), the realm's day, run by society/day.ts:
 *
 * 1. **Trips:** a place whose mine runs low sends its prospectors out (N60's `prospects`); now and then a place's hunters look round the
 *    country within a day's walk. A trip takes a few days.
 * 2. **Finds,** weighted by the land: ore in the hills, timber in the forest, peat in the marsh, salt on the coast, a ruin anywhere. A find
 *    is a spot on the realm map clear of every place and road, and news.
 * 3. **Claims:** the place that found ore claims it when its own mine is low (its surface ore carried out by hand at once), timber when its
 *    woods are cut (N60).
 * 4. **Roads:** a claimed find gets a road from the claiming place, paid from its coffers and built over days by its length.
 * 5. **New settlements:** when the road is done and the place has settlers to spare (people and food), a hamlet is founded at the find:
 *    its people are households who walk there from the parent (rows, where the people are rows; a number otherwise), the parent is its
 *    liege, and a road joins them. The rest of the map is not moved: places founded in play are laid out after the first ones (road data).
 */

/**
 * A place's yearly chance of its hunters looking round the country (2026-12-10: was 0.25, and towns and cities sent none, so a realm of a
 * hundred places saw some ten trips a year; the user found too few explorers going out).
 */
export const HUNTERS_YEARLY = knob("explore.hunters_yearly", 0.5, [0, 10], "A place's yearly chance of its hunters looking round the country.");
/** The fewest people a place without a named hunter has before its hunters go looking round (2026-12-10: was 80, leaving out most hamlets). */
export const HUNTERS_FROM = knob("explore.hunters_from", 40, [0, 160], "The fewest people a place without a named hunter has before its hunters go looking round (2026-12-10: was 80, leaving out most hamlets).", { int: true });
/** Chance a trip finds something, by who went. */
export const FIND_CHANCE = { prospectors: 0.75, hunters: 0.35, adventurers: 0.5, venturers: 0.45 } as const;
/**
 * Parties a guild hall sends out a year to look for what the country holds (2026-12-10: was a yearly chance of 0.5, and the seat was
 * weighed twice). A rate, not a chance (`perDay`): `dailyChance` of 1 or more is every day.
 */
export const ADVENTURERS_YEARLY = knob("explore.adventurers_yearly", 1.5, [0, 10], "Parties a guild hall sends out a year to look for what the country holds.");
/** Parties of venturers a merchants' hall sends out a year for new goods to trade: salt, timber, ore, fishing water (2026-12-10). */
export const VENTURERS_YEARLY = knob("explore.venturers_yearly", 1, [0, 10], "Parties of venturers a merchants' hall sends out a year for new goods to trade.");
/** Most dungeon mouths found in play (the realm starts with about nine). */
export const FOUND_DUNGEONS_MAX = knob("explore.found_dungeons_max", 6, [0, 24], "Most dungeon mouths found in play (the realm starts with about nine).", { int: true });
/** What a worked patch of herbs or good fishing water gives its place each week, and the most it lifts the place to. */
export const WORKED_WEEKLY = { fish: { food: 0.8, to: 80 }, herb: { prosperity: 0.25, to: 70 } } as const;
/** Copper a road costs per unit of the realm map, and the days of work per unit. */
export const ROAD_COST_PER_UNIT = knob("explore.road_cost_per_unit", 25, [0, 100], "Copper a road costs per unit of the realm map, and the days of work per unit.", { int: true });
export const ROAD_DAYS_PER_UNIT = 0.3;
/** A place must have this many people, and food, to send settlers. */
export const SETTLERS_FROM = { population: 60, food: 35 };
/** People who go to found a hamlet (whole households, where the people are rows). */
export const SETTLER_PEOPLE = knob("explore.settler_people", 15, [0, 60], "People who go to found a hamlet (whole households, where the people are rows).", { int: true });

export interface ExploreDayOptions {
  store?: WorldStore;
  live?: ReadonlySet<string>;
}

export function exploreDay(realm: Realm, day: number, opts: ExploreDayOptions = {}): void {
  const st = exploreOf(realm);
  setOut(realm, st, day);
  for (const e of st.expeditions.filter((x) => !x.done && x.back <= day)) comeBack(realm, st, e.id, day);
  for (const f of Object.values(st.finds).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (f.claimedBy && !f.road) startRoad(realm, f, day);
    if (f.road && f.road.done === undefined && day >= f.road.start + f.road.days) f.road.done = day;
    if (f.road?.done !== undefined && !f.hamlet) found(realm, f, day, opts);
  }
  if (day % 7 === 0) workedWeek(realm, st);
  breakawaysDay(realm, day);
  if (st.expeditions.length > 200) st.expeditions = st.expeditions.filter((e) => !e.done || day - e.back < 96);
}

/** A trip sets out: on the list, and counted (the list is pruned; the tallies are what a year's trips are measured by). */
function setOff(realm: Realm, st: ExploreState, e: Expedition): void {
  st.expeditions.push(e);
  tally(realm, "expeditions");
  tally(realm, `expeditions_${e.why}`);
}

function setOut(realm: Realm, st: ExploreState, day: number): void {
  const eco = peekEcology(realm);
  for (const p of eco?.prospects ?? []) {
    if (p.taken !== undefined || !realm.settlements[p.site] || realm.settlements[p.site]!.abandoned) continue;
    p.taken = day;
    setOff(realm, st, { id: `ex${st.next++}`, site: p.site, why: "prospectors", set: day, back: day + 3 + Math.floor(unitFor(realm.seed, "ex-days", p.site, day) * 3) });
  }
  adventurersSetOut(realm, st, day);
  venturersSetOut(realm, st, day);
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (s.abandoned || s.way || s.fallen || s.nomadic || s.species) continue;
    if (st.expeditions.some((e) => e.site === s.id && !e.done)) continue;
    if (unitFor(realm.seed, "ex-hunters", s.id, day) >= dailyChance(HUNTERS_YEARLY())) continue;
    // The place's named hunters lead it, where it has any (every NPC tracked: the trip names who went).
    const party = residents(realm, s.id)
      .filter((f) => (f.role === "hunter" || f.role === "adventurer") && !f.away && !f.talks)
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .slice(0, 3);
    if (party.length === 0 && s.population < HUNTERS_FROM()) continue;
    setOff(realm, st, { id: `ex${st.next++}`, site: s.id, why: "hunters", set: day, back: day + 2 + Math.floor(unitFor(realm.seed, "ex-days", s.id, day) * 3), ...(party.length > 0 ? { by: party.map((f) => f.id) } : {}) });
  }
}

/**
 * Venturers (2026-12-10): a merchants' hall in a town or bigger now and then sends a party out to look for new goods to trade, led by its
 * named merchants where it has any. They come on salt, timber, ore and fishing water, a ruin now and then, never a dungeon mouth.
 */
function venturersSetOut(realm: Realm, st: ExploreState, day: number): void {
  for (const g of Object.values(realm.factions).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (g.kind !== "guild" || g.trade !== "merchants" || g.dissolved !== undefined || g.charter) continue;
    for (const site of [...new Set([g.seat, ...g.branches])]) {
      const s = site ? realm.settlements[site] : undefined;
      if (!s || s.abandoned || s.way || s.fallen || s.kind === "hamlet" || s.kind === "village" || st.expeditions.some((e) => e.site === s.id && !e.done)) continue;
      if (unitFor(realm.seed, "ex-venture", s.id, g.id, day) >= perDay(VENTURERS_YEARLY())) continue;
      const party = residents(realm, s.id)
        .filter((f) => f.role === "merchant" && f.faction === g.id && !f.away && !f.talks)
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .slice(0, 2);
      setOff(realm, st, { id: `ex${st.next++}`, site: s.id, why: "venturers", set: day, back: day + 3 + Math.floor(unitFor(realm.seed, "ex-days", s.id, day) * 4), guild: g.id, ...(party.length > 0 ? { by: party.map((f) => f.id) } : {}) });
    }
  }
}

/** Guild adventurers (N63 step 3): a hall of the adventurers' guild with members at home now and then sends a party out to look round. */
function adventurersSetOut(realm: Realm, st: ExploreState, day: number): void {
  for (const g of Object.values(realm.factions).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (g.kind !== "guild" || g.trade !== "adventurers" || g.dissolved !== undefined) continue;
    for (const site of [...new Set([g.seat, ...g.branches])]) {
      const s = site ? realm.settlements[site] : undefined;
      if (!s || s.abandoned || s.way || s.fallen || st.expeditions.some((e) => e.site === s.id && !e.done)) continue;
      if (unitFor(realm.seed, "ex-adv", s.id, day) >= perDay(ADVENTURERS_YEARLY())) continue;
      const party = residents(realm, s.id)
        .filter((f) => f.role === "adventurer" && f.faction === g.id && !f.away)
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .slice(0, 3);
      if (party.length === 0) continue;
      setOff(realm, st, { id: `ex${st.next++}`, site: s.id, why: "adventurers", set: day, back: day + 3 + Math.floor(unitFor(realm.seed, "ex-days", s.id, day) * 4), guild: g.id, by: party.map((f) => f.id) });
    }
  }
}

const WEIGHTS: Record<string, Partial<Record<FindKind, number>>> = {
  hills: { ore: 3, timber: 1, ruin: 1, herb: 1, dungeon: 1 },
  forest: { timber: 3, ore: 1, ruin: 1, herb: 2, dungeon: 1 },
  marsh: { peat: 3, ruin: 1, herb: 3, dungeon: 1 },
  coast: { salt: 3, ruin: 1, fish: 3, dungeon: 1 },
  valley: { timber: 1, ore: 1, ruin: 1, herb: 2, fish: 1, dungeon: 1 },
  plains: { ruin: 1, timber: 1, herb: 1, fish: 1, dungeon: 1 },
  desert: { ruin: 3, salt: 3, ore: 1, dungeon: 2 },
  snow: { timber: 2, ore: 1, ruin: 1, fish: 1, dungeon: 1 },
  mountain: { ore: 4, herb: 1, ruin: 1, dungeon: 2 },
  steppe: { ruin: 2, salt: 1, herb: 1, dungeon: 1 },
  moor: { peat: 3, ore: 1, ruin: 2, herb: 1, dungeon: 1 },
  jungle: { timber: 2, herb: 4, ruin: 3, dungeon: 1 },
  volcanic: { ore: 4, herb: 1, ruin: 1, dungeon: 2 },
  badlands: { ore: 3, ruin: 2, salt: 1, dungeon: 2 },
  lakeland: { fish: 4, herb: 2, peat: 1, timber: 1, ruin: 1, dungeon: 1 },
};

/** A trip comes home: perhaps with a find. Exported for tests (a trip forced home today). */
export function comeBack(realm: Realm, st: ExploreState, id: string, day: number): Find | null {
  const e = st.expeditions.find((x) => x.id === id)!;
  e.done = true;
  const s = realm.settlements[e.site];
  if (!s || s.abandoned) return null;
  const u = (k: string) => unitFor(realm.seed, "ex", e.id, k);
  if (u("found") >= FIND_CHANCE[e.why]) return null;
  const base = WEIGHTS[s.terrain] ?? WEIGHTS.plains!;
  // Prospectors look for ore, and come on no dungeon or herbs; only adventurers come on dungeon mouths.
  const w: Partial<Record<FindKind, number>> =
    e.why === "prospectors"
      ? { ...(landOfKind(s.terrain).watery ? {} : { ore: 4 }), ...base, herb: 0, fish: 0, dungeon: 0 }
      : e.why === "adventurers"
        ? { ...base, dungeon: (base.dungeon ?? 1) * 2 }
        : e.why === "venturers"
          ? { ...base, salt: (base.salt ?? 0) * 2, timber: (base.timber ?? 0) + 1, ore: (base.ore ?? 0) + 1, herb: 0, dungeon: 0 }
          : { ...base, dungeon: 0 };
  if (Object.values(realm.dungeons).filter((d) => d.found !== undefined).length >= FOUND_DUNGEONS_MAX()) w.dungeon = 0;
  const total = Object.values(w).reduce((a, x) => a + (x ?? 0), 0);
  let pick = u("kind") * total;
  let kind: FindKind = "ruin";
  for (const [k, v] of Object.entries(w).sort()) {
    pick -= v ?? 0;
    if (pick <= 0) {
      kind = k as FindKind;
      break;
    }
  }
  const pos = spotNear(realm, st, s, e.id);
  if (!pos) return null;
  const lead = e.by?.[0] ? realm.figures[e.by[0]] : undefined;
  const guild = e.guild ? realm.factions[e.guild] : undefined;
  const led = lead ? `, led by ${lead.name}` : "";
  const foundBy = e.why === "adventurers" || e.why === "venturers" ? `${e.why} of ${guild?.name ?? "the guild"}${led}` : `${e.why} from ${s.name}${led}`;
  const f: Find = { id: `fd${st.next++}`, kind, pos, near: s.id, size: kind === "ore" ? newDeposit(realm, s).start : Math.round(200 + 400 * u("size")), foundBy, day };
  // A find of ore, peat or salt is a real deposit in a real cell, with its finder (N79).
  const dp = revealDeposit(realm, f, lead?.id, day);
  if (dp) {
    f.deposit = dp.id;
    if (kind === "ore") f.size = dp.left;
  }
  st.finds[f.id] = f;
  e.found = f.id;
  tally(realm, "finds");
  const dir = compass(pos.x - s.pos.x, pos.y - s.pos.y);
  if (kind === "dungeon") openMouth(realm, f, day);
  const nid = realmNews(realm, day, s.id, "discovery", `${cap(f.foundBy)} found ${FIND_WORDS[kind]} in the ${kind === "ore" ? "hills" : "country"} ${dir} of ${s.name}.`, kind === "ore" || kind === "ruin" || kind === "dungeon" ? 5 : 4, [s.name]);
  told(realm, st, nid, kind === "dungeon" ? { kind: "dungeon", id: f.dungeon! } : { kind: "find", id: f.id });
  claim(realm, f, day);
  return f;
}

/** What a piece of news tells of a new place or find, so the player's map learns of it only by hearing the news (game/known/day.ts). */
function told(realm: Realm, st: ExploreState, newsId: string, what: { kind: "hamlet" | "dungeon" | "find"; id: string }): void {
  const t = (st.told ??= {});
  t[newsId] = what;
  const live = new Set(realm.news.map((n) => n.id));
  for (const k of Object.keys(t)) if (!live.has(k)) delete t[k];
}

/** Adventurers come on a dungeon mouth: it goes on the realm's list, to be delved like any other (the guild's N13.6 rules). */
function openMouth(realm: Realm, f: Find, day: number): void {
  const rng = streamFor(realm.seed, "mouth", f.id);
  const taken = new Set(Object.values(realm.dungeons).map((d) => d.name));
  const name = dungeonName(rng, taken);
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `mouth_${f.id}`;
  while (realm.dungeons[id]) id = `${id}_${f.id}`;
  const tiers = ["F", "E", "D", "C"] as const;
  const tier = tiers[Math.floor(rng() * tiers.length)]!;
  const depth = 1 + Math.floor(rng() * 3);
  realm.dungeons[id] = { id, name, near: f.near, pos: { ...f.pos }, tier, depth, danger: Math.round(30 + rng() * 25), treasure: Math.round(300 * depth * (1 + ["G", "F", "E", "D", "C", "B", "A"].indexOf(tier))), bounty: 0, delves: 0, found: day };
  f.dungeon = id;
  tally(realm, "mouths_found");
}

/** A spot within a day's walk, clear of every place (a hamlet's room) and every road. */
function spotNear(realm: Realm, st: ExploreState, s: Settlement, salt: string): { x: number; y: number } | null {
  const roads = roadDataOf(realm).roads;
  for (let k = 0; k < 12; k++) {
    const a = unitFor(realm.seed, "ex-spot", salt, k, "a") * Math.PI * 2;
    const r = 12 + 16 * unitFor(realm.seed, "ex-spot", salt, k, "r");
    const p = { x: Math.round(s.pos.x + Math.cos(a) * r), y: Math.round(s.pos.y + Math.sin(a) * r) };
    if (p.x < 5 || p.y < 5 || p.x > 995 || p.y > 995) continue;
    if (Object.values(realm.settlements).some((o) => Math.hypot(o.pos.x - p.x, o.pos.y - p.y) < 10)) continue;
    if (Object.values(st.finds).some((o) => Math.hypot(o.pos.x - p.x, o.pos.y - p.y) < 8)) continue;
    const t = { x: tileOf(p.x), y: tileOf(p.y) };
    if (roads.some((rd) => rd.pts.some((q) => Math.abs(q.x - t.x) < 500 && Math.abs(q.y - t.y) < 500))) continue;
    return p;
  }
  return null;
}

/** The finder's place claims what it needs: ore when its own mine is low, timber when its woods are cut. */
export function claim(realm: Realm, f: Find, day: number): boolean {
  const s = realm.settlements[f.near];
  if (!s || f.claimedBy) return false;
  const eco = peekEcology(realm);
  const dep = eco?.deposits[s.id];
  const wants =
    f.kind === "fish" ? s.terrain === "coast" || s.terrain === "valley" || s.terrain === "lakeland" : f.kind === "herb" ? s.population >= 20 : f.kind === "dungeon" ? false : f.kind === "ore" ? !dep || dep.prospecting !== undefined || dep.ore < dep.start * 0.3 : f.kind === "timber" ? (eco?.regions[s.id] ? eco.regions[s.id]!.stock.timber < eco.regions[s.id]!.cap.timber * 0.5 : false) : false;
  if (!wants) return false;
  f.claimedBy = s.id;
  f.claimed = day;
  if (f.kind === "fish" || f.kind === "herb") f.worked = day;
  if (f.kind === "ore") {
    // The surface ore is carried out by hand at once: the old mine works again a while, at the find's cost.
    const d = (ecologyOf(realm).deposits[s.id] ??= newDeposit(realm, s));
    const surface = Math.round(f.size * 0.3);
    d.ore += surface;
    d.start = Math.max(d.start, d.ore);
    delete d.prospecting;
    delete d.closed;
    f.size -= surface;
    f.worked = day;
    if ((s.buildings.mine ?? 0) === 0) s.buildings.mine = 1;
  }
  tally(realm, "claims");
  realmNews(realm, day, s.id, "discovery", `${s.name} has claimed the ${FIND_WORDS[f.kind]} its ${f.foundBy.split(" ")[0]} found${f.kind === "ore" ? ", and its miners are carrying ore out of it by hand" : ""}.`, 4, [s.name]);
  return true;
}

/** Fishing water and herb patches that are claimed give their place a little each week. */
function workedWeek(realm: Realm, st: ExploreState): void {
  for (const f of Object.values(st.finds)) {
    if ((f.kind !== "fish" && f.kind !== "herb") || f.worked === undefined || !f.claimedBy) continue;
    const s = realm.settlements[f.claimedBy];
    if (!s || s.abandoned) continue;
    if (f.kind === "fish") s.food = Math.min(Math.max(s.food, WORKED_WEEKLY.fish.to), s.food + WORKED_WEEKLY.fish.food);
    else s.prosperity = Math.min(Math.max(s.prosperity, WORKED_WEEKLY.herb.to), s.prosperity + WORKED_WEEKLY.herb.prosperity);
  }
}

function startRoad(realm: Realm, f: Find, day: number): void {
  if (f.kind === "fish" || f.kind === "herb" || f.kind === "dungeon") return;
  const s = realm.settlements[f.claimedBy!];
  if (!s || s.abandoned) return;
  const units = Math.hypot(f.pos.x - s.pos.x, f.pos.y - s.pos.y);
  const cost = Math.round(units * ROAD_COST_PER_UNIT());
  if (s.treasury < cost * 1.2) return;
  sink(realm, `s:${s.id}`, cost, `the road to the ${FIND_WORDS[f.kind]}`, undefined, day);
  f.road = { from: s.id, start: day, days: Math.max(4, Math.ceil(units * ROAD_DAYS_PER_UNIT)), cost };
  tally(realm, "roads_begun");
  realmNews(realm, day, s.id, "building", `${s.name} has begun a road out to the ${FIND_WORDS[f.kind]}.`, 3, [s.name]);
}

/** Settlers go out along the finished road and found a hamlet at the find. Returns its id, or null while there are none to spare. */
export function found(realm: Realm, f: Find, day: number, opts: ExploreDayOptions = {}): string | null {
  const parent = realm.settlements[f.road?.from ?? f.claimedBy ?? f.near];
  if (!parent || parent.abandoned || parent.population < SETTLERS_FROM.population || parent.food < SETTLERS_FROM.food) return null;
  const rng = streamFor(realm.seed, "found", f.id);
  const taken = new Set([...Object.values(realm.settlements).map((x) => x.name), ...Object.values(realm.kingdoms).map((k) => k.name)]);
  const name = placeName(rng, taken);
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `hamlet_${f.id}`;
  while (realm.settlements[id]) id = `${id}_${f.id}`;
  const h: Settlement = {
    id,
    name,
    kind: "hamlet",
    kingdom: parent.kingdom,
    liege: parent.id,
    leader: null,
    pos: { ...f.pos },
    terrain: FIND_TERRAIN[f.kind],
    population: 0,
    prosperity: 40,
    food: 50,
    treasury: 0,
    buildings: { farms: 1, ...(f.kind === "ore" ? { mine: 1 } : {}) },
    project: null,
    taxRate: 0.1,
    arrears: 0,
    roads: [parent.id],
    founded: { day, from: parent.id, how: `by the ${FIND_WORDS[f.kind]} ${parent.name}'s ${f.foundBy.split(" ")[0]} found` },
  };
  realm.settlements[id] = h;
  parent.roads = [...parent.roads, id];
  f.hamlet = id;
  if (f.kind === "ore") ecologyOf(realm).deposits[id] = { site: id, start: f.size, ore: f.size };
  // The settlers: households who walk out along the new road (rows), or a number taken from the parent's.
  const rows = opts.store && opts.store.people.count(parent.id) > 0;
  if (rows) {
    const went = departHouseholds({ realm, store: opts.store! }, parent, h, SETTLER_PEOPLE(), rng, day);
    tally(realm, "settlers", went);
  } else {
    // Enough to hold the place: under eight it is given up as soon as its first season is out (economy's growOrEmpty).
    const n = Math.min(SETTLER_PEOPLE(), Math.max(10, Math.round(parent.population * 0.08)));
    parent.population -= n;
    h.population = n;
    tally(realm, "settlers", n);
  }
  transfer(realm, `s:${parent.id}`, `s:${id}`, Math.min(80, Math.floor(parent.treasury * 0.05)), `the founding of ${name}`, undefined, day);
  tally(realm, "founded");
  const nid = realmNews(realm, day, parent.id, "growth", `Settlers from ${parent.name} have founded ${name} by the ${FIND_WORDS[f.kind]}, and a new road joins the two.`, 6, [parent.name, name]);
  told(realm, exploreOf(realm), nid, { kind: "hamlet", id });
  return id;
}

function compass(dx: number, dy: number): string {
  const a = (Math.atan2(dy, dx) * 180) / Math.PI;
  const dirs = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
  return dirs[(Math.round(a / 45) + 8) % 8]!;
}
const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

// ---------- The player's own finds (N63 step 6) ----------

/** What a find on the player's map becomes when reported (N27's kinds that N63 works). */
export const PLAYER_FIND_KINDS: Readonly<Record<string, FindKind>> = { ore: "ore", ruin: "ruin", herbs: "herb" };

/**
 * A find the player saw with their own eyes and reported to the head of a place (road/wildPlaces.ts `reportFind`): it goes into the realm's
 * finds like any expedition's, at the spot it lies (tiles → realm units), with the player named as its finder, and the place may claim
 * it at once, as it would its own prospectors' find. Returns the find, or null for a kind N63 doesn't work.
 */
export function playerFind(realm: Realm, o: { poi: string; kind: string; x: number; y: number; site: string; by: string }, day: number): Find | null {
  const kind = PLAYER_FIND_KINDS[o.kind];
  const s = realm.settlements[o.site];
  if (!kind || !s) return null;
  const st = exploreOf(realm);
  if (Object.values(st.finds).some((f) => f.player?.poi === o.poi)) return null;
  const pos = { x: Math.round(o.x / TILES_PER_UNIT), y: Math.round(o.y / TILES_PER_UNIT) };
  const f: Find = { id: `fd${st.next++}`, kind, pos, near: s.id, size: kind === "ore" ? newDeposit(realm, s).start : 300, foundBy: `${o.by}, who reported it`, day, player: { poi: o.poi, reportedTo: s.id } };
  st.finds[f.id] = f;
  tally(realm, "finds");
  tally(realm, "player_finds");
  claim(realm, f, day);
  return f;
}

// ---------- Hamlets breaking away (N63 decision 6 → N64) ----------

/** How often a hamlet founded in play weighs its liege, and how old it must be first. */
export const BREAK_EVERY = knob("explore.break_every", 12, [0, 48], "---------- Hamlets breaking away (N63 decision 6 → N64) ---------- How often a hamlet founded in play weighs its liege, and how old it must be first.", { int: true });
export const BREAK_AFTER = knob("explore.break_after", 48, [0, 192], "BREAK_AFTER in game/explore/day.ts", { int: true });
/** Its chance at a weighing, before what pushes it. */
export const BREAK_BASE = knob("explore.break_base", 0.04, [0, 1], "Its chance at a weighing, before what pushes it.");

/**
 * A hamlet founded in play (it has `founded`) may break away from the place that founded it, once it is a year old and has a head of its
 * own: more likely when its head is ambitious and not loyal, when its parent sent no help after a disaster there, when it pays heavy
 * taxes, and when it has grown past the parent's reach. The same `breakAway` as any place's (N13): its head founds rebels, its crown
 * may come for it, and it is free: if it holds out, N64 may make it a kingdom (`noteBirth`: "settlers").
 */
export function breakawaysDay(realm: Realm, day: number): void {
  if (day % BREAK_EVERY() !== 0) return;
  const st = exploreOf(realm);
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const why = breakawayPush(realm, s, day);
    if (!why) continue;
    if (unitFor(realm.seed, "hamlet-break", s.id, day) >= Math.min(0.6, BREAK_BASE() * why.weight)) continue;
    const head = realm.figures[s.leader!]!;
    const from = s.liege!;
    breakAway(realm, s, day, streamFor(realm.seed, "hamlet-break", s.id, day));
    noteBirth(realm, s.id, "settlers");
    (st.breakaways ??= []).push({ site: s.id, from, day, why: why.words.join(", "), head: head.id });
    tally(realm, "hamlets_broke_away");
  }
}

/** Why a hamlet founded in play would break away now (and how strongly), or null when it won't. Exported for the admin and tests. */
export function breakawayPush(realm: Realm, s: Settlement, day: number): { weight: number; words: string[] } | null {
  if (!s.founded || s.abandoned || s.way || s.liege === null || s.liege !== s.founded.from || s.freeSince !== undefined) return null;
  if (day - s.founded.day < BREAK_AFTER()) return null;
  const head = s.leader ? realm.figures[s.leader] : undefined;
  if (!head?.alive) return null;
  const parent = realm.settlements[s.liege];
  if (!parent) return null;
  const words: string[] = [];
  let weight = 1;
  if (head.ambition > 0.6) {
    weight += 1.5 * (head.ambition - 0.6) * 5;
    words.push(`${head.name} is ambitious`);
  }
  if (head.loyalty < 0.4) {
    weight += 2;
    words.push(`${head.name} owes ${parent.name} little loyalty`);
  }
  const neglected = (peekDisasters(realm)?.list ?? []).some((d) => d.site === s.id && d.relief && "none" in d.relief && day - d.day < 2 * 48);
  if (neglected) {
    weight += 3;
    words.push(`no help came from ${parent.name} after the ${"disaster"}`);
  }
  if (s.taxRate >= 0.2) {
    weight += 1.5;
    words.push("its taxes are heavy");
  }
  if (s.population >= parent.population * 0.6) {
    weight += 2;
    words.push(`it has grown nearly as big as ${parent.name}`);
  }
  if (words.length === 0) return null;
  return { weight, words };
}

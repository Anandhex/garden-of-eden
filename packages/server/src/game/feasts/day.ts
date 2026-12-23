import { seasonDay } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { addGrievance } from "../chatter/grievance.js";
import { temperOf } from "../chatter/person.js";
import { adjustRel } from "../chatter/rel.js";
import type { WorldStore } from "../db.js";
import type { Rng } from "../dice.js";
import { beliefOf, faithFactions } from "../faith/model.js";
import { learn } from "../gossip/knowledge.js";
import { eventRef } from "../gossip/refs.js";
import { recordLifeEvent } from "../people/events.js";
import { traitsOfRow } from "../people/traits.js";
import { atWar } from "../realm/economy.js";
import { sink } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { seasonDays, seasonOf, yearNo, type Season } from "../weather.js";
import { ageOf, capList, diceFor, grown, homeRows, livedIn, peekPart, societyPart } from "../liveness/common.js";
import { inPanic } from "../reports/model.js";

/**
 * Feasts, fairs and pilgrimages (N87). The year has days that bring people together:
 *
 * - **Feasts of the year:** every place keeps Midsummer (the middle of summer), Harvest Home (two days before autumn ends) and Midwinter
 *   (the middle of winter). A feast costs the coffers and the stores by the place's size; a place in famine, at war or in a panic (N84)
 *   keeps a poor one or none. At a feast: a game is played (the winner and the runner-up are a `contest`, so N90's rivalries read it); people
 *   from the places a road joins come in and swap news (each visitor's freshest things told to a host, N33); a few young unmarried people
 *   from here and there meet and take to each other (feelings only: **meetings, not weddings**, so marriage stays slow); and now and then
 *   drink starts a quarrel. Everyone there remembers it (`feast`, a good memory).
 * - **Pilgrimages:** in the middle of spring the devout of each faith with a seat (N50) walk to it, a few from each place, and are on the
 *   road for a week; a few are robbed on the way; they come home with news of the seat. Kept for the admin and the map.
 */
export const FEASTS = {
  /** Copper a head of the place's people a feast costs (at most a share of the coffers), and food. */
  coinPerHead: 0.15,
  coinShare: 0.06,
  foodPerHead: 0.02,
  famine: 25,
  /** Entrants in the feast's game, visitors who swap news, matches made at most. */
  entrants: 6,
  visitors: 4,
  meetings: 2,
  quarrel: 0.2,
  /** Pilgrims from one place at most, places per faith at most, days on the road, and the chance of being robbed. */
  pilgrimsPer: 3,
  placesPer: 12,
  roadDays: 7,
  robbed: 0.08,
  kept: 40,
} as const;

export type FeastKind = "midsummer" | "harvest" | "midwinter";
export const FEAST_NAMES: Record<FeastKind, string> = { midsummer: "Midsummer", harvest: "Harvest Home", midwinter: "Midwinter" };

export interface FeastRecord {
  day: number;
  site: string;
  kind: FeastKind;
  /** full, poor, or none (and why). */
  how: "full" | "poor" | "none";
  why?: string;
  came: number;
  champion?: { id: string; name: string; game: string };
  met: number;
  quarrels: number;
  cost: number;
}

export interface Pilgrimage {
  id: string;
  faith: string;
  faithName: string;
  to: string;
  from: string;
  who: string[];
  names: string[];
  set: number;
  back: number;
  robbed: string[];
}

export interface FeastsState {
  last: FeastRecord[];
  pilgrims: Pilgrimage[];
  next: number;
  /** What the places have laid in for the feast that is coming (N122): on how many days, and what it cost. */
  laid?: { for: number; at: Record<string, { days: number; cost: number }> };
}

export const feastsOf = (realm: Realm): FeastsState => societyPart(realm, "feasts", () => ({ last: [], pilgrims: [], next: 0 }));
export const peekFeasts = (realm: Realm): FeastsState | undefined => peekPart<FeastsState>(realm, "feasts");

/** The feast held on a day of the year, if any. */
export function feastOn(day: number): FeastKind | null {
  const season = seasonOf(day);
  const sd = seasonDay(day, config.daysPerYear);
  const len = seasonDays();
  if (season === "summer" && sd === Math.ceil(len / 2)) return "midsummer";
  if (season === "autumn" && sd === Math.max(1, len - 2)) return "harvest";
  if (season === "winter" && sd === Math.ceil(len / 2)) return "midwinter";
  return null;
}

/** The next feast day after a day (for the view's calendar). */
export function nextFeast(day: number): { day: number; kind: FeastKind } | null {
  for (let d = day + 1; d <= day + config.daysPerYear; d++) {
    const k = feastOn(d);
    if (k) return { day: d, kind: k };
  }
  return null;
}

const GAMES = ["wrestling", "the footrace", "the archery butts", "the tug of war", "the greasy pole"] as const;

/** The realm's day: feasts on their days, pilgrims setting out in mid-spring and coming home. */
export function feastsDay(realm: Realm, store: WorldStore | undefined, day: number): void {
  const st = feastsOf(realm);
  const kind = feastOn(day);
  // The last feast day's record for every place that kept it (one feast at a time, so the list is one per place).
  if (kind) {
    st.last = [];
    for (const s of livedIn(realm)) if (s.population >= 20) feast(realm, store, st, s, kind, day);
  }
  if (st.laid && st.laid.for <= day) delete st.laid;
  for (const d of [1, 2]) {
    const soon = feastOn(day + d);
    if (soon) layInFor(realm, st, soon, day + d, day);
  }
  if (seasonOf(day) === "spring" && seasonDay(day, config.daysPerYear) === Math.ceil(seasonDays() / 2)) pilgrimsSetOut(realm, store, st, day);
  for (const p of st.pilgrims) if (p.back === day) pilgrimsHome(realm, store, p, day);
  st.pilgrims = st.pilgrims.filter((p) => day - p.back < 30);
}

/** The feast a place would keep as things stand: a full one, a poor one, or none, and why. */
export function feastWill(realm: Realm, s: Settlement, day: number): Pick<FeastRecord, "how" | "why"> {
  if (s.food < FEASTS.famine) return { how: "none", why: "hunger" };
  if (inPanic(realm, s.id, day)) return { how: "none", why: "fear of what is out in the country" };
  if (atWar(realm, s)) return { how: "poor", why: "the war" };
  return { how: "full" };
}

/** What a day of it costs a place: a third is laid in on each of the two days before, the last third on the day. */
function layIn(realm: Realm, s: Settlement, kind: FeastKind, day: number, share: number, part: number): number {
  s.food = Math.max(0, s.food - s.population * FEASTS.foodPerHead * share * part);
  return sink(realm, `s:${s.id}`, Math.min(s.treasury * FEASTS.coinShare, s.population * FEASTS.coinPerHead) * share * part, `${FEAST_NAMES[kind]} at ${s.name}`, undefined, day);
}

/** The days before a feast (N122): wood, flour and ale are laid in. A place in trouble then lays nothing in, and has less to show on the day. */
function layInFor(realm: Realm, st: FeastsState, kind: FeastKind, on: number, day: number): void {
  if (!st.laid || st.laid.for !== on) st.laid = { for: on, at: {} };
  for (const s of livedIn(realm)) {
    if (s.population < 20) continue;
    const had = (st.laid.at[s.id] ??= { days: 0, cost: 0 });
    const { how } = feastWill(realm, s, day);
    if (how === "none") continue;
    had.cost += layIn(realm, s, kind, day, how === "poor" ? 0.4 : 1, 1 / 3);
    had.days++;
  }
}

function feast(realm: Realm, store: WorldStore | undefined, st: FeastsState, s: Settlement, kind: FeastKind, day: number): void {
  const rec: FeastRecord = { day, site: s.id, kind, how: "full", came: 0, met: 0, quarrels: 0, cost: 0 };
  Object.assign(rec, feastWill(realm, s, day));
  const laid = st.laid?.for === day ? st.laid.at[s.id] : undefined;
  if (laid && laid.days === 0 && rec.how === "full") Object.assign(rec, { how: "poor", why: "there was no time to get ready" });
  if (rec.how !== "none") {
    const share = rec.how === "poor" ? 0.4 : 1;
    rec.cost = (laid?.cost ?? 0) + layIn(realm, s, kind, day, share, laid ? 1 / 3 : 1);
    rec.came = s.roads.map((r) => realm.settlements[r]).filter((x): x is Settlement => !!x && !x.abandoned && !x.way).reduce((a, x) => a + Math.round(x.population * 0.05 * share), 0);
    if (store) withPeople(realm, store, s, kind, rec, day);
  }
  else if (laid) rec.cost = laid.cost;
  st.last.push(rec);
  tally(realm, `feasts_${rec.how}`);
  if (rec.how === "full" && (s.kind === "city" || s.kind === "capital")) realmNews(realm, day, s.id, "festival", `${s.name} kept ${FEAST_NAMES[kind]}${rec.came ? `, and ${rec.came} came in from round about` : ""}${rec.champion ? `; ${rec.champion.name} won ${rec.champion.game}` : ""}.`, 2, [s.name]);
}

/** A feast's people: the game, the visitors' news, the young who meet, a quarrel. */
function withPeople(realm: Realm, store: WorldStore, s: Settlement, kind: FeastKind, rec: FeastRecord, day: number): void {
  const rows = homeRows(realm, store, s.id, day);
  if (rows.length < 6) return;
  const rng = diceFor(realm, "feast", s.id, day);
  const adults = rows.filter((r) => grown(r, day));
  const ctx = { realm, store };
  // The game: the boldest and strongest put their names in.
  const entrants = pickSome(adults.filter((r) => ageOf(r, day) <= 50), FEASTS.entrants, rng);
  const game = GAMES[Math.floor(rng() * GAMES.length)]!;
  const scored = entrants.map((r) => ({ r, score: traitsOfRow(r).bravery * 2 + (r.skill ?? 1) * 0.3 + 3 * rng() })).sort((a, b) => b.score - a.score || (a.r.id < b.r.id ? -1 : 1));
  const witnesses = pickSome(adults, 8, rng).map((r) => r.id);
  const e = recordLifeEvent(realm, store, { kind: "feast", actor: s.id, site: s.id, day, key: `feast:${s.id}:${day}`, details: `${s.name} kept ${FEAST_NAMES[kind]}`, importance: 2, witnesses });
  if (scored.length >= 2) {
    const [w, ru] = [scored[0]!.r, scored[1]!.r];
    rec.champion = { id: w.id, name: w.name, game };
    recordLifeEvent(realm, store, { kind: "contest", actor: w.id, target: ru.id, site: s.id, day, key: `feast-game:${s.id}:${day}`, details: `${w.name} won ${game} at ${FEAST_NAMES[kind]}, beating ${ru.name}`, importance: 2, witnesses: entrants.map((x) => x.id).slice(0, 6), causedBy: [e.id] });
  }
  // Visitors from the places a road joins: each tells a host the freshest things they know.
  const near = s.roads.map((r) => realm.settlements[r]).filter((x): x is Settlement => !!x && !x.abandoned && !x.way).sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, 2);
  const visitors = near.flatMap((x) => pickSome(homeRows(realm, store, x.id, day).filter((r) => grown(r, day)), Math.ceil(FEASTS.visitors / Math.max(1, near.length)), rng));
  for (const v of visitors) {
    const host = adults[Math.floor(rng() * adults.length)];
    if (!host) continue;
    const fresh = [...store.knowledge.rowsOf(v.id)].sort((a, b) => b.learned_day - a.learned_day || (a.ref < b.ref ? -1 : 1)).slice(0, 2);
    for (const k of fresh) learn(ctx, host.id, k.ref, { day, source: v.id, accuracy: Math.max(0.3, k.accuracy * 0.85) });
    learn(ctx, v.id, eventRef(e.id), { day, source: "saw", accuracy: 1 });
  }
  // The young unmarried meet: a host and a visitor (or two hosts) of courting age take to each other. Feelings only.
  const single = (r: PersonRow) => !r.spouse && ageOf(r, day) >= 17 && ageOf(r, day) <= 32 && grown(r, day);
  const hostsSingle = pickSome(adults.filter(single), 6, rng);
  const pool = [...visitors.filter(single), ...hostsSingle];
  for (const a of hostsSingle) {
    if (rec.met >= FEASTS.meetings) break;
    const b = pool.find((x) => x.id !== a.id && x.gender !== a.gender && x.species === a.species);
    if (!b) continue;
    pool.splice(pool.indexOf(b), 1);
    if (config.chatter) {
      adjustRel(store, a.id, b.id, { affection: 15, trust: 5 }, day);
      adjustRel(store, b.id, a.id, { affection: 15, trust: 5 }, day);
    }
    recordLifeEvent(realm, store, { kind: "feast", actor: a.id, target: b.id, site: s.id, day, key: `feast-met:${a.id}:${day}`, details: `${a.name} and ${b.name} danced at ${FEAST_NAMES[kind]} in ${s.name}`, importance: 2 });
    rec.met++;
  }
  // Drink and a quarrel: two hot tempers.
  if (rng() < FEASTS.quarrel) {
    const hot = adults.filter((r) => temperOf(r).temper > 0.65).sort((a, b) => (a.id < b.id ? -1 : 1));
    const [x, y] = [hot[Math.floor(rng() * hot.length)], hot[Math.floor(rng() * hot.length)]];
    if (x && y && x.id !== y.id) {
      const q = recordLifeEvent(realm, store, { kind: "affront", actor: x.id, target: y.id, site: s.id, day, key: `feast-quarrel:${s.id}:${day}`, details: `${x.name} and ${y.name} came to blows in their cups at ${FEAST_NAMES[kind]}`, importance: 2, causedBy: [e.id] });
      addGrievance(store, { who: y.id, against: x.id, cause: eventRef(q.id), weight: 0.2, day });
      rec.quarrels++;
    }
  }
}

function pickSome<T>(l: readonly T[], n: number, rng: Rng): T[] {
  const pool = [...l];
  const out: T[] = [];
  while (out.length < n && pool.length > 0) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  return out;
}

/** Mid-spring: the devout of each faith with a seat walk to it, a few from each of its places. */
function pilgrimsSetOut(realm: Realm, store: WorldStore | undefined, st: FeastsState, day: number): void {
  if (!store) return;
  for (const f of faithFactions(realm)) {
    if (!f.seat || !realm.settlements[f.seat]) continue;
    const places = [...new Set(f.branches)].filter((p) => p !== f.seat && realm.settlements[p] && !realm.settlements[p]!.abandoned).sort().slice(0, FEASTS.placesPer);
    for (const from of places) {
      const rng = diceFor(realm, "pilgrims", f.id, from, day);
      const devout = homeRows(realm, store, from, day).filter((r) => grown(r, day) && beliefOf(r)?.faith === f.id && (beliefOf(r)?.devotion ?? 0) >= 0.6);
      const who = pickSome(devout, FEASTS.pilgrimsPer, rng);
      if (who.length === 0) continue;
      const robbed = who.filter(() => rng() < FEASTS.robbed);
      const p: Pilgrimage = { id: `pg${st.next++}`, faith: f.id, faithName: f.name, to: f.seat, from, who: who.map((r) => r.id), names: who.map((r) => r.name), set: day, back: day + FEASTS.roadDays, robbed: robbed.map((r) => r.id) };
      st.pilgrims.push(p);
      for (const r of who) recordLifeEvent(realm, store, { kind: "pilgrimage", actor: r.id, target: f.seat, site: from, day, key: `pilgrim:${r.id}:${day}`, details: `${r.name} set out on pilgrimage to ${realm.settlements[f.seat]!.name}`, importance: 2 });
      for (const r of robbed) recordLifeEvent(realm, store, { kind: "theft", actor: "a band on the road", target: r.id, site: from, day: day + 2, key: `pilgrim-robbed:${r.id}:${day}`, details: `${r.name} was robbed on the road to ${realm.settlements[f.seat]!.name}`, importance: 3 });
      tally(realm, "pilgrims", who.length);
    }
  }
  capList(st.pilgrims, FEASTS.kept * 4);
}

/** Home again: they bring news of the seat's place (its freshest realm news). */
function pilgrimsHome(realm: Realm, store: WorldStore | undefined, p: Pilgrimage, day: number): void {
  if (!store) return;
  const n = [...realm.news].reverse().find((x) => x.at === p.to);
  if (!n) return;
  for (const id of p.who) if (store.people.get(id)?.death === null) learn({ realm, store }, id, `n:${n.id}`, { day, source: "saw", accuracy: 0.9 });
}

/** Pilgrims on the road today (for the map). */
export const pilgrimsOnRoad = (realm: Realm, day: number): Pilgrimage[] => (peekFeasts(realm)?.pilgrims ?? []).filter((p) => p.set <= day && day < p.back);

void yearNo;
export type { Season };

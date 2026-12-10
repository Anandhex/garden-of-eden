import { unitFor, type Rng } from "../dice.js";
import { lose } from "../realm/beasts.js";
import { putUp } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { casualty, fight, settlementSide, type Side } from "../realm/military.js";
import { forgetPacks } from "../realm/packIndex.js";
import type { Pack, Realm, Settlement } from "../realm/types.js";
import { packSide } from "../realm/wilds.js";
import { seasonDays } from "../weather.js";
import { bandsOf } from "../wild/bands.js";
import { cellKey, homeCell, type Cell } from "../wild/cells.js";
import { fitOf } from "../wild/fit.js";
import { kindOf, type WildKind } from "../wild/roster.js";
import { peekWild, type WildState } from "../wild/state.js";
import { capList, diceFor, peekPart, societyPart } from "../liveness/common.js";
import { noteSighting } from "../reports/day.js";

/**
 * Monster tribes and warlords (N85), on top of N79's bands. The warbands one people sends out from one home (a warren, a hold, a den dug in
 * the wild) are a **tribe**: a name ("the Split-Ear goblins"), a chief (the biggest band's leader, a figure once it has raided), its bands,
 * its strength (N13's fight strength of its bands), its hunger (the bands' own) and its grudges (places that killed its own). Kept in
 * `realm.society.tribes`; membership is read from the bands each day, so whatever N79 does to a band (breeding, splitting, dying) the tribe
 * sees. Once a season, on its own day, a tribe:
 *
 * - **splits** when it is big and a second band is nearly as strong as the chief's: the rival takes some bands away to dig a den of its own
 *   a few cells off, and a new tribe is born;
 * - **moves** when it is starving: its bands go to a new home further into the wild, with what they believe is better hunting;
 * - **quarrels** with a tribe of another people whose home is close: their bands fight, the loser shrinks.
 *
 * Now and then a strong tribe's chief rises as a **warlord**: the tribes of its people round about gather under it, and a season later
 * the host marches on a place it hates or thinks weak (one fight, N13's, with the host's whole strength): big news, and a legend if it wins.
 * At most one warlord at a time. Every move and fight is news, and a sighting for N84's reports.
 */
export const TRIBES = {
  /** A tribe splits at this many bands or more. */
  splitBands: 4,
  splitChance: 0.3,
  /** Hunger (0..1, averaged over its bands) at which a tribe moves house. */
  moveHunger: 0.55,
  moveChance: 0.5,
  /** Homes closer than this (cells) can quarrel. */
  quarrelReach: 3,
  quarrelChance: 0.25,
  /** A warlord can rise from a tribe this strong, with its chief named. */
  warlordStrength: 120,
  warlordChance: 0.12,
  /** Tribes of its people within this many cells join a warlord. */
  warlordReach: 10,
  /** Days the host gathers before it marches. */
  gatherDays: 12,
  logKept: 60,
} as const;

export interface Tribe {
  id: string;
  name: string;
  people: string;
  /** Its home cell. */
  home: string;
  /** The band whose leader leads the tribe. */
  chief: string;
  bands: string[];
  strength: number;
  hunger: number;
  /** Places that killed its own, by how many. */
  grudges: Record<string, number>;
  since: number;
  /** The tribe it split from. */
  from?: string;
  moves: number;
  lastSeason?: number;
}

export interface Warlord {
  tribe: string;
  /** The chief band and its leader (a figure, when named). */
  band: string;
  leader: string | null;
  name: string;
  people: string;
  tribes: string[];
  target: string;
  rose: number;
  marches: number;
  ended?: { day: number; how: string };
}

export interface TribesState {
  list: Record<string, Tribe>;
  warlord?: Warlord;
  past: Warlord[];
  log: Array<{ day: number; tribe: string; what: string }>;
}

export const tribesOf = (realm: Realm): TribesState => societyPart(realm, "tribes", () => ({ list: {}, past: [], log: [] }));
export const peekTribes = (realm: Realm): TribesState | undefined => peekPart<TribesState>(realm, "tribes");

const ADJ = ["Split", "Black", "Red", "Broken", "Bone", "Iron", "Rot", "Grey", "Blood", "Crooked", "Ash", "Moon", "Stone", "Burnt", "Torn"];
const NOUN = ["Ear", "Tooth", "Hand", "Eye", "Claw", "Skull", "Fang", "Moon", "Tusk", "Spear", "Knife", "Hide", "Horn", "Tongue", "Toe"];

export function tribeName(seed: number, id: string, plural: string): string {
  const a = ADJ[Math.floor(unitFor(seed, "tribe-adj", id) * ADJ.length)]!;
  const n = NOUN[Math.floor(unitFor(seed, "tribe-noun", id) * NOUN.length)]!;
  return `the ${a}-${n} ${plural}`;
}

const homeKey = (p: Pack, k: WildKind): string | null => (k.source && p.home ? `${k.source}|${p.home}` : null);

/** Read the tribes from the bands: every people's warbands, grouped by home; old tribes with no band left are let go. */
export function gatherTribes(realm: Realm, st: WildState, day: number): TribesState {
  const ts = tribesOf(realm);
  const groups = new Map<string, Pack[]>();
  for (const p of Object.values(realm.packs)) {
    if (!p.cell || p.count <= 0 || !p.kind) continue;
    const k = kindOf(p.kind);
    if (!k || k.group !== "monster") continue;
    const key = homeKey(p, k);
    if (!key) continue;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(p);
  }
  const seen = new Set<string>();
  for (const [key, bands] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [people, home] = key.split("|") as [string, string];
    const id = `tr_${people}_${home.replace(":", "_")}`;
    seen.add(id);
    bands.sort((a, b) => packSide(realm, b).strength - packSide(realm, a).strength || (a.id < b.id ? -1 : 1));
    const k = kindOf(bands[0]!.kind!)!;
    const t = (ts.list[id] ??= { id, name: tribeName(realm.seed, id, peopleWord(k)), people, home, chief: bands[0]!.id, bands: [], strength: 0, hunger: 0, grudges: {}, since: day, moves: 0 });
    t.bands = bands.map((b) => b.id);
    if (!bands.some((b) => b.id === t.chief)) t.chief = bands[0]!.id;
    t.strength = Math.round(bands.reduce((a, b) => a + packSide(realm, b).strength, 0));
    t.hunger = Math.round((bands.reduce((a, b) => a + (b.hunger ?? 0), 0) / bands.length) * 100) / 100;
    for (const b of bands) for (const e of b.log ?? []) if (e.lost && e.by && realm.settlements[e.by]) t.grudges[e.by] = (t.grudges[e.by] ?? 0) + e.lost;
  }
  for (const id of Object.keys(ts.list)) if (!seen.has(id)) delete ts.list[id];
  void st;
  return ts;
}

const peopleWord = (k: WildKind): string => k.plural.replace(/ (war ?bands?|warparty|war parties|packs?|clutches?|bands?)$/i, "");

/** The realm's day: tribes read from the bands, each tribe's season on its own day, and the warlord's gathering and march. */
export function tribesDay(realm: Realm, day: number): void {
  const st = peekWild(realm);
  if (!st || bandsOf(st).made === undefined) return;
  const ts = gatherTribes(realm, st, day);
  const season = seasonDays();
  for (const t of Object.values(ts.list).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (day % season !== Math.floor(unitFor(realm.seed, "tribe-day", t.id) * season)) continue;
    if (t.lastSeason === day) continue;
    t.lastSeason = day;
    const rng = diceFor(realm, "tribe", t.id, day);
    if (t.hunger >= TRIBES.moveHunger && rng() < TRIBES.moveChance) moveTribe(realm, st, ts, t, day, rng);
    else if (t.bands.length >= TRIBES.splitBands && rng() < TRIBES.splitChance) splitTribe(realm, st, ts, t, day, rng);
    else quarrel(realm, st, ts, t, day, rng);
    if (!ts.warlord && t.strength >= TRIBES.warlordStrength && rng() < TRIBES.warlordChance) raiseWarlord(realm, st, ts, t, day);
  }
  if (ts.warlord && !ts.warlord.ended) warlordDay(realm, st, ts, ts.warlord, day);
}

function log(ts: TribesState, day: number, tribe: string, what: string): void {
  ts.log.push({ day, tribe, what });
  capList(ts.log, TRIBES.logKept);
}

/** A home cell for the tribe's bands a few cells off: the wild (no place's land), fit for its kind, no den there; furthest from places first. */
function newHome(realm: Realm, st: WildState, t: Tribe, k: WildKind, from: number, to: number, rng: Rng): Cell | null {
  const home = st.cells[t.home];
  if (!home) return null;
  const out: Array<{ c: Cell; w: number }> = [];
  for (let dy = -to; dy <= to; dy++)
    for (let dx = -to; dx <= to; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      if (d < from) continue;
      const c = st.cells[cellKey(home.cx + dx, home.cy + dy)];
      if (!c || c.owner !== null || c.places.length > 0 || bandsOf(st).dens[c.id]) continue;
      const fit = fitOf(k, c);
      if (fit <= 0) continue;
      out.push({ c, w: fit * (0.5 + rng()) });
    }
  out.sort((a, b) => b.w - a.w || (a.c.id < b.c.id ? -1 : 1));
  return out[0]?.c ?? null;
}

function moveBands(realm: Realm, st: WildState, ids: readonly string[], cell: Cell, people: string, day: number): void {
  for (const id of ids) {
    const p = realm.packs[id];
    if (!p) continue;
    p.home = cell.id;
    p.cell = cell.id;
    if (p.hunger) p.hunger = Math.max(0, p.hunger - 0.3);
  }
  bandsOf(st).dens[cell.id] = { people, cell: cell.id, since: day, band: ids[0] ?? "" };
  forgetPacks(realm);
}

function chiefName(realm: Realm, t: Tribe): string | null {
  const p = realm.packs[t.chief];
  const f = p?.alpha ? realm.figures[p.alpha] : undefined;
  return f?.alive ? f.name : null;
}

/** Starving: the whole tribe goes to a new home further into the wild; an old den is left empty. */
export function moveTribe(realm: Realm, st: WildState, ts: TribesState, t: Tribe, day: number, rng: Rng): void {
  const k = kindOf(realm.packs[t.chief]?.kind ?? "");
  if (!k) return;
  const c = newHome(realm, st, t, k, 3, 7, rng);
  if (!c) return;
  const old = t.home;
  if (bandsOf(st).dens[old] && !Object.values(realm.settlements).some((s) => s.species === t.people && homeCell(st.cells, s.pos)?.id === old)) delete bandsOf(st).dens[old];
  moveBands(realm, st, t.bands, c, t.people, day);
  delete ts.list[t.id];
  const id = `tr_${t.people}_${c.id.replace(":", "_")}`;
  ts.list[id] = { ...t, id, home: c.id, moves: t.moves + 1, lastSeason: day };
  log(ts, day, id, `${t.name} left their hunting grounds at ${old}, starving, for ${c.terrain} at ${c.id}`);
  tally(realm, "tribes_moved");
  noteSighting(realm, c, t.chief, day, "moved");
  realmNews(realm, day, null, "beast", `${cap(t.name)}${chiefName(realm, t) ? ` under ${chiefName(realm, t)}` : ""} have left their old grounds, driven by hunger, and gone into the ${c.terrain}.`, 3, [], { why: "the hunting round their home ran out" });
}

/** Big, and a second band nearly as strong as the chief's: the rival takes the bands nearest to it and digs a den of its own. */
export function splitTribe(realm: Realm, st: WildState, ts: TribesState, t: Tribe, day: number, rng: Rng): void {
  const bands = t.bands.map((id) => realm.packs[id]!).filter(Boolean);
  const [first, second] = bands;
  if (!first || !second || packSide(realm, second).strength < packSide(realm, first).strength * 0.6) return;
  const k = kindOf(second.kind ?? "");
  if (!k) return;
  const c = newHome(realm, st, t, k, 3, 6, rng);
  if (!c) return;
  const going = bands.filter((_, i) => i % 2 === 1).map((b) => b.id);
  moveBands(realm, st, going, c, t.people, day);
  const id = `tr_${t.people}_${c.id.replace(":", "_")}`;
  ts.list[id] = { id, name: tribeName(realm.seed, id, peopleWord(k)), people: t.people, home: c.id, chief: second.id, bands: going, strength: 0, hunger: 0, grudges: {}, since: day, from: t.id, moves: 0, lastSeason: day };
  t.bands = t.bands.filter((b) => !going.includes(b));
  log(ts, day, id, `${ts.list[id]!.name} split from ${t.name} and dug a den at ${c.id}`);
  tally(realm, "tribes_split");
  noteSighting(realm, c, second.id, day, "split");
  realmNews(realm, day, null, "beast", `${cap(t.name)} have split: ${going.length} warbands broke away to dig a new den in the ${c.terrain}, calling themselves ${ts.list[id]!.name}.`, 3, []);
}

/** A tribe of another people close by: their bands fight; the loser shrinks and, beaten badly, its chief band flees. */
function quarrel(realm: Realm, st: WildState, ts: TribesState, t: Tribe, day: number, rng: Rng): void {
  const me = st.cells[t.home];
  if (!me) return;
  const foe = Object.values(ts.list)
    .filter((o) => o.id !== t.id && o.people !== t.people && st.cells[o.home] && Math.max(Math.abs(st.cells[o.home]!.cx - me.cx), Math.abs(st.cells[o.home]!.cy - me.cy)) <= TRIBES.quarrelReach)
    .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  if (!foe || rng() >= TRIBES.quarrelChance) return;
  const a = t.strength * (0.6 + 0.8 * rng());
  const b = foe.strength * (0.6 + 0.8 * rng());
  const [win, lost] = a >= b ? [t, foe] : [foe, t];
  for (const id of lost.bands) {
    const p = realm.packs[id];
    if (p) lose(p, Math.max(1, Math.round(p.count * 0.3)), day, `killed fighting ${win.name}`);
  }
  for (const id of win.bands) {
    const p = realm.packs[id];
    if (p && p.count > 2) lose(p, Math.max(0, Math.round(p.count * 0.1)), day, `killed fighting ${lost.name}`);
  }
  log(ts, day, win.id, `${win.name} beat ${lost.name} in a fight over the hunting between their homes`);
  tally(realm, "tribes_quarrels");
  realmNews(realm, day, null, "beast", `${cap(win.name)} and ${lost.name} have fought in the wild, and ${lost.name} came off worst.`, 2, []);
}

/** A strong tribe's named chief gathers the tribes of its people round about, and picks a place to march on. */
export function raiseWarlord(realm: Realm, st: WildState, ts: TribesState, t: Tribe, day: number): void {
  const name = chiefName(realm, t);
  if (!name) return;
  const me = st.cells[t.home]!;
  const near = (o: Tribe) => {
    const c = st.cells[o.home];
    return !!c && Math.max(Math.abs(c.cx - me.cx), Math.abs(c.cy - me.cy)) <= TRIBES.warlordReach;
  };
  const tribes = Object.values(ts.list).filter((o) => o.people === t.people && near(o)).map((o) => o.id).sort();
  const host = tribes.reduce((a, id) => a + (ts.list[id]?.strength ?? 0), 0);
  // The place it hates most (killed most of its own), else the weakest it could take, within reach.
  const places = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.fallen && s.species !== t.people && homeCell(st.cells, s.pos) && Math.max(Math.abs(homeCell(st.cells, s.pos)!.cx - me.cx), Math.abs(homeCell(st.cells, s.pos)!.cy - me.cy)) <= TRIBES.warlordReach);
  const hated = Object.entries(t.grudges).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([s]) => realm.settlements[s]).find((s): s is Settlement => !!s && places.includes(s));
  const target = hated ?? places.sort((a, b) => settlementSide(realm, a).strength - settlementSide(realm, b).strength || (a.id < b.id ? -1 : 1)).find((s) => settlementSide(realm, s).strength < host);
  if (!target) return;
  ts.warlord = { tribe: t.id, band: t.chief, leader: realm.packs[t.chief]?.alpha ?? null, name, people: t.people, tribes, target: target.id, rose: day, marches: day + TRIBES.gatherDays };
  log(ts, day, t.id, `${name} of ${t.name} rose as warlord over ${tribes.length} tribes, and means to march on ${target.name}`);
  tally(realm, "warlords");
  realmNews(realm, day, target.id, "war", `The ${t.people} warbands are gathering under ${name} of ${t.name}. Word is they mean to fall on ${target.name}.`, 6, [name, target.name], { why: hated ? `${target.name} killed their own` : `${target.name} looks weak to them` });
}

/** The warlord's host on the day it marches: one fight with every band of its tribes, then it breaks up. */
export function warlordDay(realm: Realm, st: WildState, ts: TribesState, w: Warlord, day: number): void {
  const lead = w.leader ? realm.figures[w.leader] : undefined;
  const s = realm.settlements[w.target];
  if ((w.leader && !lead?.alive) || !s || s.abandoned || s.fallen || day - w.rose > seasonDays()) {
    endWarlord(realm, ts, w, day, !s || s.abandoned || s.fallen ? `${s?.name ?? "its target"} was gone before it marched` : `${w.name} fell before the host could march`);
    return;
  }
  if (day < w.marches) return;
  const bands = w.tribes.flatMap((id) => ts.list[id]?.bands ?? []).map((id) => realm.packs[id]!).filter((p) => p && p.count > 0);
  if (bands.length === 0) {
    endWarlord(realm, ts, w, day, "its warbands melted away");
    return;
  }
  const chief = realm.packs[w.band] ?? bands[0]!;
  const side: Side = { name: `the host of ${w.name}`, strength: bands.reduce((a, p) => a + packSide(realm, p).strength, 0), fighters: lead?.alive ? [lead] : [], men: bands.reduce((a, p) => a + p.count, 0), home: null, species: chief.species, rank: chief.tier, pack: chief.id };
  const rng = diceFor(realm, "warlord", w.tribe, day);
  const r = fight(realm, side, settlementSide(realm, s), day, rng, `the march of ${w.name} on ${s.name}`);
  let left = r.lost.attackers;
  for (const p of bands) {
    const share = Math.min(p.count, Math.round((r.lost.attackers * p.count) / Math.max(1, side.men)));
    if (share > 0 && left > 0) {
      lose(p, Math.min(share, left), day, `killed in the march on ${s.name}`, s.id);
      left -= share;
    }
    p.lastAttack = day;
    p.foe = s.id;
  }
  casualty(realm, s, "raid", r.lost.defenders, `warlord:${w.tribe}:${day}`, day, chief.id);
  s.lastRaided = day;
  let took = 0;
  if (r.attackerWon) {
    s.food = Math.max(0, s.food - Math.min(40, 5 + side.men));
    took = putUp(realm, `s:${s.id}`, Math.min(80 * bands.length, Math.floor(s.treasury * 0.25)), `plunder of ${w.name}'s host`, day);
    if (took > 0) (chief.loot ??= {})[s.id] = (chief.loot[s.id] ?? 0) + took;
  }
  noteSighting(realm, homeCell(st.cells, s.pos) ?? null, chief.id, day, "warlord");
  tally(realm, r.attackerWon ? "warlord_won" : "warlord_beaten");
  realmNews(
    realm,
    day,
    s.id,
    "war",
    r.attackerWon
      ? `The host of ${w.name}, ${side.men} ${w.people} strong, fell on ${s.name}${r.lost.defenders ? `; ${r.lost.defenders} died` : ""}${took ? ", and it was plundered" : ""}.`
      : `${s.name} broke the host of ${w.name}${r.lost.attackers ? `, and ${r.lost.attackers} of them were left dead before its walls` : ""}.`,
    8,
    [w.name, s.name],
    { why: `${w.name} gathered the ${w.people} of ${w.tribes.length} tribes` },
  );
  endWarlord(realm, ts, w, day, r.attackerWon ? `won at ${s.name}` : `beaten at ${s.name}`);
}

function endWarlord(realm: Realm, ts: TribesState, w: Warlord, day: number, how: string): void {
  w.ended = { day, how };
  ts.past.push(w);
  capList(ts.past, 12);
  delete ts.warlord;
  log(ts, day, w.tribe, `${w.name}'s host broke up: ${how}`);
  void realm;
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

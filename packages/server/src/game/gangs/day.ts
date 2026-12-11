import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import { temperOf } from "../chatter/person.js";
import { addGrievance } from "../chatter/grievance.js";
import type { WorldStore } from "../db.js";
import type { Rng } from "../dice.js";
import { sentencePerson } from "../law/justice.js";
import { killPerson } from "../people/index.js";
import { recordLifeEvent } from "../people/events.js";
import { departHouseholds } from "../people/migration.js";
import { realmNews, tally } from "../realm/log.js";
import { policyAt } from "../realm/policy.js";
import type { Realm, Settlement } from "../realm/types.js";
import { denOf, guildAt, type DenData } from "../thieves/guilds.js";
import { diceFor, dueToday, grown, homeRows, round2 } from "../liveness/common.js";

/**
 * N88: gangs and the hunted. Inside a thieves' den (N47) its members form gangs of three to eight under the boldest of them (records of kind
 * `gang`): a name, a turf, jobs done and a heat of their own. Two gangs in one place fight over turf (beatings, now and then a death). A gang
 * whose heat passes a line has its leader named by the watch: a `wanted` record with a price. The watch hunts them where their name is known
 * (each week a chance to take them, more with more guards and in a crackdown: then the law, N48). A hunted leader may flee by road with one
 * or two of the gang, out of the crown's reach where they can; their name follows more slowly (a few places a week along the roads), and in
 * the new town they start again (joining its den, if it has one). Each place is looked at on its weekday.
 */
export const GANGS = {
  /** Den members not yet in a gang before one forms, and the most gangs in one place. */
  formFrom: 5,
  perPlace: 3,
  size: [3, 8] as const,
  /** Heat a week from each job, and what cools a week. */
  heatPerJob: 0.04,
  cool: 0.03,
  /** Heat that has the watch name the leader, and the price on them (copper): a base and per job done. */
  wantedAt: 0.7,
  price: 20,
  pricePerJob: 2,
  priceMax: 300,
  /** The watch's weekly chance to take a wanted leader where their name is known: a base, per guard, at most. */
  take: 0.1,
  takePerGuard: 0.01,
  takeMax: 0.45,
  /** A wanted leader's weekly chance to run, and who goes with them. */
  flee: 0.3,
  fleeWith: 2,
  /** A wanted name spreads to each place a road joins, a week. */
  spread: 0.35,
  /** Turf: a fight's weekly chance between two gangs of a place, and its chance of a death. */
  fight: 0.2,
  death: 0.12,
} as const;

const TURFS = ["the docks", "the market end", "the tanneries", "the river stairs", "the old town", "the gate road", "the shambles", "the wells"] as const;
const FIRST = ["Lantern", "Rat", "Black", "Crooked", "Red", "Gallows", "Mill", "Cellar", "Grey", "Night"] as const;
const SECOND = ["Boys", "Knives", "Hands", "Cats", "Crows", "Lads", "Dogs", "Wolves", "Fingers"] as const;

export interface GangData {
  name: string;
  leader: string;
  members: string[];
  turf: string;
  jobs: number;
  heat: number;
  fights: number;
  wins: number;
  /** The wanted record on its leader, once named. */
  wanted?: string;
  /** Where it came from, when it fled here. */
  from?: string;
}
export type Gang = Rec<GangData>;

export interface WantedData {
  who: string;
  name: string;
  gang: string;
  price: number;
  /** Where they are now, and the places that know their name. */
  at: string;
  knownAt: string[];
  fled: number;
  lastFled?: number;
}
export type Wanted = Rec<WantedData>;

export const gangsAtPlace = (store: Pick<WorldStore, "records">, site: string): Gang[] =>
  store.records.list<GangData>("gang", (g) => g.ended === null && g.site === site).sort((a, b) => (a.id < b.id ? -1 : 1));
export const openWanted = (store: Pick<WorldStore, "records">): Wanted[] => store.records.list<WantedData>("wanted", (w) => w.ended === null).sort((a, b) => (a.id < b.id ? -1 : 1));

/** The realm's day: every place with a den or a gang on its weekday, then the wanted names spreading. */
export function gangsDay(realm: Realm, store: WorldStore, day: number): void {
  const sites = new Set<string>();
  for (const d of store.records.list<DenData>("den", (x) => x.ended === null)) if (d.site) sites.add(d.site);
  for (const g of store.records.list<GangData>("gang", (x) => x.ended === null)) if (g.site) sites.add(g.site);
  for (const site of [...sites].sort()) {
    const s = realm.settlements[site];
    if (!s || s.abandoned || s.fallen || !dueToday(site, day)) continue;
    gangsAt(realm, store, s, day);
  }
  for (const w of openWanted(store)) if (dueToday(w.id, day)) spreadName(realm, store, w, day);
}

/** A place's week: gangs kept up and formed, their jobs, a turf fight, the watch naming and hunting leaders, and the hunted running. */
export function gangsAt(realm: Realm, store: WorldStore, s: Settlement, day: number): void {
  const rows = homeRows(realm, store, s.id, day);
  if (rows.length === 0) return;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const rng = diceFor(realm, "gangs", s.id, day);
  let gangs = gangsAtPlace(store, s.id).filter((g) => keepUp(realm, store, g, byId, day));
  // A new gang from the den's members not yet in one.
  const den = denOf(store, s.id);
  if (den && den.ended === null && gangs.length < GANGS.perPlace) {
    const inGang = new Set(gangs.flatMap((g) => g.data.members));
    const free = rows.filter((r) => r.faction === den.data.guild && !inGang.has(r.id) && grown(r, day)).sort((a, b) => temperOf(a).honesty - temperOf(b).honesty || (a.id < b.id ? -1 : 1));
    if (free.length >= GANGS.formFrom) {
      const g = formGang(realm, store, s, free, gangs, rng, day);
      gangs = [...gangs, g];
    }
  }
  if (gangs.length === 0) return;
  const crack = policyAt(realm, s.id, "crackdown", day) === "on" ? 1.5 : 1;
  for (const g of gangs) {
    const jobs = 1 + Math.floor(rng() * 3);
    g.data.jobs += jobs;
    g.data.heat = round2(Math.min(1, Math.max(0, g.data.heat + jobs * GANGS.heatPerJob * crack - GANGS.cool)));
    store.records.patch<GangData>(g.id, { data: { jobs: g.data.jobs, heat: g.data.heat } });
  }
  if (gangs.length >= 2 && rng() < GANGS.fight) turfFight(realm, store, s, gangs[0]!, gangs[1]!, byId, rng, day);
  for (const g of gangsAtPlace(store, s.id)) {
    if (g.data.heat >= GANGS.wantedAt && !g.data.wanted) nameLeader(realm, store, s, g, byId, day);
  }
  // The hunt for every wanted leader at home here.
  const guards = rows.filter((r) => r.job === "guard").length;
  for (const w of openWanted(store)) {
    if (w.data.at !== s.id) continue;
    const r = store.people.get(w.data.who);
    if (!r || r.death !== null) {
      store.records.end(w.id, day, "dead", {});
      continue;
    }
    if (!byId.has(r.id)) continue;
    const known = w.data.knownAt.includes(s.id);
    const p = Math.min(GANGS.takeMax, GANGS.take + GANGS.takePerGuard * guards) * crack;
    if (known && rng() < p) {
      taken(realm, store, s, w, r, rng, day);
      continue;
    }
    if (known && (w.data.lastFled === undefined || day - w.data.lastFled > 28) && rng() < GANGS.flee) flee(realm, store, s, w, r, rng, day);
  }
}

/** A gang's members still here and alive; a new leader when theirs is gone; broken up when too few are left. */
function keepUp(realm: Realm, store: WorldStore, g: Gang, byId: ReadonlyMap<string, PersonRow>, day: number): boolean {
  const members = g.data.members.filter((id) => {
    if (byId.has(id)) return true;
    const r = store.people.get(id);
    // On the road (fled here and not yet come): still theirs.
    return !!r && r.death === null && !!r.away;
  });
  let leader = g.data.leader;
  if (!members.includes(leader)) {
    const next = members.map((id) => byId.get(id)).filter((r): r is PersonRow => !!r).sort((a, b) => temperOf(a).honesty - temperOf(b).honesty || (a.id < b.id ? -1 : 1))[0];
    leader = next?.id ?? "";
  }
  if (members.length < 2 || !leader) {
    store.records.end(g.id, day, "broken", { members });
    tally(realm, "gangs_broken");
    return false;
  }
  if (members.length !== g.data.members.length || leader !== g.data.leader) {
    g.data.members = members;
    g.data.leader = leader;
    store.records.patch<GangData>(g.id, { data: { members, leader } });
  }
  return true;
}

function formGang(realm: Realm, store: WorldStore, s: Settlement, free: PersonRow[], others: Gang[], rng: Rng, day: number): Gang {
  const n = Math.min(free.length, GANGS.size[0] + Math.floor(rng() * (GANGS.size[1] - GANGS.size[0] + 1)));
  const members = free.slice(0, n);
  const leader = members[0]!;
  const usedTurf = new Set(others.map((g) => g.data.turf));
  const turf = TURFS.find((t, i) => !usedTurf.has(t) && i >= Math.floor(rng() * 3)) ?? TURFS.find((t) => !usedTurf.has(t)) ?? TURFS[0];
  const name = `the ${FIRST[Math.floor(rng() * FIRST.length)]} ${SECOND[Math.floor(rng() * SECOND.length)]}`;
  const g: Gang = { id: `gang:${s.id}:${day}`, kind: "gang", site: s.id, a: leader.id, b: null, since: day, status: "open", ended: null, data: { name, leader: leader.id, members: members.map((m) => m.id), turf, jobs: 0, heat: 0, fights: 0, wins: 0 } };
  store.records.put<GangData>(g);
  recordLifeEvent(realm, store, { kind: "gang", actor: leader.id, site: s.id, day, key: g.id, details: `${leader.name} gathered ${n - 1} of the guild's own into a gang, ${name}, working ${turf} of ${s.name}`, importance: 3, witnesses: members.slice(1).map((m) => m.id) });
  tally(realm, "gangs_formed");
  return g;
}

/** Two gangs over turf: the stronger beats the other; now and then one of the losers dies. */
function turfFight(realm: Realm, store: WorldStore, s: Settlement, a: Gang, b: Gang, byId: ReadonlyMap<string, PersonRow>, rng: Rng, day: number): void {
  const strength = (g: Gang) => g.data.members.filter((m) => byId.has(m)).length + rng() * 3;
  const [win, lose] = strength(a) >= strength(b) ? [a, b] : [b, a];
  const wl = byId.get(win.data.leader);
  const ll = byId.get(lose.data.leader);
  if (!wl || !ll) return;
  let dead: PersonRow | undefined;
  if (rng() < GANGS.death) {
    const pool = lose.data.members.filter((m) => m !== lose.data.leader).map((m) => byId.get(m)).filter((r): r is PersonRow => !!r);
    dead = pool[Math.floor(rng() * pool.length)];
    if (dead && !killPerson(realm, store, dead.id, { cause: "murder", day, site: s.id, note: `killed when ${win.data.name} and ${lose.data.name} fought over ${lose.data.turf}` })) dead = undefined;
  }
  recordLifeEvent(realm, store, { kind: "gang-fight", actor: wl.id, target: ll.id, site: s.id, day, key: `gang-fight:${s.id}:${day}`, details: `${win.data.name} beat ${lose.data.name} over ${lose.data.turf} of ${s.name}${dead ? `, and ${dead.name} died of it` : ""}`, importance: dead ? 4 : 3, witnesses: [...win.data.members, ...lose.data.members].filter((m) => byId.has(m) && m !== wl.id && m !== ll.id).slice(0, 6) });
  addGrievance(store, { who: ll.id, against: wl.id, cause: `gang-fight:${s.id}:${day}`, weight: dead ? 0.7 : 0.3, day });
  store.records.patch<GangData>(win.id, { data: { fights: win.data.fights + 1, wins: win.data.wins + 1, turf: win.data.turf } });
  store.records.patch<GangData>(lose.id, { data: { fights: lose.data.fights + 1 } });
  tally(realm, "gang_fights");
}

/** The watch names a gang's leader: a price on them, known in this place. */
function nameLeader(realm: Realm, store: WorldStore, s: Settlement, g: Gang, byId: ReadonlyMap<string, PersonRow>, day: number): void {
  const r = byId.get(g.data.leader);
  if (!r) return;
  const id = `wanted:${r.id}`;
  const was = store.records.get<WantedData>(id);
  if (was && was.ended === null) {
    store.records.patch<GangData>(g.id, { data: { wanted: id } });
    return;
  }
  const price = Math.min(GANGS.priceMax, GANGS.price + GANGS.pricePerJob * g.data.jobs);
  const w: Wanted = { id, kind: "wanted", site: s.id, a: r.id, b: g.id, since: day, status: "open", ended: null, data: { who: r.id, name: r.name, gang: g.id, price, at: s.id, knownAt: [s.id], fled: 0 } };
  store.records.put<WantedData>(w);
  store.records.patch<GangData>(g.id, { data: { wanted: id } });
  recordLifeEvent(realm, store, { kind: "wanted", actor: r.id, site: s.id, day, key: `${id}:${day}`, details: `The watch of ${s.name} named ${r.name} of ${g.data.name}, with ${price} copper on their head`, importance: 4, why: `${g.data.jobs} jobs on ${g.data.turf}` });
  realmNews(realm, day, s.id, "crime", `The watch of ${s.name} puts ${price} copper on the head of ${r.name}, who leads ${g.data.name}.`, 3, [r.name, s.name], { people: [r.id] });
  tally(realm, "wanted_named");
}

/** Taken: before the law, and the gang cooled. */
function taken(realm: Realm, store: WorldStore, s: Settlement, w: Wanted, r: PersonRow, rng: Rng, day: number): void {
  store.records.end(w.id, day, "taken", {});
  const sent = sentencePerson(realm, store, r, "theft", s.id, day, rng);
  store.people.update(r.id, { faction: null });
  const g = store.records.get<GangData>(w.data.gang);
  if (g && g.ended === null) store.records.patch<GangData>(g.id, { data: { heat: round2(g.data.heat * 0.4), wanted: undefined, members: g.data.members.filter((m) => m !== r.id) } });
  realmNews(realm, day, s.id, "crime", `The watch of ${s.name} has taken ${r.name}${w.data.fled ? `, who had run from ${w.data.fled} town${w.data.fled > 1 ? "s" : ""}` : ""}; ${sent.kind === "hanging" ? "they will hang" : "they are before the law"}.`, 3, [r.name, s.name], { people: [r.id] });
  tally(realm, "wanted_taken");
}

/** A hunted leader runs by road with one or two of the gang: out of the crown's reach where a road leads there, else the biggest place near. */
function flee(realm: Realm, store: WorldStore, s: Settlement, w: Wanted, r: PersonRow, rng: Rng, day: number): void {
  const near = new Set<string>();
  for (const a of s.roads) {
    near.add(a);
    for (const b of realm.settlements[a]?.roads ?? []) near.add(b);
  }
  near.delete(s.id);
  const to = [...near]
    .sort()
    .map((id) => realm.settlements[id])
    .filter((x): x is Settlement => !!x && !x.abandoned && !x.fallen && !x.way && x.population >= 100)
    .map((x) => ({ x, k: (x.kingdom !== s.kingdom ? 2 : 0) + (w.data.knownAt.includes(x.id) ? -2 : 0) + Math.log10(x.population) + rng() }))
    .sort((a, b) => b.k - a.k)[0]?.x;
  if (!to) return;
  const g = store.records.get<GangData>(w.data.gang);
  const fellows = g && g.ended === null ? g.data.members.filter((m) => m !== r.id).slice(0, GANGS.fleeWith) : [];
  const going = new Set([r.id, ...fellows]);
  const went = departHouseholds({ realm, store }, s, to, going.size, rng, day, { only: going, purpose: "running from the watch" });
  if (went === 0) return;
  const moved = [...going].filter((id) => {
    const x = store.people.get(id);
    return !!x && (x.site === to.id || !!x.away);
  });
  if (!moved.includes(r.id)) return;
  // The new gang at the place they ran to: the guild there takes them in, or they are on their own.
  const guild = guildAt(realm, to.id);
  for (const id of moved) store.people.update(id, { faction: guild?.id ?? null });
  const name = g?.data.name ?? "a gang";
  const ng: Gang = { id: `gang:${to.id}:${day}:${r.id}`, kind: "gang", site: to.id, a: r.id, b: null, since: day, status: "open", ended: null, data: { name, leader: r.id, members: moved, turf: TURFS[Math.floor(rng() * TURFS.length)]!, jobs: 0, heat: 0.3, fights: 0, wins: 0, wanted: w.id, from: s.id } };
  store.records.put<GangData>(ng);
  if (g && g.ended === null) {
    const left = g.data.members.filter((m) => !moved.includes(m));
    store.records.patch<GangData>(g.id, { data: { members: left, wanted: undefined, heat: round2(g.data.heat * 0.5) } });
  }
  store.records.patch<WantedData>(w.id, { data: { at: to.id, gang: ng.id, fled: w.data.fled + 1, lastFled: day } });
  recordLifeEvent(realm, store, { kind: "wanted", actor: r.id, site: s.id, day, key: `${w.id}:fled:${day}`, details: `${r.name} ran from the watch of ${s.name} to ${to.name}${moved.length > 1 ? ` with ${moved.length - 1} of ${name}` : ""}`, importance: 4, witnesses: moved.filter((m) => m !== r.id) });
  tally(realm, "wanted_fled");
}

/** A wanted name goes along the roads a few places a week, slower than the one who runs. */
function spreadName(realm: Realm, store: WorldStore, w: Wanted, day: number): void {
  const rng = diceFor(realm, "wanted-spread", w.id, day);
  const known = new Set(w.data.knownAt);
  for (const site of w.data.knownAt) for (const n of realm.settlements[site]?.roads ?? []) if (!known.has(n) && realm.settlements[n] && rng() < GANGS.spread) known.add(n);
  if (known.size !== w.data.knownAt.length) store.records.patch<WantedData>(w.id, { data: { knownAt: [...known].sort().slice(0, 60) } });
}

/** Counts for the admin. */
export function gangCounts(store: Pick<WorldStore, "records">): { gangs: number; members: number; wanted: number; taken: number; fled: number } {
  const gangs = store.records.list<GangData>("gang", (g) => g.ended === null);
  const all = store.records.list<WantedData>("wanted");
  return {
    gangs: gangs.length,
    members: gangs.reduce((a, g) => a + g.data.members.length, 0),
    wanted: all.filter((w) => w.ended === null).length,
    taken: all.filter((w) => w.status === "taken").length,
    fled: all.reduce((a, w) => a + w.data.fled, 0),
  };
}

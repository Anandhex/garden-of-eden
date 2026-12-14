import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { addGrievance, hateOn } from "../chatter/grievance.js";
import { seededRng, streamFor, unitFor } from "../dice.js";
import { festivalOn } from "../events-calendar.js";
import { sentencePerson } from "../law/justice.js";
import type { SiteDay } from "../people/conditions.js";
import { recordLifeEvent } from "../people/events.js";
import { eventRef } from "../gossip/refs.js";
import { killPerson } from "../people/index.js";
import { moveRows } from "../people/migration.js";
import type { LifeCtx } from "../people/step.js";
import { traitsOfRow } from "../people/traits.js";
import { foundFaction } from "../realm/factions.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { policyOf } from "../realm/policy.js";
import type { Realm, Settlement } from "../realm/types.js";
import { riseRow } from "./bands.js";
import { addDeed, addRenown } from "../realm/figures.js";
import { guardActs, type RunawayLaw } from "./border.js";
import { declareWar, warOf } from "../realm/diplomacy.js";
import { clauseBroken, postRunawayBounties, runawayTreatiesDay } from "./bounty.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Runaways and liberation (N59).
 *
 * - **Escape** is a daily rule for every slave, in their place's own day (rows and the place's conditions only): the chance grows with what
 *   they hold against their master, their boldness and the place's **hope** (`SiteDay.hope`: a refuge known of, escapes and raids heard
 *   of), three times over on a festival when no one is watching, and falls under a crackdown or a curfew. A runaway is away on a journey
 *   (`people.away`, purpose "runaway", not coming back) and has a record (kind "runaway"), with the master's bounty on it.
 * - **The run** is worked out in the realm's day: toward the nearest place of a free kingdom (one that shelters runaways from theirs if
 *   there is one), a few days on the road at night, with catchers after the bounty and patrols that look harder under a crackdown. At
 *   the border the free kingdom's law for runaways from that kingdom (`runaways:<k>`, realm/policy.ts) decides: **shelter** (free, a
 *   commoner with a house there; the slave kingdom thinks worse of it), **return** (handed back for coin, punished at home; the free
 *   kingdom's own commoners resent their crown for it) or **ignore** (left to hide in the wilds by the border).
 * - **Liberation:** a runaway who got away, with a name and a grudge against their master, founds a group (a `rebels` faction with a
 *   hidden camp by the border: a record of kind "liberation") that raids the nearest slave place of the kingdom they fled to free slaves,
 *   who join it. The raids are news that the slave kingdom's court hears (N58), and it cracks down.
 *
 * Moves of people between places happen only between places whose people live (`live`); elsewhere a runaway hides in the wilds.
 */
export interface RunawayData {
  from: string;
  kingdom: string;
  master: string | null;
  bounty: number;
  festival: boolean;
  parts: Array<[string, number]>;
  refuge?: string;
  arrives?: number;
  /** What came of it. */
  end?: { day: number; how: "sheltered" | "returned" | "caught" | "hiding"; why: string };
}
export type Runaway = Rec<RunawayData>;

export interface LiberationData {
  faction: string;
  leader: string;
  against: string;
  camp: { near: string; x: number; y: number };
  members: string[];
  raids: Array<{ day: number; at: string; won: boolean; freed: string[]; news?: string }>;
  /** A place the group took and holds (N59): set free of the slave kingdom, which will try to take it back. */
  held?: { site: string; day: number; freed: number; lost?: number };
}
export type Liberation = Rec<LiberationData>;

/** A slave's chance of running on an ordinary day, before what they hold against their master and the place's hope. */
export const ESCAPE_BASE = knob("unrest.escape_base", 0.0015, [0, 1], "A slave's chance of running on an ordinary day, before what they hold against their master and the place's hope.");

const alive = (r: PersonRow | null | undefined): r is PersonRow => !!r && r.death === null;

/** How likely this slave is to run today (decision 1); the parts are the why. */
export function escapeChance(ctx: LifeCtx, r: PersonRow, day: number, cond: Pick<SiteDay, "hope" | "crackdown" | "curfew"> | null): { p: number; parts: Array<[string, number]> } {
  const g = r.master_id ? hateOn(ctx.store, r.id, r.master_id, day) : 0;
  const t = traitsOfRow(r);
  const hope = cond?.hope ?? 0;
  const fest = festivalOn(day) ? 3 : 1;
  const parts: Array<[string, number]> = [
    ["grievance vs master", Math.round((1 + 3 * g) * 100) / 100],
    ["boldness", Math.round((0.4 + t.bravery) * 100) / 100],
    ["hope", Math.round((1 + 2 * hope) * 100) / 100],
  ];
  if (fest > 1) parts.push(["festival: no one watching", fest]);
  if (cond?.crackdown) parts.push(["crackdown", 0.3]);
  if (cond?.curfew) parts.push(["curfew", 0.6]);
  const p = parts.reduce((a, [, v]) => a * v, ESCAPE_BASE());
  return { p: Math.min(0.5, p), parts };
}

/** The place's slaves who run today (a place's own day). */
export function escapesSiteDay(ctx: LifeCtx, site: string, day: number): string[] {
  if (!config.society.runaways) return [];
  const { realm, store } = ctx;
  const s = realm.settlements[site];
  if (!s?.kingdom || !realm.kingdoms[s.kingdom]?.laws.slavery) return [];
  const cond = store.people.siteDay<SiteDay>(site, day);
  const out: string[] = [];
  // The most anyone here could have today (the worst grievance, the boldest): most slaves are passed over on the roll alone,
  // without reading what they hold against their master. Same outcome, far fewer reads.
  const most = Math.min(0.5, ESCAPE_BASE() * 7 * 1.4 * 1.01 * Math.max(0, 1 + 2 * (cond?.hope ?? 0)) * (festivalOn(day) ? 3 : 1) * (cond?.crackdown ? 0.3 : 1) * (cond?.curfew ? 0.6 : 1));
  for (const r of store.people.loadSite(site, "full") as PersonRow[]) {
    if (r.cls !== "slave" || r.death !== null || r.away || r.captive || r.job === "child") continue;
    const u = unitFor(realm.seed, "escape", r.id, day);
    if (u >= most) continue;
    const { p, parts } = escapeChance(ctx, r, day, cond);
    if (u >= p) continue;
    escape(ctx, r, day, parts);
    out.push(r.id);
  }
  return out;
}

/** A slave runs (exported for scenarios). */
export function escape(ctx: LifeCtx, r: PersonRow, day: number, parts: Array<[string, number]> = []): Runaway {
  const { realm, store } = ctx;
  const s = realm.settlements[r.site]!;
  const id = `run:${r.id}:${day}`;
  const master = r.master_id ? store.people.get(r.master_id) : null;
  const bounty = 20 + 10 * Math.max(0, (master ? ["slave", "serf", "commoner", "artisan", "merchant", "clergy", "gentry", "noble", "royal"].indexOf(master.cls) : 2) - 2);
  store.people.update(r.id, { away: JSON.stringify({ journey: id, since: day, purpose: "runaway", returns: false }), renown: Math.max(-100, Math.min(100, (r.renown ?? 0) + 5)) });
  const fest = !!festivalOn(day);
  recordLifeEvent(realm, store, { kind: "runaway", actor: r.id, ...(r.master_id ? { target: r.master_id } : {}), site: r.site, day, details: `${r.name} ran from ${master ? master.name : "their master"} in ${s.name}${fest ? " while the festival was on" : ""}.`, importance: 4, key: id, why: parts.map(([k, v]) => `${k} ×${v}`).join(", ") });
  const rec: Runaway = { id, kind: "runaway", site: r.site, a: r.id, b: r.master_id, since: day, status: "running", ended: null, data: { from: r.site, kingdom: s.kingdom!, master: r.master_id, bounty, festival: fest, parts } };
  store.records.put(rec);
  tally(realm, "escapes");
  return rec;
}

const distance = (a: Settlement, b: Settlement) => Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);

/** Where a runaway makes for: the nearest place of a kingdom that shelters runaways from theirs, else of any free kingdom. */
export function refugeFor(realm: Realm, from: Settlement, day: number, live?: ReadonlySet<string>): Settlement | null {
  const k = from.kingdom;
  const places = Object.values(realm.settlements).filter((s) => s.kingdom && s.kingdom !== k && !s.way && !s.abandoned && !s.fallen && !realm.kingdoms[s.kingdom]?.laws.slavery && !realm.kingdoms[s.kingdom]?.fallen && (!live || live.has(s.id)));
  const near = (xs: Settlement[]) => [...xs].sort((a, b) => distance(from, a) - distance(from, b) || a.id.localeCompare(b.id))[0] ?? null;
  const shelter = places.filter((s) => policyOf(realm, s.kingdom, `runaways:${k}`, day) === "shelter");
  return near(shelter) ?? near(places);
}

export interface RealmCtx {
  realm: Realm;
  store: WorldStore;
  live?: ReadonlySet<string>;
}

/** The realm's day for runaways: runs on the road, arrivals at the border, liberation groups founded and their raids. */
export function runawaysRealmDay(c: RealmCtx, day: number): void {
  if (!config.society.runaways) return;
  const ctx: LifeCtx = { realm: c.realm, store: c.store };
  for (const run of c.store.records.open<RunawayData>("runaway", (x) => x.status === "running").sort((a, b) => a.id.localeCompare(b.id))) runDay(ctx, run, day, c.live);
  // Bounties on the board, and the treaty clause (unrest/bounty.ts).
  postRunawayBounties(ctx, day);
  runawayTreatiesDay(c.realm, day, c.store);
  if (day % 4 === 1) foundGroups(ctx, day, c.live);
  if (day % 4 === 3) for (const g of c.store.records.open<LiberationData>("liberation").sort((a, b) => a.id.localeCompare(b.id))) raidDay(ctx, g, day, c.live);
}

function runDay(ctx: LifeCtx, run: Runaway, day: number, live?: ReadonlySet<string>): void {
  const { realm, store } = ctx;
  const r = store.people.get(run.a!);
  const from = realm.settlements[run.data.from];
  if (!alive(r) || !from) return void store.records.end(run.id, day, "lapsed");
  const d = run.data;
  if (!d.refuge) {
    const to = refugeFor(realm, from, day, live);
    if (!to) return finish(ctx, run, r, day, "hiding", "no free kingdom within reach: hiding in the wilds");
    d.refuge = to.id;
    d.arrives = day + Math.max(2, Math.ceil(distance(from, to) / 120));
    store.records.patch<RunawayData>(run.id, { data: d });
  }
  const rng = streamFor(realm.seed, "run", run.id, day);
  const crack = policyOf(realm, d.kingdom, "crackdown", day) === "on";
  // Catchers after the bounty, and patrols.
  const helped = (run.data as RunawayData & { helped?: number }).helped !== undefined;
  if (day < d.arrives!) {
    // Seen through by the player (unrest/bounty.ts): no catcher finds them.
    if (helped) return;
    const p = 0.05 + (d.bounty >= 40 ? 0.03 : 0.015) + (crack ? 0.05 : 0);
    if (rng() < p) caught(ctx, run, r, day, crack ? "taken by a patrol on the road" : "taken by catchers after the bounty");
    return;
  }
  const to = realm.settlements[d.refuge]!;
  const refK = to.kingdom ? realm.kingdoms[to.kingdom] : undefined;
  const fromK = realm.kingdoms[d.kingdom];
  if (!refK || refK.laws.slavery) return finish(ctx, run, r, day, "hiding", "the border had moved: hiding in the wilds");
  const law = policyOf(realm, refK.id, `runaways:${d.kingdom}`, day);
  // A named guard of the place stands at the gate and does what the crown's law says (unrest/border.ts).
  guardActs(ctx, to, law as RunawayLaw, r, run.id, day, live);
  if (law === "shelter") {
    if (live && !live.has(to.id)) return finish(ctx, run, r, day, "hiding", `${to.name} was out of reach`);
    moveRows(ctx, [r], from, to, day);
    store.people.update(r.id, { cls: "commoner", master: null, master_id: null, job: "labourer", away: null, renown: Math.max(-100, Math.min(100, (r.renown ?? 0) + 10)), origin: JSON.stringify({ site: from.id, day, why: "ran from slavery" }) });
    if (fromK) {
      refK.opinion[fromK.id] = Math.max(-100, (refK.opinion[fromK.id] ?? 0) - 1);
      fromK.opinion[refK.id] = Math.max(-100, (fromK.opinion[refK.id] ?? 0) - 3);
    }
    if (fromK) clauseBroken(realm, refK, fromK, day);
    realmNews(realm, day, to.id, "escape", `${r.name}, a slave who ran from ${from.name}, was given shelter in ${to.name}: ${refK.name} will not send them back.`, 4, [to.name, from.name], { why: `${refK.name} shelters runaways from ${fromK?.name ?? "abroad"}` });
    return finish(ctx, run, r, day, "sheltered", `${refK.name} shelters runaways from ${fromK?.name ?? "abroad"}`);
  }
  if (law === "return" && helped) return finish(ctx, run, r, day, "hiding", `brought over the border by night past ${refK.name}'s guards`);
  if (law === "return") {
    // Handed back at the border for coin; the free kingdom's own commoners think the worse of their crown.
    if (fromK && realm.factions[fromK.crown] && realm.factions[refK.crown]) transfer(realm, `f:${fromK.crown}`, `f:${refK.crown}`, 40, "a runaway handed back", undefined, day);
    if (fromK) {
      refK.opinion[fromK.id] = Math.min(100, (refK.opinion[fromK.id] ?? 0) + 2);
      fromK.opinion[refK.id] = Math.min(100, (fromK.opinion[refK.id] ?? 0) + 4);
    }
    const resent: string[] = [];
    if (refK.ruler && (!live || live.has(to.id))) {
      for (const c of (store.people.loadSite(to.id, "full") as PersonRow[]).filter((x) => x.death === null && x.cls === "commoner" && x.job !== "child" && !x.away).sort((a, b) => a.id.localeCompare(b.id))) {
        if (resent.length >= 6) break;
        if (unitFor(realm.seed, "resent-return", c.id, run.id) >= 0.35) continue;
        if (config.chatter && addGrievance(store, { who: c.id, against: refK.ruler, cause: `return:${run.id}`, weight: 0.3, day })) resent.push(c.id);
      }
    }
    realmNews(realm, day, to.id, "escape", `${r.name}, a slave who ran from ${from.name}, was handed back at ${to.name} for a reward, and taken home in chains.`, 4, [to.name, from.name], { why: `${refK.name} sends runaways back for a reward${resent.length > 0 ? `; ${resent.length} of ${to.name}'s people resent it` : ""}` });
    return caught(ctx, run, r, day, `handed back at ${to.name} for a reward`, "returned", { resent });
  }
  finish(ctx, run, r, day, "hiding", `${refK.name} would neither help nor hunt them: hiding in the wilds by ${to.name}`);
}

function finish(ctx: LifeCtx, run: Runaway, r: PersonRow, day: number, how: NonNullable<RunawayData["end"]>["how"], why: string, extra: Record<string, unknown> = {}): void {
  ctx.store.records.end(run.id, day, how, { ...run.data, end: { day, how, why }, ...extra });
  void r;
}

/** Caught on the road or handed back: home, punished by the law for running; the slaves there hear of it. */
function caught(ctx: LifeCtx, run: Runaway, r: PersonRow, day: number, why: string, how: "caught" | "returned" = "caught", extra: Record<string, unknown> = {}): void {
  const { realm, store } = ctx;
  store.people.update(r.id, { away: null });
  const home = realm.settlements[run.data.from];
  const rng = seededRng(Math.floor(unitFor(realm.seed, "runaway-sentence", run.id, day) * 2 ** 31));
  const row = store.people.get(r.id)!;
  sentencePerson(realm, store, row, "runaway", run.data.from, day, rng, []);
  const ev = recordLifeEvent(realm, store, { kind: "captured", actor: r.id, ...(run.data.master ? { target: run.data.master } : {}), site: run.data.from, day, details: `${r.name} was brought back to ${home?.name ?? "their master"} after running.`, importance: 4, key: `${run.id}:back`, why });
  // A grievance is chatter (N37): only when it is on, and it points at the event so revenge can name the wrong.
  if (run.data.master && config.chatter) addGrievance(store, { who: r.id, against: run.data.master, cause: eventRef(ev.id), weight: 0.4, day });
  if (home) {
    const mood = (home.mood ??= {}) as Record<string, number>;
    mood.fear = Math.min(100, (mood.fear ?? 0) + 5);
  }
  finish(ctx, run, r, day, how, why, extra);
}

/** A runaway taken by someone else (the player with the bounty): home and punished, as a catcher's catch. */
export function caughtBy(ctx: LifeCtx, runId: string, day: number, why: string): void {
  const run = ctx.store.records.get<RunawayData>(runId);
  const r = run?.a ? ctx.store.people.get(run.a) : null;
  if (run && alive(r)) caught(ctx, run, r, day, why);
}

/** A runaway who got away, with a name and a grudge, founds a liberation group (one per slave kingdom at a time). */
function foundGroups(ctx: LifeCtx, day: number, live?: ReadonlySet<string>): void {
  const { realm, store } = ctx;
  const groups = store.records.open<LiberationData>("liberation");
  const done = store.records.list<RunawayData>("runaway", (x) => (x.status === "sheltered" || x.status === "hiding") && day - (x.ended ?? day) <= config.daysPerYear).sort((a, b) => a.id.localeCompare(b.id));
  for (const run of done) {
    if (groups.some((g) => g.data.against === run.data.kingdom)) continue;
    const r = store.people.get(run.a!);
    if (!alive(r) || r.figure) continue;
    const grudge = run.data.master ? hateOn(store, r.id, run.data.master, day) : 0;
    if ((r.renown ?? 0) < 10 || grudge < 0.15) continue;
    const t = traitsOfRow(r);
    if (unitFor(realm.seed, "liberation", r.id, day) > 0.2 + 0.5 * t.bravery * Math.min(1, grudge)) continue;
    const near = run.status === "sheltered" ? r.site : (run.data.end ? run.data.refuge : undefined) ?? r.site;
    const seat = realm.settlements[near];
    if (!seat || (live && !live.has(seat.id))) continue;
    g0(ctx, run, r, seat, day);
    break;
  }
}

function g0(ctx: LifeCtx, run: Runaway, r: PersonRow, seat: Settlement, day: number): Liberation {
  const { realm, store } = ctx;
  const fromK = realm.kingdoms[run.data.kingdom]!;
  const fig = riseRow(ctx, r, seat.id, day, `ran from slavery in ${realm.settlements[run.data.from]?.name ?? fromK.name}`);
  const rng = seededRng(Math.floor(unitFor(realm.seed, "lib-name", r.id, day) * 2 ** 31));
  const fac = foundFaction(realm, rng, { kind: "rebels", founder: fig, seat: seat.id, creed: `freedom for the slaves of ${fromK.name}`, why: `${r.name} ran from slavery and means to free the rest` }, day);
  store.people.update(r.id, { faction: fac.id, away: null });
  // Whom it fights: the slave kingdom, not the crown that gave it refuge (realm/diplomacy.ts reads this before a crown moves to crush rebels).
  const soc = (realm.society ??= {}) as { liberators?: Record<string, string> };
  (soc.liberators ??= {})[fac.id] = fromK.id;
  // A hidden camp in the wilds near the border (one source for its place: this record).
  const ang = unitFor(realm.seed, "camp", fac.id) * Math.PI * 2;
  const camp = { near: seat.id, x: Math.round(seat.pos.x + Math.cos(ang) * 25), y: Math.round(seat.pos.y + Math.sin(ang) * 25) };
  const g: Liberation = { id: `lib:${fac.id}`, kind: "liberation", site: seat.id, a: r.id, b: fromK.id, since: day, status: "open", ended: null, data: { faction: fac.id, leader: r.id, against: fromK.id, camp, members: [r.id], raids: [] } };
  store.records.put(g);
  tally(realm, "liberation_groups");
  return g;
}

/** Exported for scenarios: found a liberation group from a runaway who got away. */
export function foundLiberation(ctx: LifeCtx, runId: string, day: number): Liberation | null {
  const run = ctx.store.records.get<RunawayData>(runId);
  const r = run?.a ? ctx.store.people.get(run.a) : null;
  if (!run || !alive(r)) return null;
  const seat = ctx.realm.settlements[r.site];
  return seat ? g0(ctx, run, r, seat, day) : null;
}

/** A raid on the nearest slave place of the kingdom they fight: the guards on watch against the group; won, slaves freed who join. */
export function raidDay(ctx: LifeCtx, g: Liberation, day: number, live?: ReadonlySet<string>): Liberation["data"]["raids"][number] | null {
  const { realm, store } = ctx;
  const d = g.data;
  const fac = realm.factions[d.faction];
  const camp = realm.settlements[d.camp.near];
  if (!fac || fac.dissolved !== undefined || !camp) return void store.records.end(g.id, day, "dissolved"), null;
  d.members = d.members.filter((m) => alive(store.people.get(m)));
  if (d.members.length === 0) return void store.records.end(g.id, day, "dissolved"), null;
  // A raid when strong enough to try: the first at once, later ones as the group grows.
  const targets = Object.values(realm.settlements)
    .filter((s) => s.kingdom === d.against && !s.way && !s.abandoned && !s.fallen && (!live || live.has(s.id)))
    .map((s) => ({ s, slaves: (store.people.loadSite(s.id, "full") as PersonRow[]).filter((x) => x.death === null && x.cls === "slave" && !x.away && x.job !== "child") }))
    .filter((x) => x.slaves.length > 0)
    .sort((a, b) => distance(camp, a.s) - distance(camp, b.s) || a.s.id.localeCompare(b.s.id));
  const t = targets[0];
  if (!t) return null;
  const rng = streamFor(realm.seed, "lib-raid", g.id, day);
  const guards = (store.people.loadSite(t.s.id, "full") as PersonRow[]).filter((x) => x.death === null && x.job === "guard" && !x.away).length;
  const strength = 2 + d.members.length;
  // At night only some of the watch are about.
  const force = Math.max(1, Math.round(guards * 0.25));
  const won = rng() < Math.max(0.15, Math.min(0.85, strength / (strength + force)));
  const freed: string[] = [];
  const lead = store.people.get(d.leader);
  if (won) {
    const pool = [...t.slaves].sort((a, b) => a.id.localeCompare(b.id));
    const n = Math.min(pool.length, 2 + Math.floor(rng() * 4));
    const chosen: PersonRow[] = [];
    for (let i = 0; i < n; i++) chosen.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
    moveRows(ctx, chosen, t.s, camp, day);
    for (const r of chosen) {
      store.people.update(r.id, { cls: "commoner", master: null, master_id: null, job: "labourer", faction: d.faction, origin: JSON.stringify({ site: t.s.id, day, why: "freed by a raid" }) });
      freed.push(r.id);
    }
    d.members.push(...freed);
    d.members.sort();
  } else {
    const fallen = d.members.filter((m) => m !== d.leader).slice(0, 1);
    for (const m of fallen) killPerson(realm, store, m, { cause: "raid", day, note: `fell raiding ${t.s.name}` });
  }
  const newsId = realmNews(
    realm,
    day,
    t.s.id,
    "liberation",
    won ? `Runaways led by ${lead?.name ?? "a runaway"} raided ${t.s.name} by night and freed ${freed.length} slaves.` : `Runaways led by ${lead?.name ?? "a runaway"} raided ${t.s.name} and were driven off.`,
    won ? 6 : 4,
    [t.s.name, ...(lead ? [lead.name] : [])],
    { why: fac.creed },
  );
  // The leader's name grows with each raid (N59: a liberation leader can rise to a talking NPC with their own history).
  const fig = lead?.figure ? realm.figures[lead.figure] : undefined;
  if (fig?.alive) {
    if (won) addRenown(fig, 3);
    addDeed(fig, won ? `freed ${freed.length} slaves in ${t.s.name}` : `was driven off from ${t.s.name}`);
  }
  const raid = { day, at: t.s.id, won, freed, news: newsId };
  d.raids.push(raid);
  // Strong enough, the group does not only raid: it takes the place (below).
  if (won) takeSettlement(ctx, g, t.s, t.slaves, day);
  if (lead) recordLifeEvent(realm, store, { kind: "freed", actor: lead.id, site: t.s.id, day, details: raid.won ? `${lead.name}'s runaways freed ${freed.length} slaves in ${t.s.name}.` : `${lead.name}'s runaways were driven off from ${t.s.name}.`, importance: 6, key: `${g.id}:raid:${day}`, why: fac.creed });
  store.records.patch<LiberationData>(g.id, { data: d });
  tally(realm, won ? "liberation_raids_won" : "liberation_raids_lost");
  return raid;
}

/** Members and won raids a group needs before it tries to hold a place. */
export const TAKE_MEMBERS = knob("unrest.take_members", 10, [0, 40], "Members and won raids a group needs before it tries to hold a place.", { int: true });
export const TAKE_WINS = knob("unrest.take_wins", 2, [0, 8], "TAKE_WINS in game/unrest/runaways.ts", { int: true });

/**
 * A liberation group taking a settlement (N59). Strong enough (ten or more, two raids won, at least twice the watch's number) and with no
 * place yet held, it frees every slave of a small place of the kingdom it fights (a hamlet or village, not the crown's seat) and holds it: the
 * place is set free of the kingdom and its liege (`freeSince`, the crown's opinion of it sinks), the group's faction makes it its seat, the
 * leader is its lord, and the crown moves to take it back (realm/diplomacy.ts keeps the war for a free place; one is declared at once here).
 * A place the crown has retaken is noted on the group's record, and the group may try another.
 */
export function takeSettlement(ctx: LifeCtx, g: Liberation, s: Settlement, slaves: PersonRow[], day: number): boolean {
  const { realm, store } = ctx;
  const d = g.data;
  const held = d.held ? realm.settlements[d.held.site] : undefined;
  if (d.held && held && held.kingdom === null && held.freeSince !== undefined && !held.fallen && !held.abandoned) return false;
  if (d.held) {
    d.held.lost = day;
    delete d.held;
  }
  const fac = realm.factions[d.faction];
  const crown = realm.kingdoms[d.against];
  if (!fac || fac.dissolved !== undefined || !crown || crown.fallen) return false;
  if (d.members.length < TAKE_MEMBERS() || d.raids.filter((r) => r.won).length < TAKE_WINS()) return false;
  if (s.kingdom !== d.against || (s.kind !== "hamlet" && s.kind !== "village") || s.id === crown.capital || s.freeSince !== undefined) return false;
  const guards = (store.people.loadSite(s.id, "full") as PersonRow[]).filter((x) => x.death === null && x.job === "guard" && !x.away).length;
  if (d.members.length < guards * 2) return false;
  // Everyone enslaved in the place is freed and joins the group.
  const freed: string[] = [];
  for (const r of slaves) {
    if (store.people.get(r.id)?.cls !== "slave") continue;
    store.people.update(r.id, { cls: "commoner", master: null, master_id: null, job: "labourer", faction: d.faction, origin: JSON.stringify({ site: s.id, day, why: "freed when the group took the place" }) });
    freed.push(r.id);
  }
  d.members = [...new Set([...d.members, ...freed])].sort();
  const lead = store.people.get(d.leader);
  const fig = lead?.figure ? realm.figures[lead.figure] : undefined;
  s.kingdom = null;
  s.liege = null;
  s.freeSince = day;
  crown.opinion[`free:${s.id}`] = -60;
  fac.seat = s.id;
  if (fig?.alive) {
    s.leader = fig.id;
    fig.home = s.id;
    fig.role = "lord";
    fig.superior = null;
    addRenown(fig, 8);
    addDeed(fig, `took ${s.name} from ${crown.name} and held it`);
  }
  d.held = { site: s.id, day, freed: freed.length };
  tally(realm, "liberation_holds");
  realmNews(realm, day, s.id, "liberation", `Runaways led by ${lead?.name ?? "a runaway"} have taken ${s.name} from ${crown.name}: ${freed.length} slaves are free there, and the place is held against the crown.`, 8, [s.name, crown.name, ...(lead ? [lead.name] : [])], { why: fac.creed });
  if (lead) recordLifeEvent(realm, store, { kind: "freed", actor: lead.id, site: s.id, day, details: `${lead.name}'s runaways took ${s.name} and freed ${freed.length} slaves there.`, importance: 8, key: `${g.id}:took:${s.id}`, why: fac.creed });
  if (!warOf(realm, `s:${s.id}`) && !warOf(realm, `k:${crown.id}`)) {
    declareWar(realm, [`k:${crown.id}`], [`s:${s.id}`], day, `${s.name} was taken by runaways`);
    // A crown taking back its own town is a rising put down, not a war between crowns: N78's wars-bounded leaves it out.
    tally(realm, "wars_retake");
  }
  return true;
}

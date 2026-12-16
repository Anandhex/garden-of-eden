import { homeDistrict, type SocialClass } from "@garden-of-eden/shared";
import { knob } from "../../catalog/tuning.js";
import { siteMap } from "../../web/sites.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { speciesOf } from "../../world/species.js";
import { streamFor, type Rng } from "../dice.js";
import { FAMINE } from "../realm/economy.js";
import { campAt, gateShut, refugeesIn } from "../commons/refugees.js";
import { distance, neighbours } from "../realm/generate.js";
import { crowding, PER_HOUSE } from "../realm/houses.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { recordLifeEvent } from "./events.js";
import { LIVES } from "./rates.js";
import { perDay } from "../weather.js";
import { ageFrom } from "./rules.js";
import type { LifeCtx } from "./step.js";
import { sendArrival } from "../realm/arrivals.js";
import { outlookOf } from "./outlook.js";
import { WALK_PACE, type Journey, type Traveller } from "@garden-of-eden/shared";
import { roadDataOf } from "../road/generateRoads.js";
import { departureOn, launch } from "../road/journeys.js";
import { shortest } from "../road/paths.js";
import { refugeFor, SQUAT_CHANCE, SQUAT_MOST } from "../realm/abandon.js";

/**
 * People moving between places (N25). Decided once a day for the whole realm, by household, before
 * anyone's own step, and applied to both places' rows at once: so a place's own days never depend on
 * order, and a lazily-stepped place is simply brought up to date before it gives or takes anyone
 * (`ensureCurrent`). A household is a couple and their children under age, or one grown person; only the
 * free classes go (serfs are bound to the land, slaves to their masters, the gentry and above have
 * their manors), and they go together.
 */
/**
 * Shares of a place's people who move, stated over a year of such days and taken a day at a time (`perDay`), so the
 * length of the year doesn't change how many leave: frightened or starving (a household at a time), drawn by a better
 * place (per 15 points of prosperity it has over this one), or pushed out of a packed one.
 */
export const FLEEING_SHARE = knob("migration.fleeing_share", 0.144, [0, 1], "Share of a place's people who flee, frightened or starving, over a year of such days.");
export const BETTER_SHARE = knob("migration.better_share", 0.036, [0, 1], "Share of a place's people drawn over a year to a better place, per 15 points of prosperity it has over theirs.");
export const PACKED_SHARE = knob("migration.packed_share", 0.096, [0, 1], "Share of a packed place's people pushed out over a year.");

const FREE = new Set(["commoner", "artisan", "merchant"]);

const roundBy = (rng: Rng, n: number): number => {
  const f = Math.floor(n);
  return f + (rng() < n - f ? 1 : 0);
};

export interface Household {
  key: string;
  members: PersonRow[];
}

/** The living of a place grouped into households. `everyone`: an emptying place sends all of them, whatever their class. */
export function householdsOf(rows: PersonRow[], day: number, everyone: boolean): Household[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const homeOf = new Map<string, string>(); // member -> household key
  const groups = new Map<string, PersonRow[]>();
  const add = (key: string, r: PersonRow) => {
    homeOf.set(r.id, key);
    let g = groups.get(key);
    if (!g) groups.set(key, (g = []));
    g.push(r);
  };
  for (const r of rows) {
    const grown = ageFrom(r.born_day, day) >= speciesOf(r.species).adultAge;
    if (!grown) continue;
    // A couple is one household, under whichever of them has the smaller id.
    add(r.spouse && byId.has(r.spouse) ? (r.id < r.spouse ? r.id : r.spouse) : r.id, r);
  }
  for (const r of rows) {
    const grown = ageFrom(r.born_day, day) >= speciesOf(r.species).adultAge;
    if (grown) continue;
    const parent = [r.mother, r.father].filter((p): p is string => !!p && homeOf.has(p))[0];
    // An orphan goes only with everyone else, alone.
    if (parent) add(homeOf.get(parent)!, r);
    else if (everyone) add(r.id, r);
  }
  return [...groups]
    .filter(([, members]) => (everyone || members.every((m) => FREE.has(m.cls))) && members.some((m) => ageFrom(m.born_day, day) >= speciesOf(m.species).adultAge || everyone))
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([key, members]) => ({ key, members }));
}

/** The house in a place with the fewest people in it (ties: the lowest). */
function roomiestHome(occupancy: Map<number, number>): number {
  let best: number | null = null;
  for (const [home, n] of [...occupancy].sort((a, b) => a[0] - b[0])) if (best === null || n < occupancy.get(best)!) best = home;
  return best ?? 0;
}

/**
 * Households set out from one place for another until about `count` people have gone (N26 Part E). They are marked `away` and
 * walk the road for the days it takes, still their old place's people (and counted there); on the day they arrive
 * (`arriveHouseholds`) the move is applied to both places. If no road joins the places, or the roads are full, the
 * move is made at once, as it always was. Both places must be current (see `ensureCurrent`). Returns how many people set out.
 */
export function departHouseholds(ctx: LifeCtx, from: Settlement, to: Settlement, count: number, rng: Rng, day: number, opts: { everyone?: boolean; only?: ReadonlySet<string>; purpose?: string; onlyHouse?: (h: Household) => boolean } = {}): number {
  const { realm, store } = ctx;
  const people = store.people;
  // Captives don't leave with the rest (N26I): they're held.
  const homes = householdsOf((people.loadSite(from.id, "full") as PersonRow[]).filter((r) => r.away === null && !r.captive && (!opts.only || opts.only.has(r.id))), day, !!opts.everyone).filter((h) => !opts.onlyHouse || opts.onlyHouse(h));
  if (homes.length === 0) return 0;
  // Who goes: households in an order of the day's dice, while the count isn't reached.
  // A household with someone who has come to want to leave (a review's outcome, N25b) goes before the others: the same one die each, the order shifts.
  const wantsOut = (h: Household) => h.members.some((m) => outlookOf(m).goal?.kind === "move");
  const ordered = homes.map((h) => ({ h, k: rng() - (wantsOut(h) ? 0.6 : 0) })).sort((a, b) => a.k - b.k || (a.h.key < b.h.key ? -1 : 1)).map((x) => x.h);
  const data = roadDataOf(realm);
  const way = shortest(data, from.id, to.id);
  const kind = opts.everyone || from.food < FAMINE() ? "refugees" : "migrants";
  let moved = 0;
  for (const h of ordered) {
    if (!opts.everyone && moved >= count) break;
    if (!opts.everyone && moved + h.members.length > count + 2) continue;
    const members = h.members.sort((a, b) => (a.id < b.id ? -1 : 1));
    const head = members.find((m) => ageFrom(m.born_day, day) >= speciesOf(m.species).adultAge) ?? members[0]!;
    const party: Traveller[] = members.map((m) => ({ person: m.id, name: m.name, role: ageFrom(m.born_day, day) < speciesOf(m.species).adultAge ? "child" : m.job, gender: m.gender === "female" ? ("female" as const) : ("male" as const) }));
    const j = way ? launch(realm, data, { kind, party, path: way, depart: departureOn(day, rng()), pace: WALK_PACE * 0.8, move: { from: from.id, to: to.id, everyone: !!opts.everyone }, purpose: opts.purpose ?? `leaving ${from.name} for ${to.name}` }, people) : null;
    if (!j) applyMove(ctx, members, from, to, day, !!opts.everyone);
    moved += members.length;
    recordLifeEvent(realm, store, {
      kind: "migration",
      actor: head.id,
      target: to.id,
      site: from.id,
      day,
      details: `${head.name}${members.length > 1 ? ` and ${members.length - 1} of their household` : ""} left ${from.name} for ${to.name}`,
      importance: Math.min(5, 1 + members.length),
    });
  }
  return moved;
}

/** The household's move, applied to the rows of both places: they live in `to` from today, in a free house, and take part in today's step there. */
/** Move people to another place now (a runaway sheltered, slaves freed by a raid: N59): a house there, a place in its roster. */
export function moveRows(ctx: LifeCtx, members: PersonRow[], from: Settlement, to: Settlement, day: number): void {
  applyMove(ctx, members, from, to, day, false);
  from.population = ctx.store.people.livingCount(from.id);
  to.population = ctx.store.people.livingCount(to.id);
}

function applyMove(ctx: LifeCtx, members: PersonRow[], from: Settlement, to: Settlement, day: number, everyone: boolean): void {
  const { realm, store } = ctx;
  const people = store.people;
  void from;
  void everyone;
  const occupancy = new Map<number, number>();
  for (const r of people.loadSite(to.id, "full") as PersonRow[]) if (r.home !== null) occupancy.set(r.home, (occupancy.get(r.home) ?? 0) + 1);
  const seq = people.seq(to.id);
  let nextN = seq.next_n;
  // A house in the district their class and trade put them in (N26H decision 4), the emptiest there.
  const head = [...members].sort((a, b) => a.born_day - b.born_day)[0];
  const map = siteMap(to, "village", realm);
  const dlist = map.districts.map((r) => r.district);
  const want = head && dlist.length > 0 ? `d:${homeDistrict(dlist, head.cls as SocialClass, head.job)}` : null;
  const houses = map.buildings.map((b, i) => ({ b, i })).filter((x) => x.b.kind === "house");
  const inDistrict = houses.filter((x) => x.b.district === want);
  // Failing a house there, any house outside the closed quarters (the high-born may take one inside).
  const high = head ? ["gentry", "noble", "royal"].includes(head.cls) : false;
  const open = houses.filter((x) => high || !["d:noble", "d:palace", "d:castle"].includes(x.b.district ?? ""));
  const pool = (inDistrict.length > 0 ? inDistrict : open.length > 0 ? open : houses).map((x) => x.i);
  const home = pool.length > 0 ? pool.reduce((best, i) => ((occupancy.get(i) ?? 0) < (occupancy.get(best) ?? 0) ? i : best), pool[0]!) : roomiestHome(occupancy);
  for (const m0 of members) {
    const m = people.get(m0.id) ?? m0;
    if (m.death !== null) continue;
    const servant = m.cls === "commoner" && m.master_id !== null;
    people.update(m.id, {
      site: to.id,
      n: nextN++,
      home,
      away: null,
      // The doors of the old place's map mean nothing in the new one.
      work: m.work && m.work.startsWith("front:") ? "streets" : m.work,
      ...(servant ? { master: null, master_id: null, job: "labourer" } : {}),
      // They were stepped at home through yesterday: they take part in today's step where they are now.
      stepped_day: day - 1,
      // What they wanted was to go; they have gone.
      ...(outlookOf(m).goal?.kind === "move" ? { outlook: JSON.stringify({ ...outlookOf(m), goal: undefined }) } : {}),
    });
    occupancy.set(home, (occupancy.get(home) ?? 0) + 1);
  }
  people.setSeq(to.id, { next_n: nextN });
}

/**
 * Households (or workers who found a place) arrive: the move is applied to both places' rows, which are brought up to date first.
 * Called on the day after their journey ended (road/day.ts). Returns how many people arrived.
 */
export function arriveHouseholds(ctx: LifeCtx, j: Journey, day: number, ensureCurrent: Catcher): number {
  const { realm, store } = ctx;
  const mv = j.move;
  const from = mv && realm.settlements[mv.from];
  const to = mv && realm.settlements[mv.to];
  if (!mv || !from || !to) return 0;
  const rows = j.party.map((t) => store.people.get(t.person)).filter((r): r is PersonRow => !!r && r.death === null);
  if (rows.length === 0) return 0;
  ensureCurrent(from.id, day - 1);
  ensureCurrent(to.id, day - 1);
  applyMove(ctx, rows, from, to, day, mv.everyone);
  from.population = store.people.livingCount(from.id);
  to.population = store.people.livingCount(to.id);
  tally(realm, "migrants", rows.length);
  // Settlers walking out to found a hamlet (N63) go to a new place that is poorer than the one they leave, on purpose: they are not the
  // migration N26's migration-follows-need judges.
  if (to.founded?.from === from.id) tally(realm, "settlers_arrived", rows.length);
  // Burned-out households (N62) went because of a fire, not for a better place: the migration bound doesn't judge them.
  else if (j.purpose.startsWith("burned out")) tally(realm, "fire_migrants_arrived", rows.length);
  // Nor those who left for a reason of their own (N98): fleeing debts or a feud, getting away from it all, or eloping go where they can, not where it is better.
  else if (/^eloping |to escape their debts|away from a feud|away from it all/.test(j.purpose)) tally(realm, "reason_migrants_arrived", rows.length);
  // A place given up or overrun is worse than anywhere still standing, whatever its last harvest and trade were (its numbers are stale).
  else {
    const up = from.abandoned || from.fallen || to.prosperity + to.food >= from.prosperity + from.food;
    tally(realm, up ? "migrants_up" : "migrants_down", rows.length);
    // Why those who went to a worse place went (the bound names it): the journey's kind and the first words of its purpose, names left out.
    if (!up) tally(realm, `migrants_down:${j.kind}:${j.purpose.split(" ").filter((w) => !/^[A-Z]/.test(w)).slice(0, 4).join(" ").replace(/[^a-z ]/gi, "")}`, rows.length);
  }
  if (rows.length >= 3) sendArrival(realm, to.id, { day, kind: "refugees", count: Math.min(4, Math.ceil(rows.length / 3)), by: from.name });
  // Taken in through an open gate (N104 V4).
  if (j.kind === "refugees") refugeesIn(realm, to.id, from.id, rows.length, day);
  return rows.length;
}

/**
 * The last people of a place given up set out for `to`, remembering where they came from (so they may go back if it is taken up
 * again: realm/fall.ts `resettle`). The first time, an old household may stay on as squatters (realm/abandon.ts); they are left be.
 */
function leaveLapsed(ctx: LifeCtx, s: Settlement, to: Settlement, rng: Rng, day: number, live: ReadonlySet<string>): number {
  const people = ctx.store.people;
  const rows = (people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.death === null && r.away === null && !r.captive);
  const l = s.lapsed;
  if (l && l.squatters === undefined) {
    l.squatters = [];
    const old = householdsOf(rows, day, true).filter((h) => h.members.length <= SQUAT_MOST() && h.members.some((m) => ageFrom(m.born_day, day) >= 45));
    if (!s.fallen && old.length > 0 && rng() < SQUAT_CHANCE()) {
      const h = old[Math.floor(rng() * old.length)]!;
      l.squatters = h.members.map((m) => m.id);
      tally(ctx.realm, "squatters", h.members.length);
      realmNews(ctx.realm, day, s.id, "squatters", `${h.members[0]!.name}'s household will not leave ${s.name}: they stay on in the empty place.`, 3, [s.name, h.members[0]!.name]);
    }
  }
  const stay = new Set(l?.squatters ?? []);
  const going = rows.filter((r) => !stay.has(r.id) && !(r.mother && stay.has(r.mother)) && !(r.father && stay.has(r.father)));
  if (going.length === 0) return 0;
  // Each household goes its own way: most settle where they are taken in; some hope to go back and rebuild one day (realm/fall.ts
  // `resettle`); some young ones make for the best place within reach rather than the nearest.
  const better = betterThan(ctx.realm, s, to, live);
  let moved = 0;
  for (const h of householdsOf(going, day, true)) {
    const head = h.members.find((m) => ageFrom(m.born_day, day) >= speciesOf(m.species).adultAge) ?? h.members[0]!;
    const age = ageFrom(head.born_day, day);
    const roll = rng();
    const hope = age < 55 && roll < LEAVERS.hope;
    const dest = !hope && better && age < 40 && roll < LEAVERS.hope + LEAVERS.better ? better : to;
    for (const r of h.members) people.update(r.id, { origin: JSON.stringify({ site: s.id, day, why: "left", ...(hope ? { hope: true } : {}) }) });
    moved += departHouseholds(ctx, s, dest, Infinity, rng, day, { everyone: true, only: new Set(h.members.map((m) => m.id)) });
  }
  return moved;
}

/** How the households leaving a place given up split: hoping to go back one day, or making for a better place than the nearest. */
export const LEAVERS = { hope: 0.3, better: 0.25 };

/** The best place within reach of one given up, if it is clearly better than the nearest (`to`). */
function betterThan(realm: Realm, s: Settlement, to: Settlement, live: ReadonlySet<string>): Settlement | undefined {
  const reach = Math.max(1, distance(realm, s.id, to.id)) * 2.5;
  return Object.values(realm.settlements)
    .filter((x) => live.has(x.id) && !x.abandoned && !x.fallen && !x.way && x.id !== to.id && distance(realm, s.id, x.id) <= reach && x.prosperity >= to.prosperity + 10 && x.food > 30)
    .sort((a, b) => b.prosperity - a.prosperity || (a.id < b.id ? -1 : 1))[0];
}

/** Squatters give up (realm/abandon.ts): everyone left at the place goes. */
export function squattersLeave(ctx: LifeCtx, s: Settlement, to: Settlement, day: number): number {
  const rng = streamFor(ctx.realm.seed, "squatters", s.id, day);
  const moved = departHouseholds(ctx, s, to, Infinity, rng, day, { everyone: true });
  s.population = ctx.store.people.livingCount(s.id);
  return moved;
}

/** Bring a place's people up to `day` (a lazy place, before it gives or takes anyone). */
export type Catcher = (site: string, toDay: number) => void;

/**
 * The day's moves, in code (the old `migrate` in realm/economy.ts, for people): a place short of food or
 * lately raided sends people to its best neighbour; so does a crowded one; a poor place loses a few to a
 * much richer one; an abandoned one sends everyone. `live`: only these places have people to move.
 */
export function migrationDay(ctx: LifeCtx, day: number, live: ReadonlySet<string>, ensureCurrent: Catcher): number {
  const { realm, store } = ctx;
  const people = store.people;
  let total = 0;
  const sites = Object.values(realm.settlements).filter((s) => live.has(s.id)).sort((a, b) => a.id.localeCompare(b.id));
  for (const s of sites) {
    const rng = streamFor(realm.seed, "migrate", s.id, day);
    const near = neighbours(realm, s.id).filter((n) => live.has(n.id)).sort((a, b) => b.prosperity - a.prosperity || a.id.localeCompare(b.id));
    if (s.abandoned) {
      if (people.livingCount(s.id) === 0) continue;
      // The nearest place that will have them, even from an inn on the road, which has no roads of its own (realm/abandon.ts).
      const to = refugeFor(realm, s, (x) => live.has(x.id));
      if (!to) continue;
      ensureCurrent(s.id, day - 1);
      ensureCurrent(to.id, day - 1);
      const moved = leaveLapsed(ctx, s, to, rng, day, live);
      total += moved;
      s.population = people.livingCount(s.id);
      to.population = people.livingCount(to.id);
      continue;
    }
    if (people.livingCount(s.id) < 10) continue;
    const fleeing = s.food < FAMINE() || (s.lastRaided !== undefined && day - s.lastRaided <= 2);
    const packed = crowding(s) > LIVES.crowded;
    // A small place only empties out when it has to.
    if (!fleeing && !packed && s.population < 30) continue;
    const better = near.filter((n) => n.prosperity - s.prosperity > 15 && n.food > 30)[0];
    const roomy = packed ? near.filter((n) => crowding(n) < crowding(s) * 0.8 && n.food > FAMINE())[0] : undefined;
    let to = better ?? roomy ?? (fleeing ? near[0] : undefined);
    if (!to) continue;
    let share = fleeing ? perDay(FLEEING_SHARE()) : better ? perDay(BETTER_SHARE()) * ((to.prosperity - s.prosperity) / 15) : 0;
    if (packed) share = Math.max(share, perDay(PACKED_SHARE()));
    const moving = Math.min(people.livingCount(s.id) - 5, roundBy(rng, people.livingCount(s.id) * share));
    if (moving <= 0) continue;
    // A gate shut to refugees (N104 V4): those fleeing go to a neighbour whose gate is open, or, with none, camp outside the walls and stay.
    if (fleeing && gateShut(realm, to.id)) {
      const from = to;
      // Only somewhere better than staying: a place no better than home, they camp at the shut gate instead (a fallen or abandoned home is worse than anywhere).
      const better = (n: Settlement) => s.abandoned || s.fallen || n.prosperity + n.food >= s.prosperity + s.food;
      const alt = near.find((n) => n.id !== from.id && !gateShut(realm, n.id) && n.food > FAMINE() && better(n));
      if (!alt) {
        campAt(realm, from.id, s.id, moving, day);
        continue;
      }
      to = alt;
    }
    ensureCurrent(s.id, day - 1);
    ensureCurrent(to.id, day - 1);
    const moved = departHouseholds(ctx, s, to, moving, rng, day);
    if (moved <= 0) continue;
    total += moved;
    s.population = people.livingCount(s.id);
    to.population = people.livingCount(to.id);
    if (fleeing && moved >= 5 && rng() < 0.3) realmNews(realm, day, s.id, "refugees", `Folk are leaving ${s.name} for ${to.name}: ${moved} gone of late.`, 3, [s.name, to.name]);
  }
  total += homestead(ctx, day, live, ensureCurrent, sites);
  return total;
}

/** A place this empty has room: homes standing empty draw households from a more crowded neighbour. */
export const ROOMY = knob("people.roomy", 0.85, [0, 1], "A place this empty has room: homes standing empty draw households from a more crowded neighbour.");
/** The neighbour must be at least this crowded to send anyone. */
export const SENDS_AT = knob("people.sends_at", 1.05, [0, 4.2], "The neighbour must be at least this crowded to send anyone.");
/** Share of its empty homes' worth of people that a roomy place draws over a year (a day's part each day). */
export const HOMESTEAD = knob("people.homestead", 0.144, [0, 1], "Share of its empty homes' worth of people that a roomy place draws over a year (a day's part each day).");

/**
 * Settling the empty (N25): a village that has lost people still has its houses, and the next place along
 * the road, bursting at the seams, sends a household or two. Without it every small place would drain into the
 * towns for good, because births alone cannot keep a hamlet's few families going.
 */
function homestead(ctx: LifeCtx, day: number, live: ReadonlySet<string>, ensureCurrent: Catcher, sites: Settlement[]): number {
  const { realm, store } = ctx;
  const people = store.people;
  let total = 0;
  for (const to of sites) {
    if (to.abandoned || to.food < 35 || to.prosperity < 35) continue;
    const gap = ROOMY() - crowding(to);
    if (gap <= 0) continue;
    const from = neighbours(realm, to.id)
      .filter((n) => live.has(n.id) && crowding(n) >= SENDS_AT() && n.food > FAMINE() && people.livingCount(n.id) > 40)
      .sort((a, b) => crowding(b) - crowding(a) || a.id.localeCompare(b.id))[0];
    if (!from) continue;
    const rng = streamFor(realm.seed, "settle", to.id, day);
    const capacity = (to.houses ?? 1) * PER_HOUSE[to.kind];
    const want = roundBy(rng, perDay(HOMESTEAD()) * capacity * (gap / ROOMY()));
    if (want <= 0) continue;
    ensureCurrent(from.id, day - 1);
    ensureCurrent(to.id, day - 1);
    const moved = departHouseholds(ctx, from, to, want, rng, day);
    if (moved <= 0) continue;
    total += moved;
    from.population = people.livingCount(from.id);
    to.population = people.livingCount(to.id);
    tally(realm, "settlers", moved);
  }
  return total;
}

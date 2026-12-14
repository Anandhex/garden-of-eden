import { districtsOf, type District, type DistrictKind } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { policyAt } from "../realm/policy.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { denOf } from "../thieves/guilds.js";
import { careOf, SQUALID } from "../upkeep/model.js";
import { ageOn } from "../realm/who.js";
import { streamFor } from "../dice.js";
import { hire, type HireData } from "./hire.js";

/**
 * The watch keeps named streets (N73 step 2). Every guard of a place has a **beat**: one of its districts (N26H), kept for a week, written
 * on the row as their work (`zone:<district>`), so the crowd walks them there and the same guard is on the same street day after day. The
 * captain of the watch sets the beats once a week (and a guard with none is given one the day they join): every district with any need
 * gets one guard first, then the rest go where the need is most (the gate, the market, the slums and poor end, the lord's seat; more where
 * thieves keep a den or the streets have gone to filth, everywhere more under a crackdown). The barracks keep a reserve. The gates of the
 * closed quarters (town/access.ts `onDuty`) are kept by the guards whose beat is that quarter.
 */

/** How much each kind of district needs the watch: 0 for none. */
export const BEAT_NEED: Record<DistrictKind, number> = {
  green: 1,
  farmsteads: 0,
  street: 2,
  manor: 2,
  market: 3,
  high_street: 2,
  craft: 1,
  temple_close: 1,
  poor_end: 2,
  castle: 3,
  gate: 3,
  noble: 2,
  guild: 1,
  docks: 2,
  barracks: 1,
  slums: 3,
  foreign: 1,
  palace: 3,
  cathedral: 1,
};
const ROUGH: ReadonlySet<DistrictKind> = new Set(["slums", "poor_end", "docks"]);

/** A place's districts, as its map draws them (web/sites.ts reads the same shape). */
export function placeDistricts(realm: Realm, site: string): District[] {
  const s = realm.settlements[site];
  if (!s) return [];
  // A map drawn once keeps its shape (web/sites.ts `mapFrozen`).
  const frozen = s.mapFrozen;
  const seat = frozen ? frozen.seat : s.kind === "capital" || (!!s.leader && ["lord", "ruler"].includes(realm.figures[s.leader]?.role ?? ""));
  return districtsOf({ kind: frozen?.kind ?? s.kind, name: s.name, buildings: frozen?.buildings ?? s.buildings, terrain: s.terrain, seat });
}

/** The district a guard's beat is, from their work, or null. */
export const beatOf = (r: Pick<PersonRow, "work">): string | null => (r.work?.startsWith("zone:d:") ? r.work.slice(5) : null);

/** How much each district of a place needs the watch today. */
export function beatNeeds(realm: Realm, store: Pick<WorldStore, "records">, site: string, day: number): Array<{ d: District; need: number }> {
  const s = realm.settlements[site];
  if (!s) return [];
  const den = denOf(store, site);
  const filthy = careOf(s) < SQUALID();
  const crackdown = policyAt(realm, site, "crackdown", day) === "on";
  // Mustered (N72): the troubled streets (the rough quarters, the gate) need more.
  const mustered = !!s.muster && s.muster.until >= day;
  return placeDistricts(realm, site)
    .map((d) => ({ d, need: BEAT_NEED[d.kind] + (ROUGH.has(d.kind) ? (den ? 2 : 0) + (filthy ? 1 : 0) : 0) + (crackdown && BEAT_NEED[d.kind] > 0 ? 1 : 0) + (mustered && (ROUGH.has(d.kind) || d.kind === "gate") ? 2 : 0) }))
    .filter((x) => x.need > 0);
}

/** The guards of a place who can keep a beat: grown, alive, at home, not a talker. */
export function watchOf(store: WorldStore, site: string, day: number): PersonRow[] {
  const hired = watchmenOf(store, site, day);
  return (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => (r.job === "guard" || hired.has(r.id)) && r.death === null && !r.away && !r.captive && r.persona === null && ageOn(r, day) >= 16).sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Watchmen hired for a muster, still on: their ids. */
export function watchmenOf(store: Pick<WorldStore, "records">, site: string, day: number): Set<string> {
  return new Set(store.records.openAt<HireData>("hire", site, (h) => h.data.role === "watchman" && h.data.until >= day).map((h) => h.a!));
}

/**
 * A muster (N72): the captain hires sellswords and labourers as watchmen for its days, paid from the place's treasury, once. Returns
 * those taken on.
 */
export function musterWatch(realm: Realm, store: WorldStore, site: string, day: number): PersonRow[] {
  const s = realm.settlements[site];
  const m = s?.muster;
  if (!s || !m || m.until < day || m.from > day) return [];
  // Once a muster: whoever was taken on for it (still on or not).
  if (store.records.listAt<HireData>("hire", site, (h) => h.data.role === "watchman" && h.since >= m.from).length > 0) return [];
  const captain = watchOf(store, site, day).find((g) => g.job === "guard");
  if (!captain) return [];
  const pool = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => (r.job === "sellsword" || r.job === "labourer") && r.death === null && !r.away && !r.captive && r.persona === null && !r.faction && ageOn(r, day) >= 18).sort((a, b) => (a.id < b.id ? -1 : 1));
  const taken = hire(realm, store, { employer: captain, inst: `s:${site}`, role: "watchman", pool: [...pool.filter((r) => r.job === "sellsword"), ...pool.filter((r) => r.job !== "sellsword")].slice(0, m.n * 4), n: m.n, days: m.until - day, day, why: m.why, rng: streamFor(realm.seed, "muster-watch", site, day), site });
  if (taken.length > 0) tally(realm, "watchmen_hired", taken.length);
  return taken;
}

/** Is today the captain's day for setting the beats (once a week, on a day of the place's own)? */
export const beatDay = (realm: Realm, site: string, day: number): boolean => (day + Math.floor(unitFor(realm.seed, "beat-day", site) * 7)) % 7 === 0;

/**
 * Set the beats (the captain's week), or give a beat to a guard who has none. Deterministic from the place's rows and conditions: a
 * place worked out later sets the same. Returns the guards whose beat changed.
 */
export function watchDay(realm: Realm, store: WorldStore, site: string, day: number): string[] {
  musterWatch(realm, store, site, day);
  const guards = watchOf(store, site, day);
  if (guards.length === 0) return [];
  const needs = beatNeeds(realm, store, site, day).sort((a, b) => b.need - a.need || a.d.id.localeCompare(b.d.id));
  if (needs.length === 0) return [];
  const known = new Set(needs.map((n) => n.d.id));
  const weekly = beatDay(realm, site, day);
  if (!weekly && guards.every((g) => known.has(beatOf(g) ?? ""))) return [];
  // How many each district gets: one each by need while they last, then the rest by need (largest share first).
  const count = new Map<string, number>(needs.map((n) => [n.d.id, 0]));
  let left = guards.length;
  for (const n of needs) {
    if (left === 0) break;
    count.set(n.d.id, 1);
    left--;
  }
  const total = needs.reduce((t, n) => t + n.need, 0);
  while (left > 0) {
    const pick = needs.map((n) => ({ id: n.d.id, gap: (n.need / total) * guards.length - count.get(n.d.id)! })).sort((a, b) => b.gap - a.gap || a.id.localeCompare(b.id))[0]!;
    count.set(pick.id, count.get(pick.id)! + 1);
    left--;
  }
  // Who goes where: those already on a beat that keeps its places stay (a guard knows their street), the rest are sent where room is.
  const changed: string[] = [];
  const room = new Map(count);
  const unplaced: PersonRow[] = [];
  for (const g of guards) {
    const b = beatOf(g);
    if (b && (room.get(b) ?? 0) > 0 && (!weekly || unitFor(realm.seed, "beat-move", g.id, Math.floor(day / 7)) >= 0.2)) room.set(b, room.get(b)! - 1);
    else unplaced.push(g);
  }
  for (const g of unplaced) {
    const to = [...room].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
    if (!to) break;
    room.set(to, room.get(to)! - 1);
    if (beatOf(g) !== to) {
      // A hired watchman's own work is kept on their hire, for when it ends.
      if (g.job !== "guard" && !beatOf(g)) for (const h of store.records.openAt<HireData>("hire", site, (x) => x.a === g.id && x.data.role === "watchman")) store.records.patch<HireData>(h.id, { data: { ...h.data, prev: g.work ?? "" } });
      store.people.update(g.id, { work: `zone:${to}` });
      changed.push(g.id);
    }
  }
  if (changed.length > 0) tally(realm, "beats_set", changed.length);
  return changed;
}

/** The watch of a place, district by district, for the cards: district → its guards. */
export function beatsOf(realm: Realm, store: WorldStore, site: string, day: number): Array<{ d: District; guards: PersonRow[] }> {
  const guards = watchOf(store, site, day);
  return placeDistricts(realm, site).map((d) => ({ d, guards: guards.filter((g) => beatOf(g) === d.id) }));
}

import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { lazySites } from "../people/live.js";
import { ageFrom } from "../people/rules.js";
import { catchUp } from "../people/world.js";
import type { Realm, Settlement } from "../realm/types.js";
import { speciesOf } from "../../world/species.js";

/**
 * What N82–N90 share (a world that runs itself): every step is the realm's, run once a day from society/day.ts, and each place is looked at
 * on its own day of the week (hashed from its id), so a day's work is a seventh of the realm's. A place's people are read only once it has
 * been worked out to yesterday (a lazy place is brought up first, as the road and the fairs do), so what is read is the same whether the
 * place ran daily or was caught up (N25.9). Every roll is hashed from the seed and what it is about, so no step moves another's dice.
 */

/** The day of the week (0..6) a place is looked at. */
export const weekdayOf = (site: string): number => Math.floor(unitFor(0, "liveness-week", site) * 7);

/** Is this place looked at today? */
export const dueToday = (site: string, day: number): boolean => day % 7 === weekdayOf(site);

/** A stream of the realm's dice for one thing on one day. */
export const diceFor = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "liveness", ...keys);

export const ageOf = (r: Pick<PersonRow, "born_day">, day: number): number => ageFrom(r.born_day, day);
export const grown = (r: Pick<PersonRow, "born_day" | "species">, day: number): boolean => ageOf(r, day) >= speciesOf(r.species).adultAge;

/** Places that are lived in (not given up, fallen or a waystation), by id. */
export function livedIn(realm: Realm): Settlement[] {
  return Object.keys(realm.settlements)
    .sort()
    .map((id) => realm.settlements[id]!)
    .filter((s) => !s.abandoned && !s.fallen && !s.way);
}

/**
 * The people at home in a place, alive, not away and not held: a lazy place is brought up to yesterday first. A place worked out once and
 * then left behind is not read (its catch-up would make its people learn older things after this).
 */
export function homeRows(realm: Realm, store: WorldStore, site: string, day: number): PersonRow[] {
  if (store.people.count(site) === 0) return [];
  if (lazySites().has(site) && store.people.seq(site).stepped > 0) catchUp({ realm, store }, site, day - 1);
  const stepped = store.people.seq(site).stepped;
  if (stepped > 0 && stepped < day - 1) return [];
  return (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
}

/** A piece of `realm.society`, made on first use. */
export function societyPart<T>(realm: Realm, key: string, make: () => T): T {
  const soc = (realm.society ??= {}) as Record<string, unknown>;
  return (soc[key] ??= make()) as T;
}

export const peekPart = <T>(realm: Realm, key: string): T | undefined => (realm.society as Record<string, unknown> | undefined)?.[key] as T | undefined;

/** Keep a list to its last `n`. */
export function capList<T>(l: T[], n: number): void {
  if (l.length > n) l.splice(0, l.length - n);
}

export const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
export const round2 = (x: number): number => Math.round(x * 100) / 100;

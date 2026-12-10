import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { ageFrom } from "../people/rules.js";
import type { Realm } from "../realm/types.js";
import type { LeisureState } from "./events.js";

/**
 * Heralds and squires (N41 rest). A herald is a real person of a lord's town who cries its tournaments and their results (a courier, a
 * clerk or a scholar with a voice for it); a place keeps its herald until they die or leave. A squire is a youngster of a knight's own
 * place who rides with the knight to the lists, carries the arms, shares the glory of a win and rides home alone if the knight is killed.
 * Both are picked from the people already in the place (`rows`), never made up; with nobody fit there is no herald or no squire.
 */
export interface Retinue {
  /** By place: its herald. */
  heralds: Record<string, { id: string; name: string; since: number }>;
  /** By knight: their squire. */
  squires: Record<string, { id: string; name: string; since: number }>;
}

export function retinueOf(l: LeisureState): Retinue {
  const r = (l.retinue ??= { heralds: {}, squires: {} }) as Retinue;
  r.heralds ??= {};
  r.squires ??= {};
  return r;
}

const HERALD_JOBS = new Set(["courier", "clerk", "scholar"]);
const NOT_SQUIRE = new Set(["priest", "clerk", "scholar", "knight", "guard"]);

const BOUND: ReadonlySet<string> = new Set(["serf", "slave"]);
const free = (r: PersonRow) => r.death === null && !r.away && !r.captive;

/** A place's herald: the one it has if they are still here and well, else the likeliest of its couriers, clerks and scholars, by hashed dice. */
export function heraldOf(realm: Realm, store: WorldStore, l: LeisureState, site: string, rows: readonly PersonRow[], day: number): PersonRow | null {
  const have = retinueOf(l).heralds[site];
  if (have) {
    const r = store.people.get(have.id);
    if (r && r.death === null && r.site === site) return r;
    delete retinueOf(l).heralds[site];
  }
  const pick = rows
    .filter((r) => free(r) && HERALD_JOBS.has(r.job) && ageFrom(r.born_day, day) >= 20 && r.persona === null)
    .map((r) => ({ r, k: unitFor(realm.seed, "herald", site, r.id) }))
    .sort((a, b) => a.k - b.k || (a.r.id < b.r.id ? -1 : 1))[0]?.r;
  if (!pick) return null;
  retinueOf(l).heralds[site] = { id: pick.id, name: pick.name, since: day };
  return pick;
}

/** A knight's squire: theirs already if still fit, else a youngster (15 to 20) of their place, nobody's squire yet, the gentry first. */
export function squireOf(realm: Realm, store: WorldStore, l: LeisureState, knight: PersonRow, rows: readonly PersonRow[], day: number, skip: ReadonlySet<string> = new Set()): PersonRow | null {
  const ret = retinueOf(l);
  const have = ret.squires[knight.id];
  if (have) {
    const r = store.people.get(have.id);
    if (r && r.death === null && r.site === knight.site) return free(r) && !skip.has(r.id) ? r : null;
    delete ret.squires[knight.id];
  }
  const taken = new Set(Object.values(ret.squires).map((s) => s.id));
  const pick = rows
    .filter((r) => {
      const age = ageFrom(r.born_day, day);
      // Read afresh: the rows were loaded before today's knights set out. Serfs and slaves don't ride as squires (they travel only for
      // their masters), and a knight riding to the lists themselves is nobody's squire.
      const now = store.people.get(r.id);
      return !!now && free(now) && !BOUND.has(now.cls) && !skip.has(r.id) && age >= 15 && age <= 20 && !NOT_SQUIRE.has(r.job) && !taken.has(r.id) && r.id !== knight.id && r.persona === null;
    })
    .map((r) => ({ r, k: unitFor(realm.seed, "squire", knight.id, r.id) - (["gentry", "noble", "royal"].includes(r.cls) ? 0.5 : 0) }))
    .sort((a, b) => a.k - b.k || (a.r.id < b.r.id ? -1 : 1))[0]?.r;
  if (!pick) return null;
  ret.squires[knight.id] = { id: pick.id, name: pick.name, since: day };
  return pick;
}

/** Squires whose knight or they themselves are dead are let go (weekly is plenty). */
export function pruneRetinue(store: WorldStore, l: LeisureState): void {
  const ret = retinueOf(l);
  for (const [k, s] of Object.entries(ret.squires)) {
    const kr = store.people.get(k);
    const sr = store.people.get(s.id);
    if (!kr || kr.death !== null || !sr || sr.death !== null) delete ret.squires[k];
  }
  for (const [site, h] of Object.entries(ret.heralds)) {
    const r = store.people.get(h.id);
    if (!r || r.death !== null) delete ret.heralds[site];
  }
}

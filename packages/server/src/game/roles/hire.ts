import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import type { Rng } from "../dice.js";
import { sink } from "../realm/ledger.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";

/**
 * Hired hands (N73 step 3). Work a guild or a trader needs but doesn't swear people for (carrying, hauling, guarding a caravan) is done
 * by townsfolk hired for it, on a wage, for as long as the work lasts: they are employees, not members. A hire is a record (`hire`):
 * the hand (`a`), the employer (`b`, a person), the institution that pays (`data.inst`: `f:<guild>` or none), the role, the wage and
 * the day it ends. A guild's hands are paid from its coffer when they are taken on (coin leaving the realm's books, as townsfolk's wages
 * do); a trader working alone pays from their own pocket, which the books don't keep. An employer asks first for hands who did the work
 * for them before.
 */
export interface HireData {
  role: string;
  inst: string | null;
  wage: number;
  until: number;
  why: string;
  employerName: string;
  /** What the hand's work was before a beat was set for them (watchmen), given back when the hire ends. */
  prev?: string;
}

/** Days an employer remembers a hand. */
const YEAR_DAYS = 48;

/** Copper a hand earns a day. */
export const HAND_WAGE = 2;

/** Hands this employer took on before (their past hires, done), newest first. */
export function pastHands(store: Pick<WorldStore, "records">, employer: string): string[] {
  return store.records
    .list<HireData>("hire", (h) => h.b === employer && h.status === "done")
    .sort((x, y) => y.since - x.since)
    .map((h) => h.a!)
    .filter((x, i, xs) => xs.indexOf(x) === i);
}

/**
 * Take on `n` hands from `pool` for `days` (those who worked for the employer before first, the rest by the stream), write their hires
 * and pay the guild's share. Returns the hands.
 */
export function hire(realm: Realm, store: Pick<WorldStore, "records">, o: { employer: PersonRow; inst: string | null; role: string; pool: readonly PersonRow[]; n: number; days: number; day: number; why: string; rng: Rng; site: string }): PersonRow[] {
  if (o.n <= 0 || o.pool.length === 0) return [];
  const known = new Set(pastHands(store, o.employer.id));
  const pool = [...o.pool];
  const taken: PersonRow[] = [];
  for (const r of pool.filter((x) => known.has(x.id))) if (taken.length < o.n) taken.push(r);
  const rest = pool.filter((x) => !taken.includes(x));
  while (taken.length < o.n && rest.length > 0) taken.push(rest.splice(Math.floor(o.rng() * rest.length), 1)[0]!);
  const until = o.day + Math.max(1, o.days);
  for (const r of taken) {
    store.records.put<HireData>({ id: `hire:${o.day}:${r.id}`, kind: "hire", site: o.site, a: r.id, b: o.employer.id, data: { role: o.role, inst: o.inst, wage: HAND_WAGE, until, why: o.why, employerName: o.employer.name }, since: o.day, status: "open", ended: null });
  }
  // A guild pays from its coffer, a place (watchmen for the captain) from its treasury; `sink` takes no more than there is.
  const fac = o.inst?.startsWith("f:") ? realm.factions[o.inst.slice(2)] : undefined;
  const place = o.inst?.startsWith("s:") ? realm.settlements[o.inst.slice(2)] : undefined;
  if ((fac && fac.dissolved === undefined) || place) {
    const owed = HAND_WAGE * taken.length * Math.max(1, o.days);
    sink(realm, o.inst! as `f:${string}`, owed, `wages for ${taken.length} hired hand${taken.length === 1 ? "" : "s"}`, undefined, o.day);
  }
  if (taken.length > 0) tally(realm, "hands_hired", taken.length);
  return taken;
}

/** Hires at a place whose work is over are ended (done). */
export function endHires(store: Pick<WorldStore, "records" | "people">, site: string, day: number): number {
  const over = store.records.openAt<HireData>("hire", site, (h) => h.data.until < day);
  for (const h of over) {
    store.records.end(h.id, day, "done");
    // A watchman goes back to their own work.
    if (h.data.prev !== undefined && h.a && store.people.get(h.a)?.work?.startsWith("zone:d:")) store.people.update(h.a, { work: h.data.prev });
  }
  // A year on, an employer has forgotten a hand (and the records stay few).
  for (const h of store.records.listAt<HireData>("hire", site, (x) => x.ended !== null && x.ended < day - YEAR_DAYS)) store.records.remove(h.id);
  return over.length;
}

/** What a townsperson is hired as now, in words ("porter for Ada Fell, 2 copper a day, to day 40"), or null. */
export function hiredAs(store: Pick<WorldStore, "records">, person: string, day: number): string | null {
  const h = store.records.open<HireData>("hire", (x) => x.a === person && x.data.until >= day).at(-1);
  return h ? `${h.data.role} for ${h.data.employerName}, ${h.data.wage} copper a day, to day ${h.data.until} (${h.data.why})` : null;
}

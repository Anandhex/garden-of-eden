import { config } from "../../config.js";
import { adjustRel } from "../chatter/rel.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { streamFor, type Rng } from "../dice.js";
import { sink } from "../realm/ledger.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { ageOn } from "../realm/who.js";
import { knob } from "../../catalog/tuning.js";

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
  /** The last day the wages cover, when the coffer could not pay for the whole contract: the hand quits the day after (N73 step 7). */
  paidTo?: number;
}

/** Days an employer remembers a hand. */
const YEAR_DAYS = 48;

/** Copper a hand earns a day. */
export const HAND_WAGE = knob("roles.hand_wage", 2, [0, 8], "Copper a hand earns a day.", { int: true });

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
export function hire(realm: Realm, store: Pick<WorldStore, "records">, o: { employer: PersonRow; inst: string | null; role: string; pool: readonly PersonRow[]; n: number; days: number; day: number; why: string; rng: Rng; site: string; now?: boolean }): PersonRow[] {
  if (o.n <= 0 || o.pool.length === 0) return [];
  const known = new Set(pastHands(store, o.employer.id));
  const pool = [...o.pool];
  const taken: PersonRow[] = [];
  for (const r of pool.filter((x) => known.has(x.id))) if (taken.length < o.n) taken.push(r);
  const rest = pool.filter((x) => !taken.includes(x));
  while (taken.length < o.n && rest.length > 0) taken.push(rest.splice(Math.floor(o.rng() * rest.length), 1)[0]!);
  const until = o.day + Math.max(1, o.days);
  // A guild pays from its coffer, a place (watchmen for the captain) from its treasury; `sink` takes no more than there is.
  let paidTo: number | undefined;
  const fac = o.inst?.startsWith("f:") ? realm.factions[o.inst.slice(2)] : undefined;
  const place = o.inst?.startsWith("s:") ? realm.settlements[o.inst.slice(2)] : undefined;
  const owed = HAND_WAGE() * taken.length * Math.max(1, o.days);
  const payer = taken.length > 0 && ((fac && fac.dissolved === undefined) || place);
  if (payer && o.now) {
    const paid = sink(realm, o.inst! as `f:${string}`, owed, wagesWhy(taken.length), undefined, o.day);
    if (paid < owed) paidTo = o.day + Math.floor(paid / (HAND_WAGE() * taken.length));
  } else if (payer) {
    // Hired in a place's own day: the wages are paid in the realm's next morning (`payHires`), in id order, so a place worked out later
    // (lazy) pays the same coin in the same order as one that ran daily.
    store.records.put<HirePay>({ id: `hirepay:${o.day}:${o.site}:${taken[0]!.id}`, kind: "hire-pay", site: o.site, a: null, b: o.employer.id, data: { inst: o.inst!, owed, hands: taken.map((r) => r.id) }, since: o.day, status: "open", ended: null });
  }
  for (const r of taken) {
    store.records.put<HireData>({ id: `hire:${o.day}:${r.id}`, kind: "hire", site: o.site, a: r.id, b: o.employer.id, data: { role: o.role, inst: o.inst, wage: HAND_WAGE(), until, why: o.why, employerName: o.employer.name, ...(paidTo !== undefined ? { paidTo } : {}) }, since: o.day, status: "open", ended: null });
  }
  if (taken.length > 0) tally(realm, "hands_hired", taken.length);
  return taken;
}

/** Wages owed for hands taken on in a place's own day, paid in the realm's next morning. */
export interface HirePay {
  inst: string;
  owed: number;
  hands: string[];
}

const wagesWhy = (n: number): string => `wages for ${n} hired hand${n === 1 ? "" : "s"}`;

/**
 * The realm's morning (officesDay): wages for hands hired in places' days are paid, in id order. A guild or treasury that cannot pay the
 * whole contract pays what it has, and the hands' wages run out that much sooner (`paidTo`: they quit the day after, `endHires`).
 */
export function payHires(realm: Realm, store: Pick<WorldStore, "records">, day: number): number {
  let n = 0;
  for (const p of store.records.list<HirePay>("hire-pay")) {
    store.records.remove(p.id);
    const fac = p.data.inst.startsWith("f:") ? realm.factions[p.data.inst.slice(2)] : undefined;
    const place = p.data.inst.startsWith("s:") ? realm.settlements[p.data.inst.slice(2)] : undefined;
    if (!(fac && fac.dissolved === undefined) && !place) continue;
    const paid = sink(realm, p.data.inst as `f:${string}`, p.data.owed, wagesWhy(p.data.hands.length), undefined, day);
    n++;
    if (paid >= p.data.owed) continue;
    const paidTo = p.since + Math.floor(paid / (HAND_WAGE() * p.data.hands.length));
    for (const h of p.data.hands) if (store.records.has(`hire:${p.since}:${h}`)) store.records.patch<HireData>(`hire:${p.since}:${h}`, { data: { paidTo } });
  }
  return n;
}

/** Hires at a place whose work is over are ended (done). */
export function endHires(store: Pick<WorldStore, "records" | "people"> & Partial<Pick<WorldStore, "social">>, site: string, day: number): number {
  const over = store.records.openAt<HireData>("hire", site, (h) => h.data.until < day || (h.data.paidTo !== undefined && h.data.paidTo < day));
  for (const h of over) {
    // Unpaid: the hand walks off and bears the employer a grudge (N73 step 7).
    const quit = h.data.until >= day;
    store.records.end(h.id, day, quit ? "quit" : "done");
    if (quit && h.a && h.b && store.social && config.chatter) adjustRel(store as Pick<WorldStore, "social">, h.a, h.b, { trust: -8, affection: -4 }, day);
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

/**
 * The director's `hire_hands` (N72, N73 step 7), in the place's own day: the guild named on `settlement.hands` takes on its few porters
 * from the place's idle labourers and porters, once, paid from its coffer (a hand it cannot pay quits: `endHires`). Nobody to hire: the
 * work goes short-handed.
 */
export function handsDay(realm: Realm, store: WorldStore, site: string, day: number): PersonRow[] {
  const s = realm.settlements[site];
  const w = s?.hands;
  if (!s || !w || w.done || w.until < day || w.from > day) return [];
  w.done = true;
  const fac = realm.factions[w.faction];
  const head = fac && fac.dissolved === undefined && fac.leader ? realm.figures[fac.leader] : undefined;
  const employer = head?.person ? store.people.get(head.person) : undefined;
  if (!fac || !employer) return [];
  const pool = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => (r.job === "porter" || r.job === "labourer") && r.death === null && !r.away && !r.captive && r.persona === null && !r.figure && !r.faction && ageOn(r, day) >= 18).sort((a, b) => (a.id < b.id ? -1 : 1));
  const taken = hire(realm, store, { employer, inst: `f:${fac.id}`, role: "porter", pool: pool.slice(0, w.n * 4), n: w.n, days: w.until - day, day, why: w.why, rng: streamFor(realm.seed, "hire-hands", site, day), site });
  if (taken.length > 0) tally(realm, "hands_hired_by_push", taken.length);
  return taken;
}

import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm, Settlement } from "../realm/types.js";
import { NEUTRAL_DAY, type SiteDay } from "../people/conditions.js";
import { peekEstates, type Purse } from "../estates/state.js";
import { grown } from "../liveness/common.js";
import { mint, sink } from "../realm/ledger.js";
import { temperOf } from "../chatter/person.js";
import { placeJus, type PlaceJustice } from "./state.js";

/** What a place's week of crime and justice (N100) works with: its people as of yesterday, yesterday's conditions, the household purses. */
export interface WeekCtx {
  realm: Realm;
  store: WorldStore;
  s: Settlement;
  rows: PersonRow[];
  adults: PersonRow[];
  byId: Map<string, PersonRow>;
  day: number;
  sd: SiteDay;
  pl: PlaceJustice;
  purseOf(r: Pick<PersonRow, "home">): Purse | undefined;
  evt(kind: Parameters<typeof recordLifeEvent>[2]["kind"], actor: string, key: string, details: string, importance: number, o?: { target?: string; witnesses?: string[]; why?: string }): void;
}

export function weekCtx(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): WeekCtx {
  const purses = peekEstates(realm)?.purses ?? {};
  return {
    realm,
    store,
    s,
    rows,
    adults: rows.filter((r) => grown(r, day) && r.job !== "child"),
    byId: new Map(rows.map((r) => [r.id, r])),
    day,
    sd: store.people.siteDay<SiteDay>(s.id, day - 1) ?? NEUTRAL_DAY,
    // The place's week is today's from here on (so what it shows reads as this week, also where a test runs one step alone).
    pl: Object.assign(placeJus(realm, s.id), { week: day }),
    purseOf: (r) => (r.home === null ? undefined : purses[`hh:${s.id}:${r.home}`]),
    evt: (kind, actor, key, details, importance, o = {}) =>
      void recordLifeEvent(realm, store, { kind, actor, site: s.id, day, key, details, importance, ...(o.target ? { target: o.target } : {}), ...(o.witnesses ? { witnesses: o.witnesses } : {}), ...(o.why ? { why: o.why } : {}) }),
  };
}

/**
 * Townsfolk coin (N97's rule): a household's purse sits outside the realm's books. What it pays to a holder (a treasury, a guild, a
 * faction) is minted into the holder; what a holder pays a household is sunk out of the books and lands in the purse. Returns what moved.
 */
export function purseToHolder(realm: Realm, p: Purse | undefined, to: string, amount: number, why: string, day: number): number {
  if (!p) return 0;
  const n = Math.min(Math.floor(amount), Math.max(0, Math.floor(p.coin)));
  if (n <= 0) return 0;
  const got = mint(realm, to, n, why, undefined, day);
  p.coin -= got;
  return got;
}

export function holderToPurse(realm: Realm, from: string, p: Purse | undefined, amount: number, why: string, day: number): number {
  if (!p) return 0;
  const got = sink(realm, from, amount, why, undefined, day);
  p.coin += got;
  return got;
}

/** Between two households (both outside the books): only the purses move. */
export function purseToPurse(from: Purse | undefined, to: Purse | undefined, amount: number): number {
  if (!from || !to || from === to) return 0;
  const n = Math.min(Math.floor(amount), Math.max(0, Math.floor(from.coin)));
  if (n <= 0) return 0;
  from.coin -= n;
  to.coin += n;
  return n;
}

export const honesty = (r: PersonRow): number => temperOf(r).honesty;
export const bravery = (r: PersonRow): number => temperOf(r).bravery ?? 0.5;
export const greed = (r: PersonRow): number => temperOf(r).greed ?? 0.5;
export const byIdOrder = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);

/** Kin by the rows: spouse, parents, children (those alive). */
export function kinRows(store: Pick<WorldStore, "people">, r: PersonRow): PersonRow[] {
  const ids = new Set<string>();
  for (const id of [r.spouse, r.mother, r.father]) if (id) ids.add(id);
  for (const c of store.people.childrenOf(r.id)) ids.add(c.id);
  ids.delete(r.id);
  return [...ids]
    .sort()
    .map((id) => store.people.get(id))
    .filter((x): x is PersonRow => !!x && x.death === null);
}

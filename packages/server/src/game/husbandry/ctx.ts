import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm, Settlement } from "../realm/types.js";
import { peekEstates, type Purse } from "../estates/state.js";
import { grown } from "../liveness/common.js";
import { placeHu, type PlaceHusbandry } from "./state.js";

/** What a place's week of land and animals (N102) works with: its people as of yesterday and the household purses (N97). */
export interface HuCtx {
  realm: Realm;
  store: WorldStore;
  s: Settlement;
  rows: PersonRow[];
  adults: PersonRow[];
  day: number;
  pl: PlaceHusbandry;
  /** Households at home here, by key (`hh:<site>:<home>`): their lot, their rows, a head (the eldest grown). */
  households: Array<{ key: string; lot: number; rows: PersonRow[]; head: PersonRow }>;
  purseOf(hh: string): Purse | undefined;
  evt(kind: Parameters<typeof recordLifeEvent>[2]["kind"], actor: string, key: string, details: string, importance: number, o?: { target?: string; witnesses?: string[]; why?: string }): void;
}

export const byIdOrder = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);

export const FARMING: ReadonlySet<string> = new Set(["farmer", "herder", "farmhand", "labourer", "shepherd"]);

export function huCtx(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): HuCtx {
  const purses = peekEstates(realm)?.purses ?? {};
  const adults = rows.filter((r) => grown(r, day) && r.job !== "child");
  const homes = new Map<number, PersonRow[]>();
  for (const r of rows) if (r.home !== null) (homes.get(r.home) ?? homes.set(r.home, []).get(r.home)!).push(r);
  const households = [...homes.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([lot, rs]) => {
      const head = rs.filter((r) => grown(r, day)).sort((a, b) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1))[0];
      return head ? { key: `hh:${s.id}:${lot}`, lot, rows: rs, head } : null;
    })
    .filter((h): h is NonNullable<typeof h> => h !== null);
  return {
    realm,
    store,
    s,
    rows,
    adults,
    day,
    pl: placeHu(realm, s.id),
    households,
    purseOf: (hh) => purses[hh],
    evt: (kind, actor, key, details, importance, o = {}) =>
      void recordLifeEvent(realm, store, { kind, actor, site: s.id, day, key, details, importance, ...(o.target ? { target: o.target } : {}), ...(o.witnesses ? { witnesses: o.witnesses } : {}), ...(o.why ? { why: o.why } : {}) }),
  };
}

/** The first grown row doing one of these jobs (by id), else any grown row. */
export const someone = (c: HuCtx, jobs: readonly string[], salt: string): PersonRow | undefined => {
  const pool = c.adults.filter((r) => jobs.includes(r.job ?? "")).sort(byIdOrder);
  return pool[0] ?? c.adults.slice().sort(byIdOrder)[Math.floor((salt.length * 7919) % Math.max(1, c.adults.length))];
};

import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm, Settlement } from "../realm/types.js";
import { peekEstates, type Purse } from "../estates/state.js";
import { ageOf, grown } from "../liveness/common.js";
import { fullTraitsOf } from "../people/drift.js";
import { placeLe, type PlaceLearning } from "./state.js";

/** What a place's week of knowledge and the wider world (N103) works with: its people as of yesterday and the household purses (N97). */
export interface LeCtx {
  realm: Realm;
  store: WorldStore;
  s: Settlement;
  rows: PersonRow[];
  adults: PersonRow[];
  children: PersonRow[];
  byId: Map<string, PersonRow>;
  day: number;
  pl: PlaceLearning;
  /** Households at home here, by key (`hh:<site>:<home>`): their lot, their rows, a head (the eldest grown). */
  households: Array<{ key: string; lot: number; rows: PersonRow[]; head: PersonRow }>;
  purseOf(hh: string): Purse | undefined;
  evt(kind: Parameters<typeof recordLifeEvent>[2]["kind"], actor: string, key: string, details: string, importance: number, o?: { target?: string; witnesses?: string[]; why?: string }): void;
}

export const byIdOrder = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);
export const hhOf = (r: Pick<PersonRow, "site" | "home">): string | null => (r.home === null ? null : `hh:${r.site}:${r.home}`);
export const HIGH: ReadonlySet<string> = new Set(["royal", "noble", "gentry", "clergy"]);

export function leCtx(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): LeCtx {
  const purses = peekEstates(realm)?.purses ?? {};
  const adults = rows.filter((r) => grown(r, day) && r.job !== "child");
  const children = rows.filter((r) => !grown(r, day) || r.job === "child").filter((r) => ageOf(r, day) >= 3);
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
    children,
    byId: new Map(rows.map((r) => [r.id, r])),
    day,
    pl: placeLe(realm, s.id),
    households,
    purseOf: (hh) => purses[hh],
    evt: (kind, actor, key, details, importance, o = {}) =>
      void recordLifeEvent(realm, store, { kind, actor, site: s.id, day, key, details, importance, ...(o.target ? { target: o.target } : {}), ...(o.witnesses ? { witnesses: o.witnesses } : {}), ...(o.why ? { why: o.why } : {}) }),
  };
}

/** Set a person's reading (K1) on their row, and on the loaded row. */
export function setLetters(c: Pick<LeCtx, "store">, r: PersonRow, n: number): void {
  const t = fullTraitsOf(r);
  t.letters = Math.max(0, Math.min(2, Math.round(n)));
  const traits = JSON.stringify(t);
  c.store.people.update(r.id, { traits });
  r.traits = traits;
}

/** A person learns a tongue (K11): on their row, and on the loaded row. */
export function addTongue(c: Pick<LeCtx, "store">, r: PersonRow, culture: string): void {
  const t = fullTraitsOf(r);
  if ((t.tongues ?? []).includes(culture)) return;
  t.tongues = [...(t.tongues ?? []), culture].slice(-3);
  const traits = JSON.stringify(t);
  c.store.people.update(r.id, { traits });
  r.traits = traits;
}

/** A place's neighbours along its roads (lived in), by id. */
export const neighbours = (realm: Realm, s: Settlement): Settlement[] =>
  [...new Set(s.roads)]
    .sort()
    .map((id) => realm.settlements[id])
    .filter((x): x is Settlement => !!x && !x.abandoned && !x.fallen && !x.way);

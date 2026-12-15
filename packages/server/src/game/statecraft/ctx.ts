import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Kingdom, Realm, Settlement } from "../realm/types.js";
import { peekEstates, type Purse } from "../estates/state.js";
import { grown } from "../liveness/common.js";
import { placeSc, type PlaceStatecraft } from "./state.js";

/** What a place's week of politics and war (N101) works with: its people as of yesterday and the household purses (N97). */
export interface ScCtx {
  realm: Realm;
  store: WorldStore;
  s: Settlement;
  k: Kingdom | undefined;
  rows: PersonRow[];
  adults: PersonRow[];
  byId: Map<string, PersonRow>;
  day: number;
  pl: PlaceStatecraft;
  purseOf(r: Pick<PersonRow, "home">): Purse | undefined;
  evt(kind: Parameters<typeof recordLifeEvent>[2]["kind"], actor: string, key: string, details: string, importance: number, o?: { target?: string; witnesses?: string[]; why?: string }): void;
}

export function scCtx(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): ScCtx {
  const purses = peekEstates(realm)?.purses ?? {};
  return {
    realm,
    store,
    s,
    k: s.kingdom ? realm.kingdoms[s.kingdom] : undefined,
    rows,
    adults: rows.filter((r) => grown(r, day) && r.job !== "child"),
    byId: new Map(rows.map((r) => [r.id, r])),
    day,
    pl: placeSc(realm, s.id),
    purseOf: (r) => (r.home === null ? undefined : purses[`hh:${s.id}:${r.home}`]),
    evt: (kind, actor, key, details, importance, o = {}) =>
      void recordLifeEvent(realm, store, { kind, actor, site: s.id, day, key, details, importance, ...(o.target ? { target: o.target } : {}), ...(o.witnesses ? { witnesses: o.witnesses } : {}), ...(o.why ? { why: o.why } : {}) }),
  };
}

export const byIdOrder = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);

/** Is a row high-born (royal, noble or gentry)? */
export const highBorn = (r: Pick<PersonRow, "cls">): boolean => r.cls === "royal" || r.cls === "noble" || r.cls === "gentry";

/** The away note for a row living away from home in this phase's state (a ward at a foreign court, an envoy, a knight on the road). */
export const awayNote = (id: string, purpose: "ward" | "errant" | "envoy" | "company", day: number): string => JSON.stringify({ journey: `${purpose}:${id}`, since: day, purpose, returns: true });

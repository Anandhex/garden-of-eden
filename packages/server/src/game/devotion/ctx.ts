import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm, Settlement } from "../realm/types.js";
import { NEUTRAL_DAY, type SiteDay } from "../people/conditions.js";
import { peekEstates, type Purse } from "../estates/state.js";
import { beliefOf, faithOfPlace } from "../faith/model.js";
import { grown } from "../liveness/common.js";
import { lazySites } from "../people/live.js";
import { catchUp } from "../people/world.js";
import { placeDev, type PlaceDevotion } from "./state.js";

/** What a place's week of faith (N99) works with: its people as of yesterday, its conditions of yesterday, its faith, its purses. */
export interface WeekCtx {
  realm: Realm;
  store: WorldStore;
  s: Settlement;
  rows: PersonRow[];
  adults: PersonRow[];
  byId: Map<string, PersonRow>;
  day: number;
  sd: SiteDay;
  /** The faith the place's people are born into (its church). */
  faith: string | null;
  pl: PlaceDevotion;
  purseOf(r: Pick<PersonRow, "home">): Purse | undefined;
  devotionOf(r: Pick<PersonRow, "faith">): number;
  faithOf(r: Pick<PersonRow, "faith">): string | null;
  evt(kind: Parameters<typeof recordLifeEvent>[2]["kind"], actor: string, key: string, details: string, importance: number, o?: { target?: string; witnesses?: string[]; why?: string }): void;
}

export function weekCtx(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): WeekCtx {
  const purses = peekEstates(realm)?.purses ?? {};
  return {
    realm,
    store,
    s,
    rows,
    adults: rows.filter((r) => grown(r, day)),
    byId: new Map(rows.map((r) => [r.id, r])),
    day,
    sd: store.people.siteDay<SiteDay>(s.id, day - 1) ?? NEUTRAL_DAY,
    faith: faithOfPlace(realm, s.id),
    // The place's week is today's from here on (so what it shows reads as this week, also where a test runs one step alone).
    pl: Object.assign(placeDev(realm, s.id), { week: day }),
    purseOf: (r) => (r.home === null ? undefined : purses[`hh:${s.id}:${r.home}`]),
    devotionOf: (r) => beliefOf(r)?.devotion ?? 0,
    faithOf: (r) => beliefOf(r)?.faith ?? null,
    evt: (kind, actor, key, details, importance, o = {}) =>
      void recordLifeEvent(realm, store, { kind, actor, site: s.id, day, key, details, importance, ...(o.target ? { target: o.target } : {}), ...(o.witnesses ? { witnesses: o.witnesses } : {}), ...(o.why ? { why: o.why } : {}) }),
  };
}

/** Is a place ready to give or take people today (a lazy one brought up to yesterday; one left behind is not used)? As mind/moves.ts. */
export function ready(store: WorldStore, realm: Realm, site: string, day: number): boolean {
  if (store.people.count(site) === 0) return false;
  if (lazySites().has(site) && store.people.seq(site).stepped > 0) catchUp({ realm, store }, site, day - 1);
  const stepped = store.people.seq(site).stepped;
  return !(stepped > 0 && stepped < day - 1);
}

/** The first name, for a saint's name and the view. */
export const firstName = (name: string): string => name.split(" ")[0] ?? name;

import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm, Settlement } from "../realm/types.js";
import { peekEstates, type Purse } from "../estates/state.js";
import { ageOf, grown } from "../liveness/common.js";
import { placeCo, type PlaceCommons } from "./state.js";

/** What a place's week of neighbours, streets and daily life (N104) works with: its people as of yesterday and the household purses (N97). */
export interface CoCtx {
  realm: Realm;
  store: WorldStore;
  s: Settlement;
  rows: PersonRow[];
  adults: PersonRow[];
  children: PersonRow[];
  byId: Map<string, PersonRow>;
  day: number;
  pl: PlaceCommons;
  /** Households at home here, by key (`hh:<site>:<home>`): their lot, their rows, a head (the eldest grown). */
  households: Array<{ key: string; lot: number; rows: PersonRow[]; head: PersonRow }>;
  purseOf(hh: string): Purse | undefined;
  evt(kind: Parameters<typeof recordLifeEvent>[2]["kind"], actor: string, key: string, details: string, importance: number, o?: { target?: string; witnesses?: string[]; why?: string }): void;
}

export const byIdOrder = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);
export const hhOf = (r: Pick<PersonRow, "site" | "home">): string | null => (r.home === null ? null : `hh:${r.site}:${r.home}`);
export const RICH: ReadonlySet<string> = new Set(["royal", "noble", "gentry", "merchant"]);
export const POOR: ReadonlySet<string> = new Set(["commoner", "serf"]);

export function coCtx(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): CoCtx {
  const purses = peekEstates(realm)?.purses ?? {};
  const adults = rows.filter((r) => grown(r, day) && r.job !== "child");
  const children = rows.filter((r) => !grown(r, day) || r.job === "child").filter((r) => ageOf(r, day) >= 1);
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
    pl: placeCo(realm, s.id),
    households,
    purseOf: (hh) => purses[hh],
    evt: (kind, actor, key, details, importance, o = {}) =>
      void recordLifeEvent(realm, store, { kind, actor, site: s.id, day, key, details, importance, ...(o.target ? { target: o.target } : {}), ...(o.witnesses ? { witnesses: o.witnesses } : {}), ...(o.why ? { why: o.why } : {}) }),
  };
}

/** A place's neighbours along its roads (lived in), by id. */
export const neighbours = (realm: Realm, s: Settlement): Settlement[] =>
  [...new Set(s.roads)]
    .sort()
    .map((id) => realm.settlements[id])
    .filter((x): x is Settlement => !!x && !x.abandoned && !x.fallen && !x.way);

/** Move coin from one household purse to another (townsfolk's coin is outside the realm's books: N97). Returns what moved. */
export function purseMove(c: Pick<CoCtx, "purseOf">, from: string, to: string, n: number): number {
  const a = c.purseOf(from);
  const b = c.purseOf(to);
  if (!a || !b || a === b) return 0;
  const m = Math.max(0, Math.min(Math.floor(n), Math.floor(a.coin)));
  if (m <= 0) return 0;
  a.coin -= m;
  b.coin += m;
  return m;
}

import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import type { Realm, Settlement } from "../realm/types.js";
import { yearOf } from "./heartbeat.js";

/**
 * A place's history (N92 A3): every place is sampled a dozen times a year (its people, food, coin, care and prosperity, and who heads it)
 * into one record a place a year (`py:<site>:<year>`, kind `place-year`), so the admin can draw its years as charts. Founding, heads,
 * buildings, disasters, wars and feasts come from the kept chronicle and the event log (chronicle/log.ts). Read only from the realm.
 */
export const PLACE_YEAR = "place-year";
export const placeYearId = (site: string, year: number) => `py:${site}:${year}`;

export interface PlaceYear {
  year: number;
  days: number[];
  pop: number[];
  food: number[];
  coin: number[];
  care: number[];
  prosperity: number[];
  /** Who headed it, as it changed: [day, figure id or null]. */
  heads: Array<[number, string | null]>;
}

/** Days between samples (a dozen a year). */
export const sampleEvery = (): number => Math.max(1, Math.round(config.daysPerYear / 12));
export const sampleDue = (day: number): boolean => (day - 1) % sampleEvery() === 0;

const careOf = (s: Settlement) => s.care ?? 65;

/** Sample every place that is lived in or held (run by chronicle/day.ts on a sample day). */
export function samplePlaces(realm: Realm, store: WorldStore, day: number): number {
  const year = yearOf(day);
  let n = 0;
  for (const id of Object.keys(realm.settlements).sort()) {
    const s = realm.settlements[id]!;
    if (s.abandoned && s.population === 0) continue;
    const rid = placeYearId(id, year);
    const cur = store.records.get<PlaceYear>(rid)?.data ?? { year, days: [], pop: [], food: [], coin: [], care: [], prosperity: [], heads: [] };
    if (cur.days.at(-1) === day) continue;
    cur.days.push(day);
    cur.pop.push(s.population);
    cur.food.push(Math.round(s.food));
    cur.coin.push(s.treasury);
    cur.care.push(Math.round(careOf(s)));
    cur.prosperity.push(Math.round(s.prosperity));
    if (cur.heads.length === 0 || cur.heads.at(-1)![1] !== s.leader) cur.heads.push([day, s.leader]);
    store.records.put<PlaceYear>({ id: rid, kind: PLACE_YEAR, site: id, a: null, b: null, data: cur, since: day, status: "kept", ended: null });
    n++;
  }
  return n;
}

/** A place's samples over all its kept years, oldest first. */
export function placeSeries(store: Pick<WorldStore, "records">, site: string): PlaceYear[] {
  return store.records.listAt<PlaceYear>(PLACE_YEAR, site).map((r) => r.data).sort((a, b) => a.year - b.year);
}

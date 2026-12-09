import type { RoadData } from "@garden-of-eden/shared";
import { travelDays } from "../realm/generate.js";
import type { Realm } from "../realm/types.js";
import { peekExplore } from "./model.js";

/**
 * Who knows a road is new (N63): a road built to a find is a new edge at once, but traders and raiders only use it once word has come
 * to them. A place knows of it on the day the hamlet at its end was founded plus the days a traveller takes from there to the nearer
 * end; the two places it joins know at once.
 *
 * - **Trade** (caravans, market trips): `unknownRoadIds` are roads the sender's merchants don't know yet, passed to the path search as closed.
 * - **Raiders** (a gang's stronghold): `newRoadReach` are hamlets a road away from a neighbour that they have heard of by the new road.
 */

/** The day a place hears of the road to a hamlet founded in play, or null when the hamlet is gone. */
export function roadKnownAt(realm: Realm, site: string, f: { hamlet?: string | undefined; road?: { from: string; done?: number | undefined } | undefined }): number | null {
  if (!f.hamlet || !f.road || f.road.done === undefined) return null;
  const h = realm.settlements[f.hamlet];
  if (!h) return null;
  const base = h.founded?.day ?? f.road.done;
  if (site === f.hamlet || site === f.road.from) return base;
  return base + Math.min(travelDays(realm, site, f.hamlet), travelDays(realm, site, f.road.from));
}

/** Road ids (in the road data) of new roads the place's folk have not heard of by `day`: empty for nearly every place. */
export function unknownRoadIds(realm: Realm, data: RoadData, site: string, day: number): ReadonlySet<string> | undefined {
  const st = peekExplore(realm);
  if (!st) return undefined;
  let out: Set<string> | undefined;
  for (const f of Object.values(st.finds)) {
    const at = roadKnownAt(realm, site, f);
    if (at === null || day >= at) continue;
    for (const r of data.roads) if ((r.a === f.road!.from && r.b === f.hamlet) || (r.b === f.road!.from && r.a === f.hamlet)) (out ??= new Set()).add(r.id);
  }
  return out;
}

/** Hamlets a place's raiders can reach by a new road once they have heard of it: those a road beyond one of its neighbours. */
export function newRoadReach(realm: Realm, site: string, day: number): string[] {
  const st = peekExplore(realm);
  if (!st) return [];
  const s = realm.settlements[site];
  const out: string[] = [];
  for (const f of Object.values(st.finds)) {
    if (!f.hamlet || !f.road || !s || f.hamlet === site || s.roads.includes(f.hamlet) || !s.roads.includes(f.road.from)) continue;
    const at = roadKnownAt(realm, site, f);
    if (at !== null && day >= at) out.push(f.hamlet);
  }
  return out;
}

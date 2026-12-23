import { WALK_PACE, type RoadData } from "@garden-of-eden/shared";
import type { Realm, Settlement } from "../../realm/types.js";
import { MARKET_EVERY, marketOffsetOf } from "../../events-calendar.js";
import { unknownRoadIds } from "../../explore/roads.js";
import { shunnedRoads } from "../../justice/roads.js";
import { DAY_TILES, placesWithin, roundPath, shortest } from "../paths.js";
import { REACH_DAYS, TRIPS } from "./config.js";
import { activeOf, athome, departureOn, go, sameWay, sendersOf, take, traveller, tripRng, type TripCtx } from "./common.js";

/** Farmers and craftspeople of the villages and hamlets who walk to the market of the liege town on its market day, and come home. */
export const SELLERS = new Set(["farmer", "stallholder", "weaver", "potter", "baker", "cobbler", "tailor"]);

/** The town a village's sellers walk to (their liege's market, else the nearest), and the days' walk. */
export function marketTownOf(realm: Realm, data: RoadData, s: Settlement): { id: string; walk: number } | null {
  const ok = (id: string) => ["town", "city", "capital"].includes(realm.settlements[id]?.kind ?? "") && !realm.settlements[id]!.abandoned;
  const liege = s.liege && ok(s.liege) ? s.liege : null;
  const near = placesWithin(data, s, REACH_DAYS.market, ok);
  const to = liege ? near.find(([id]) => id === liege) ?? near[0] : near[0];
  // They set out so as to get there on its market day.
  return to ? { id: to[0], walk: Math.ceil(to[1] / (DAY_TILES * 0.85)) } : null;
}

export function marketTrips(ctx: TripCtx): void {
  const { realm, data, day } = ctx;
  for (const s of sendersOf(ctx)) {
    if (s.kind !== "hamlet" && s.kind !== "village") continue;
    if (activeOf(realm, "market") >= TRIPS.market.cap) return;
    const to = marketTownOf(realm, data, s);
    if (!to || (day + to.walk + marketOffsetOf(to.id)) % MARKET_EVERY() !== 0) continue;
    const dest = to.id;
    const rng = tripRng(ctx, s.id, "market");
    const sellers = athome(ctx, s.id).filter((r) => SELLERS.has(r.job));
    if (sellers.length === 0) continue;
    const n = Math.min(TRIPS.market.party, Math.max(1, Math.round(sellers.length / 8)));
    // A deadly road on the way (N100 R7) keeps them home rather than sending them the long way round (a crowd on the one road left).
    const known = unknownRoadIds(realm, data, s.id, day);
    const out = shortest(data, s.id, dest, known);
    if (!out || !sameWay(out, shortest(data, s.id, dest, shunnedRoads(realm, known)))) continue;
    const { path, index } = roundPath(out);
    go(ctx, { kind: "market", party: take(rng, sellers, n).map(traveller), path, turn: { index, stay: 360 }, depart: departureOn(day, rng()), pace: WALK_PACE * 0.9, purpose: `going to market in ${realm.settlements[dest]!.name}` });
  }
}

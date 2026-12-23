import { tilesFrom, WALK_PACE } from "@garden-of-eden/shared";
import { roundPath, shortest } from "../paths.js";
import { journeysOf } from "../journeys.js";
import { COURIER_IMPORTANCE, TRIPS } from "./config.js";
import { activeOf, athome, departureOn, go, sendersOf, take, traveller, tripRng, type TripCtx } from "./common.js";

const MAX_STOPS = 6;
const FRESH_DAYS = 14;
/** Crown couriers ride: their pace against a walker's. */
export const COURIER_PACE = 1.6;
/** News this grave is carried by any grown townsperson of the post when its couriers are all out. */
const RIDER_IMPORTANCE = 9;

/**
 * Great news (importance 7 and up) that has reached a capital or a city is sent on by its crown couriers to the
 * towns of the kingdom that have not heard: a tour of the nearest few, out and back. A king's death reaches every town of the kingdom
 * within days, even on quiet roads (Part E decision 6).
 */
export function courierTrips(ctx: TripCtx): void {
  const { realm, data, day } = ctx;
  for (const post of sendersOf(ctx)) {
    if (post.kind !== "capital" && post.kind !== "city") continue;
    const known = realm.heard[post.id] ?? {};
    for (const n of realm.news) {
      if (n.importance < COURIER_IMPORTANCE || n.day < day - FRESH_DAYS || !known[n.id]) continue;
      if (activeOf(realm, "courier") >= TRIPS.courier.cap) return;
      const active = journeysOf(realm).filter((j) => j.kind === "courier" && !j.closed && j.carries?.some((c) => c.id === n.id) && j.path[0] === post.id);
      if (active.length >= 2) continue;
      const covered = new Set(active.flatMap((j) => j.path));
      const dist = tilesFrom(data, post.id);
      const todo = Object.values(realm.settlements)
        .filter((s) => !s.way && !s.abandoned && s.kingdom === post.kingdom && s.id !== post.id && !realm.heard[s.id]?.[n.id] && !covered.has(s.id) && dist.has(s.id))
        .sort((a, b) => dist.get(a.id)! - dist.get(b.id)! || a.id.localeCompare(b.id))
        .slice(0, MAX_STOPS);
      if (todo.length === 0) continue;
      const rng = tripRng(ctx, post.id, "courier", n.id);
      const home = athome(ctx, post.id);
      // News of the gravest kind (a ruler dead, a holy war) doesn't wait for the crown's couriers to come back from older errands: with
      // none at home, a rider is found among the place's grown townsfolk (2026-12-23: seed 1's two couriers of Ashcross were out on
      // month-long tours with older news when its king died, and a third of the kingdom hadn't heard twelve days on).
      const courier = take(rng, home.filter((r) => r.job === "courier"), 1)[0] ?? (n.importance >= RIDER_IMPORTANCE ? take(rng, home.filter((r) => r.job !== "child" && !r.faction && !r.figure && !r.persona), 1)[0] : undefined);
      if (!courier) continue;
      // The tour: nearest first, each leg by the shortest road from the last.
      const out = [post.id];
      let from = post.id;
      for (const s of todo) {
        const leg = shortest(data, from, s.id);
        if (!leg) continue;
        out.push(...leg.slice(1));
        from = s.id;
      }
      if (out.length < 2) continue;
      const { path, index } = roundPath(out);
      go(ctx, { kind: "courier", party: [traveller(courier)], path, turn: { index, stay: 20 }, depart: departureOn(day, rng()), pace: WALK_PACE * COURIER_PACE, carries: [{ id: n.id, from: post.id }], purpose: `carrying great news from ${post.name} to the towns of ${realm.kingdoms[post.kingdom ?? ""]?.name ?? "the crown"}` });
    }
  }
}

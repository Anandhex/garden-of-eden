import { fromTransit } from "../realm/ledger.js";
import type { Journey } from "@garden-of-eden/shared";
import { timed } from "../../metrics/timing.js";
import { arriveHouseholds, type Catcher } from "../people/migration.js";
import type { LifeCtx } from "../people/step.js";
import { roadDataOf } from "./generateRoads.js";
import { encountersDay } from "./encounters.js";
import { exchangeNews } from "./exchange.js";
import { dayStartMinute, journeysOf, pruneJourneys } from "./journeys.js";
import { caravanTrips } from "./trips/caravan.js";
import type { TripCtx } from "./trips/common.js";
import { armyTrips } from "../war/march.js";
import { crowdTrips } from "./trips/crowds.js";
import { courierTrips } from "./trips/couriers.js";
import { kinTrips } from "./trips/kin.js";
import { occasionTrips } from "../commons/visits.js";
import { marketTrips } from "./trips/market.js";
import { officialsTrips } from "./trips/officials.js";
import { patrolTrips } from "./trips/patrol.js";
import { festivalPilgrims, pilgrimageTrips } from "./trips/pilgrimage.js";
import { reliefPilgrims } from "./trips/relief.js";
import { workTrips } from "./trips/work.js";

/**
 * The road's day (N26 Part E), part of everyone's day (people/world.ts `lifeDay`), realm-wide so that level of detail
 * never changes what happens: first the journeys that ended yesterday are dealt with (`roadArrivals`: the move applied, the
 * people home, the coin handed over, the delve fought), then, after the day's migrations set out, the day's trips go out
 * (`roadTrips`) and the day's stops swap news (`exchangeNews`).
 */

/** Deal with the journeys that finished before today. */
export function roadArrivals(ctx: LifeCtx, day: number, ensureCurrent: Catcher): void {
  const { realm, store } = ctx;
  const today = dayStartMinute(day);
  // Coin handed over when the clerk reaches the lord (or lost with the clerk).
  realm.transit = realm.transit.filter((t) => {
    if (!t.journey) return true;
    const j = journeysOf(realm).find((x) => x.id === t.journey);
    // A clerk who turned back brings the coin home again.
    if (j?.ended) {
      fromTransit(realm, `s:${t.from}`, t.amount, day, "taxes brought back");
      return false;
    }
    if (j && !(j.turn && j.turn.arrive < today)) return true;
    fromTransit(realm, `s:${t.to}`, t.amount, day);
    return false;
  });
  for (const j of journeysOf(realm)) {
    if (j.closed) continue;
    const over = j.ended ? Math.min(j.ended.minute, j.arrive) : j.arrive;
    if (over >= today) continue;
    j.closed = true;
    // An army comes to its field, not home (N110, war/march.ts); soldiers walking home from the war are home (N122).
    if (j.kind === "army" && j.id.startsWith("army:")) continue;
    const rows = j.party.filter((t) => !realm.figures[t.person]);
    if (j.move && !j.ended) arriveHouseholds(ctx, j, day, ensureCurrent);
    else {
      // Their place has lived the days they were away (with them away) before they are home.
      for (const site of new Set(rows.map((t) => store.people.get(t.person)?.site).filter((x): x is string => !!x))) ensureCurrent(site, day - 1);
      store.people.returnHome(rows.map((t) => t.person));
    }
    for (const t of j.party) {
      const f = realm.figures[t.person];
      if (f?.away === j.id) delete f.away;
    }
  }
}

/** The day's departures, then the day's swaps of news. */
export function roadTrips(ctx: LifeCtx, day: number, live: ReadonlySet<string>, ensureCurrent: Catcher): void {
  const { realm, store } = ctx;
  const tc: TripCtx = { realm, store, data: roadDataOf(realm), day, live, ensure: (site) => ensureCurrent(site, day - 1) };
  timed("road.trips", () => {
    marketTrips(tc);
    caravanTrips(tc);
    kinTrips(tc);
    // Kin come for a wedding, a birth or a sickbed (N104 D4).
    occasionTrips(tc);
    workTrips(tc);
    pilgrimageTrips(tc);
    festivalPilgrims(tc);
    reliefPilgrims(tc);
    crowdTrips(tc);
    patrolTrips(tc);
    officialsTrips(tc);
    courierTrips(tc);
    armyTrips(tc);
  });
  timed("road.encounters", () => encountersDay(realm, store, tc.data, day, tc.ensure));
  timed("road.news", () => exchangeNews(realm, day, store, (site) => void (live.has(site) && tc.ensure(site))));
  pruneJourneys(realm, dayStartMinute(day) + 1440);
}

export type { Journey };

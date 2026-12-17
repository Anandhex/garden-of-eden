import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { WorldStore } from "../db.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";
import { fodderWeek, fuelWeek, homesWeek, needsCtx, shortWeek } from "./week.js";
import { armsWeek, booksWeek, muckWeek } from "./extras.js";
import { kitWeek, spoilWeek } from "./kit.js";
import { extrasMarketWeek, marketWeek } from "./market.js";
import { thingsWeek } from "./things.js";
import { hidesWeek, soapWeek } from "./byproducts.js";
import { pestsWeek } from "./pests.js";
import { fraudWeek } from "./quality.js";
import "./heartbeats.js";

/**
 * Everything needs something (N105), the realm's day: each place on its own weekday, once it has been worked out to yesterday
 * (liveness/common.ts), so a lived and a caught-up place come out the same. Homes first (a leaking roof burns more wood), then fuel, light
 * and the forge, then fodder, then what a short week does to the place.
 */
export function needsDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.supply) return;
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("supply.week", () => {
      const c = needsCtx(realm, store, s, rows, day);
      c.pl.week = day;
      const leaking = homesWeek(c);
      thingsWeek(c);
      fuelWeek(c, leaking);
      const starved = fodderWeek(c);
      hidesWeek(c, starved);
      soapWeek(c);
      kitWeek(c);
      pestsWeek(c);
      spoilWeek(c, leaking);
      armsWeek(c);
      booksWeek(c, leaking);
      muckWeek(c);
      marketWeek(c);
      extrasMarketWeek(c);
      fraudWeek(c);
      shortWeek(c);
    });
  }
}

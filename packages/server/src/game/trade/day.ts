import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { WorldStore } from "../db.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { atWar } from "../realm/economy.js";
import { rowsAt } from "../realm/crowd.js";
import type { Realm } from "../realm/types.js";
import { marketDay } from "./market.js";
import { merchantsAt } from "./merchants.js";
import { tradeOf } from "./model.js";
import { placeWeek } from "./place.js";
import { seasonalDay } from "./seasonal.js";
import { shipsDay } from "./ship.js";

/**
 * The living economy's day (N94, game/trade/), run by the realm's day after the economy and the works: every place's market (arithmetic only),
 * the loads on the roads, then each place on its own weekday (wages, need, hoarding, fear, a mill, shops, merchants), and the harvest call.
 * TRADE=off turns it all off (prices fall back to the calendar's).
 */
export function tradeDay(realm: Realm, day: number, opts: { store?: WorldStore } = {}): void {
  if (!config.society.trade) return;
  const st = tradeOf(realm);
  const places = livedIn(realm);
  timed("trade.markets", () => {
    for (const s of places) marketDay(realm, s, day, atWar(realm, s));
  });
  timed("trade.ships", () => shipsDay(realm, opts.store, day));
  timed("trade.week", () => {
    for (const s of places) {
      if (!dueToday(s.id, day)) continue;
      const rows = opts.store && rowsAt(s.id) ? homeRows(realm, opts.store, s.id, day) : [];
      placeWeek(realm, opts.store, s, rows, day);
      if (opts.store && rows.length > 0) merchantsAt(realm, opts.store, s, rows, day);
    }
  });
  timed("trade.seasonal", () => seasonalDay(realm, opts.store, day));
  // A place given up has no market.
  for (const id of Object.keys(st.places)) if (!realm.settlements[id] || realm.settlements[id]!.abandoned) delete st.places[id];
}

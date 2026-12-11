import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { estatesMonth } from "./realm.js";
import { capMap, EST, estatesPart } from "./state.js";
import { estatesWeek } from "./week.js";
import "./heartbeats.js";

/**
 * Land, money and class (N97), the realm's day: each place on its own weekday (liveness/common.ts), read once it is worked out to
 * yesterday, so a lived and a caught-up place come out the same; the crowns' month every 28th day. The weekly sweep keeps the books small.
 */
export function estatesDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.estates) return;
  const e = estatesPart(realm);
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("estates.week", () => estatesWeek(realm, store, s, rows, day));
    // Households and wives no longer here are struck off this place's entries.
    const homes = new Set(rows.map((r) => `hh:${s.id}:${r.home}`));
    const ids = new Set(rows.map((r) => r.id));
    for (const k of Object.keys(e.purses)) if (k.startsWith(`hh:${s.id}:`) && !homes.has(k)) delete e.purses[k];
    for (const k of Object.keys(e.wed)) if (k.startsWith(`t_${s.id}_`) && !ids.has(k)) delete e.wed[k];
  }
  if (day % 28 === 0) timed("estates.month", () => estatesMonth(realm, day));
  if (day % 7 === 0) {
    capMap(e.purses, EST.maxPurses, (p) => p.week);
    capMap(e.ranks, EST.maxRanks, (r) => r.day);
    capMap(e.wed, 20000, (d) => d);
  }
}

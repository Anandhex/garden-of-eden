import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { heartbeatsDay } from "./heartbeat.js";
import { chronicleCopyDay } from "./log.js";
import { sampleDue, samplePlaces } from "./places.js";
import { yearReviewDay } from "./review.js";

/**
 * Reading the world (N92), the realm's day: run last in society/day.ts, after the legends, so the day's news is all there. It changes no
 * rule and rolls no dice: it counts yesterday's heartbeats, keeps the news of the last days for good, samples the places a dozen times a
 * year and writes the year's reviews on New Year's day. Each part is cheap (one grouped query over one day; the realm's 200 pieces of news;
 * one record a place a month).
 */
export function chronicleDay(realm: Realm, day: number, store?: WorldStore): void {
  const on = config.society;
  if (on.heartbeats) timed("chronicle.heartbeats", () => heartbeatsDay(realm, store, day));
  if (!on.chronicle || !store) return;
  timed("chronicle.copy", () => chronicleCopyDay(realm, store, day));
  if (sampleDue(day)) timed("chronicle.places", () => samplePlaces(realm, store, day));
  timed("chronicle.review", () => yearReviewDay(realm, store, day));
}

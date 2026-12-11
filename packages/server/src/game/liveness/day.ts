import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { dreamsDay } from "../dreams/day.js";
import { inspireDay } from "../legends/inspire.js";
import { rivalsDay } from "../rivals/day.js";
import { reportsDay } from "../reports/day.js";
import { tribesDay } from "../tribes/day.js";
import { seasonsDay } from "../seasons/day.js";
import { feastsDay } from "../feasts/day.js";
import { foundingDay } from "../founding/day.js";
import { gangsDay } from "../gangs/day.js";

/**
 * A world that runs itself (N82–N90), the realm's day, run by society/day.ts after the wild, outbreaks, disasters and exploration and before
 * the legends (so a warlord's march or a relic found today can become a legend today). Each part has its own switch in `config.society`.
 */
export function livenessDay(realm: Realm, day: number, opts: { store?: WorldStore; live?: ReadonlySet<string> } = {}): void {
  const store = opts.store;
  const on = config.society;
  // The wild first: tribes move, split, quarrel and march (N85), then what the places believe of it and what they do about it (N84).
  if (on.tribes && on.wild) timed("liveness.tribes", () => tribesDay(realm, day));
  if (on.reports && on.wild) timed("liveness.reports", () => reportsDay(realm, store, day));
  // The season's weather and what it does (N86), then the feasts and pilgrims of the year (N87).
  timed("liveness.seasons", () => seasonsDay(realm, store, day));
  if (on.feasts) timed("liveness.feasts", () => feastsDay(realm, store, day));
  if (!store) return;
  if (on.rivals) timed("liveness.rivals", () => rivalsDay(realm, store, day));
  if (on.dreams) timed("liveness.dreams", () => dreamsDay(realm, store, day));
  // Dreamers whose party is ready found new places (N83); gangs, the watch and the hunted (N88).
  if (on.founding && on.dreams && on.wild) timed("liveness.founding", () => foundingDay(realm, store, day));
  if (on.gangs && on.underworld) timed("liveness.gangs", () => gangsDay(realm, store, day));
  if (on.inspire && on.legends) timed("liveness.inspire", () => inspireDay(realm, store, day));
}

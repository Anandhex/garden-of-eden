import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { dreamsDay } from "../dreams/day.js";
import { inspireDay } from "../legends/inspire.js";
import { rivalsDay } from "../rivals/day.js";

/**
 * A world that runs itself (N82–N90), the realm's day, run by society/day.ts after the wild, outbreaks, disasters and exploration and before
 * the legends (so a warlord's march or a relic found today can become a legend today). Each part has its own switch in `config.society`.
 */
export function livenessDay(realm: Realm, day: number, opts: { store?: WorldStore; live?: ReadonlySet<string> } = {}): void {
  const store = opts.store;
  if (!store) return;
  const on = config.society;
  if (on.rivals) timed("liveness.rivals", () => rivalsDay(realm, store, day));
  if (on.dreams) timed("liveness.dreams", () => dreamsDay(realm, store, day));
  if (on.inspire && on.legends) timed("liveness.inspire", () => inspireDay(realm, store, day));
}

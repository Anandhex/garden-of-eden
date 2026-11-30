import { config } from "../../config.js";
import { policyAt, policyOf } from "../realm/policy.js";
import { reachesAt } from "../realm/log.js";
import type { Realm } from "../realm/types.js";

/**
 * Hope among the slaves of a place (N59 decision 1), 0..1, worked out in the realm's day and written to the place's `SiteDay`, so the
 * escape rule in the place's own day reads only its rows and its conditions: a free kingdom that shelters runaways from this kingdom,
 * and news of escapes and liberation raids that has reached the place in the last season (one escape makes the next likelier).
 */
export function hopeAt(realm: Realm, site: string, day: number): number {
  if (!config.society.runaways) return 0;
  const s = realm.settlements[site];
  const k = s?.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (!s || !k || !k.laws.slavery) return 0;
  let hope = 0;
  for (const other of Object.values(realm.kingdoms)) {
    if (other.id === k.id || other.fallen || other.laws.slavery) continue;
    if (policyOf(realm, other.id, `runaways:${k.id}`, day) === "shelter") hope = Math.max(hope, 0.3);
  }
  const season = Math.max(4, Math.round(config.daysPerYear / 4));
  for (const n of realm.news) {
    if (day - n.day > season || (n.kind !== "escape" && n.kind !== "liberation")) continue;
    const at = reachesAt(realm, n, site);
    if (at !== null && at <= day) hope += n.kind === "liberation" ? 0.25 : 0.1;
  }
  return Math.min(1, Math.round(hope * 100) / 100);
}

/** The order laws of a place's kingdom that its own day reads (N58): a curfew from dusk, a crackdown by the watch. */
export function orderAt(realm: Realm, site: string, day: number): { curfew: boolean; crackdown: boolean } {
  if (!config.society.unrest) return { curfew: false, crackdown: false };
  return { curfew: policyAt(realm, site, "curfew", day) === "dusk", crackdown: policyAt(realm, site, "crackdown", day) === "on" };
}

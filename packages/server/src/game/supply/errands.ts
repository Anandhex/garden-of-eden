import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { THING_PARTS } from "./things.js";
import { count, NE, peekNeeds, r1 } from "./state.js";

/**
 * N105 third cut: board jobs for a place's wants (boardjobs/errand.ts). A town posts for firewood when its woodpiles run low in the cold
 * months, and for hands to mend its pier, a boat or a cart when one is out of use. The player or a party does the work, and the place's
 * stores and things change for it.
 */

/** Does the place want this errand today? */
export function supplyWants(realm: Realm, site: string, what: "firewood" | "mend", day: number): boolean {
  if (!config.society.supply) return false;
  const pl = peekNeeds(realm)?.places[site];
  if (!pl) return false;
  if (what === "firewood") {
    const season = seasonOf(day);
    const homes = Object.keys(pl.homes).length;
    return (season === "autumn" || season === "winter") && homes > 0 && pl.wood < homes * NE.hearth() * 4;
  }
  return Object.values(pl.things ?? {}).some((t) => t.broken !== undefined);
}

/** What the errand did, in words, or null when there was nothing left to do. */
export function supplyErrandDone(realm: Realm, site: string, what: "firewood" | "mend"): string | null {
  const pl = peekNeeds(realm)?.places[site];
  const s = realm.settlements[site];
  if (!pl || !s) return null;
  if (what === "firewood") {
    const loads = Math.max(10, Object.keys(pl.homes).length * NE.hearth());
    pl.wood = r1(pl.wood + loads);
    count(realm, "errand-firewood");
    return `cut and carried ${Math.round(loads)} loads of firewood for ${s.name}`;
  }
  const broken = Object.entries(pl.things ?? {})
    .filter(([, t]) => t.broken !== undefined)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))[0];
  if (!broken) return null;
  const [, t] = broken;
  const k = t.brokenPart ?? 0;
  t.c[k] = 70;
  delete t.broken;
  delete t.brokenPart;
  t.mended = { day: realm.day, part: k };
  count(realm, "errand-mend");
  return `helped put back the ${THING_PARTS[t.kind][k]!.name} of ${t.kind === "pier" ? `the pier at ${s.name}` : `a ${t.kind} of ${s.name}`}`;
}

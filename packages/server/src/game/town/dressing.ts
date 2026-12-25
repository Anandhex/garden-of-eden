import { layDressing, layYards, packDressing, type PackedDressing, type PlaceKind, type Yards } from "@garden-of-eden/shared/view";
import type { CrowdMap } from "@garden-of-eden/shared";
import type { SiteMap } from "../../web/sites.js";
import { cultureAt } from "../culture/model.js";
import { stageOf } from "../occasions/ground.js";
import type { Realm } from "../realm/types.js";
import { careOf } from "../upkeep/model.js";

/**
 * What stands about in a place (N131): the yards behind its houses, which are there for good and which its people walk round, and what comes
 * and goes with its wealth, the upkeep of its streets (N71) and the season. Worked out by the shared view/dressing.ts from the map and the
 * settlement; for drawing, but for the one thing the crowd is told: which tiles a fence or a woodpile stands on.
 */

/** What of a settlement decides its yards: another people build their own way, whoever rules them. */
function kindOf(realm: Realm, site: string): PlaceKind | null {
  const s = realm.settlements[site];
  if (!s) return null;
  const species = s.species && s.species !== "human" ? s.species : null;
  return { culture: species ?? cultureAt(realm, site)?.template ?? "", terrain: s.terrain, size: s.kind };
}

const yards = new WeakMap<object, { key: string; yards: Yards }>();
/** A place's yards: worked out once for a map (its stage is one object to a map) and a people. */
export function yardsOf(realm: Realm, site: string, map: SiteMap): Yards | null {
  const p = kindOf(realm, site);
  if (!p) return null;
  const stage = stageOf(realm, site, map);
  const key = `${p.culture}|${p.terrain}|${p.size}`;
  const hit = yards.get(stage);
  if (hit?.key === key) return hit.yards;
  const made = layYards(map, stage, p);
  yards.set(stage, { key, yards: made });
  return made;
}

const today = new WeakMap<Yards, { key: string; dressing: PackedDressing }>();
/** Everything that stands about in a place now: the same object until something in it changes. */
export function dressingOf(realm: Realm, site: string, map: SiteMap, now: { season: string; snow: boolean }): PackedDressing | null {
  const s = realm.settlements[site];
  const p = kindOf(realm, site);
  const y = yardsOf(realm, site, map);
  if (!s || !p || !y) return null;
  // In steps, so the place is not laid out again for every day's small change.
  const wealth = Math.round(Math.max(0, Math.min(1, s.prosperity / 100)) * 10) / 10;
  const care = Math.round(Math.max(0, Math.min(1, careOf(s) / 100)) * 20) / 20;
  const key = `${wealth}|${care}|${now.season}|${now.snow}`;
  const hit = today.get(y);
  if (hit?.key === key) return hit.dressing;
  const dressing = packDressing(layDressing(map, stageOf(realm, site, map), y, { ...p, wealth, care, season: now.season, snow: now.snow }));
  today.set(y, { key, dressing });
  return dressing;
}

const fenced = new WeakMap<CrowdMap, { blocked: ReadonlySet<number>; map: CrowdMap }>();
/** The map a place's people walk, with its yards on it: the same object for the same yards. */
export function withYards(ground: CrowdMap, realm: Realm, site: string, map: SiteMap): CrowdMap {
  const blocked = yardsOf(realm, site, map)?.blocked;
  if (!blocked || blocked.size === 0) return ground;
  const hit = fenced.get(ground);
  if (hit?.blocked === blocked) return hit.map;
  const made = { ...ground, blocked };
  fenced.set(ground, { blocked, map: made });
  return made;
}

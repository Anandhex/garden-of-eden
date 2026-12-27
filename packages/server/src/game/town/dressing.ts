import { LAMP_PROPS, LASTING, PROPS, STANDING, layDressing, layYards, packDressing, pavedTiles, type CityNow, type PackedDressing, type PlaceKind, type Yards } from "@garden-of-eden/shared/view";
import type { CrowdMap } from "@garden-of-eden/shared";
import type { SiteMap } from "../../web/sites.js";
import { cultureAt } from "../culture/model.js";
import { fineShops } from "../fine/view.js";
import { mageLight } from "../magic/light.js";
import { openHouses, peekTable } from "../table/state.js";
import { stageOf } from "../occasions/ground.js";
import type { Realm } from "../realm/types.js";
import { careOf } from "../upkeep/model.js";

/**
 * What stands about in a place (N133): the yards behind its houses, which are there for good and which its people walk round, and what comes
 * and goes with its wealth, the upkeep of its streets (N71) and the season. Worked out by the shared view/dressing.ts from the map and the
 * settlement; for drawing, but for the one thing the crowd is told: which tiles a fence or a woodpile stands on.
 */

/** What of a settlement decides its yards: another people build their own way, whoever rules them. */
function kindOf(realm: Realm, site: string): PlaceKind | null {
  const s = realm.settlements[site];
  if (!s) return null;
  const species = s.species && s.species !== "human" ? s.species : null;
  return { culture: species ?? cultureAt(realm, site)?.template ?? "", terrain: s.terrain, size: s.kind, ...(s.calling ? { calling: s.calling } : {}) };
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

/** What a town or a city shows of its calling, its shops and its magic (N135). */
function cityOf(realm: Realm, site: string): CityNow {
  const s = realm.settlements[site];
  return {
    ...(s?.calling ? { calling: s.calling } : {}),
    magic: mageLight(realm, site),
    shops: fineShops(realm, site).map((x) => ({ b: x.b, kind: x.kind })),
    coffee: openHouses(peekTable(realm, site)).filter((h) => h.kind === "coffee_house").map((h) => h.lot),
  };
}

/** The lamps that stand in a place's streets and squares, and the light each gives. */
export function streetLights(d: PackedDressing | null): Array<{ x: number; y: number; kind: "lamp" | "magic" }> {
  return (d?.at ?? []).flatMap((p) => {
    const kind = LAMP_PROPS[d!.kinds[p[0]!] as keyof typeof LAMP_PROPS];
    return kind ? [{ x: p[1]!, y: p[2]!, kind }] : [];
  });
}

const paved = new WeakMap<object, Set<number>>();
/** Is this tile of a place's streets laid with stone (N135)? */
export function pavedOf(realm: Realm, site: string, map: SiteMap): ReadonlySet<number> {
  const stage = stageOf(realm, site, map);
  return paved.get(stage) ?? paved.set(stage, pavedTiles(map, realm.settlements[site]?.kind ?? "")).get(stage)!;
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
  const city = cityOf(realm, site);
  const key = `${wealth}|${care}|${now.season}|${now.snow}|${JSON.stringify(city)}`;
  const hit = today.get(y);
  if (hit?.key === key) return hit.dressing;
  const dressing = packDressing(layDressing(map, stageOf(realm, site, map), y, { ...p, wealth, care, season: now.season, snow: now.snow, city }));
  today.set(y, { key, dressing });
  return dressing;
}

const fenced = new WeakMap<CrowdMap, { yards: Yards; map: CrowdMap }>();
/** The map a place's people walk, with its yards on it, and what the places they work at must leave free: the same object for the same yards. */
export function withYards(ground: CrowdMap, realm: Realm, site: string, map: SiteMap): CrowdMap {
  const y = yardsOf(realm, site, map);
  if (!y) return ground;
  const hit = fenced.get(ground);
  if (hit?.yards === y) return hit.map;
  const { w } = ground;
  const kept = new Set<number>();
  for (const q of y.props) if (PROPS[q.k].round > 0) kept.add(Math.floor(q.y) * w + Math.floor(q.x));
  const { spots } = stageOf(realm, site, map);
  for (const [id, s] of Object.entries(spots)) if (STANDING.has(id) || LASTING.includes(id)) for (let j = s.y; j < s.y + s.h; j++) for (let i = s.x; i < s.x + s.w; i++) kept.add(j * w + i);
  const made: CrowdMap = { ...ground, ...(y.blocked.size > 0 ? { blocked: y.blocked } : {}), set: { kept, ...(spots.stalls ? { stalls: spots.stalls } : {}), ...(spots.well ? { well: spots.well } : {}) } };
  fenced.set(ground, { yards: y, map: made });
  return made;
}

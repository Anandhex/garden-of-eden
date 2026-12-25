/**
 * What grows on a patch of land (N129): the art says what each tile is, the host says what country it lies in and whose, and the shared rules
 * (nature/flora.ts) say which plant that makes it. A settlement's own trees and gardens are its people's; the fields grow what is sown.
 */
import { countryTerrain, cropFlora, floraFor, floraIndex, underFor, tileOf, valueNoise, warmthAt, type FloraLand, type FloraTile } from "@garden-of-eden/shared";
import { OBJECT_IDS, TERRAIN_IDS } from "@garden-of-eden/shared/view";
import { cultureAt } from "../game/culture/model.js";
import { REALM_H } from "../game/realm/generate.js";
import type { Realm } from "../game/realm/types.js";
import { roadDataOf } from "../game/road/generateRoads.js";
import type { ViewHost } from "./host.js";

/** The country at a place, as plants feel it. */
export interface FloraCountry {
  seed: number;
  land: FloraLand;
  /** 0 the far north to 1 the far south. */
  warm: number;
  /** The nearest people's way (a culture template). */
  folk?: string;
}

/** The country at a tile of the land; a settlement's id asks for the country it stands in. */
export function floraCountry(realm: Realm, at: { x: number; y: number } | string): FloraCountry {
  const own = typeof at === "string" ? realm.settlements[at] : undefined;
  const x = own ? tileOf(own.pos.x) : typeof at === "string" ? 0 : at.x;
  const y = own ? tileOf(own.pos.y) : typeof at === "string" ? 0 : at.y;
  // Whose country: the nearest settlement's, its border wandering.
  let site = own?.id;
  if (!site) {
    const wx = x + ((valueNoise(realm.seed + 41, x, y, 500) - 512) * 300) / 512;
    const wy = y + ((valueNoise(realm.seed + 43, x, y, 500) - 512) * 300) / 512;
    let best = Infinity;
    for (const s of Object.values(realm.settlements)) {
      const d = (tileOf(s.pos.x) - wx) ** 2 + (tileOf(s.pos.y) - wy) ** 2;
      if (d < best) (best = d), (site = s.id);
    }
  }
  const folk = site ? cultureAt(realm, site)?.template : undefined;
  const terrain = own?.terrain ?? countryTerrain(roadDataOf(realm), x, y);
  const land = (terrain === "plains" && folk === "steppe" ? "steppe" : terrain) as FloraLand;
  return { seed: realm.seed, land, warm: warmthAt(y, tileOf(REALM_H), land, folk), ...(folk ? { folk } : {}) };
}

const T = (id: string) => (TERRAIN_IDS as readonly string[]).indexOf(id);
const O = (id: string) => (OBJECT_IDS as readonly (string | null)[]).indexOf(id);
const GROUND = new Map<number, FloraTile>([
  [T("terrain/grass"), "grass"], [T("terrain/hill"), "hill"], [T("terrain/marsh"), "marsh"], [T("terrain/sand"), "sand"], [T("terrain/water"), "water"], [T("terrain/field"), "field"],
  [T("terrain/snow"), "snow"], [T("terrain/scree"), "scree"], [T("terrain/ash"), "ash"], [T("terrain/heath"), "heath"], [T("terrain/dry"), "dry"], [T("terrain/red"), "red"],
  [T("terrain/path"), "way"], [T("terrain/road"), "way"], [T("terrain/bridge"), "way"], [T("terrain/ford"), "way"],
]);
const OBJECT = new Map<number, FloraTile>([[O("props/tree"), "tree"], [O("props/rock"), "rock"], [O("props/reeds"), "reeds"], [O("buildings/wall"), "house"], [O("buildings/door"), "way"]]);

/** A tile of the art as plants see it: `town` on a settlement's own map, `built` under a building. */
export function floraTile(ground: number, object: number, town = false, built = false): FloraTile {
  if (built) return "house";
  const o = object ? (OBJECT.get(object) ?? "none") : undefined;
  const t = o ?? GROUND.get(ground) ?? "none";
  return !town ? t : t === "tree" ? "towntree" : GREEN.has(t) ? "town" : t;
}

/** What lies between a settlement's houses, whatever its land's ground (N131). */
const GREEN: ReadonlySet<FloraTile> = new Set<FloraTile>(["grass", "sand", "snow", "dry"]);
/** The ground trees and stones stand on out in a land (N131), and what lies between the houses of its places; where a land says nothing, grass. */
const STANDS_ON: Partial<Record<FloraLand, number>> = { desert: T("terrain/sand"), snow: T("terrain/snow"), mountain: T("terrain/hill"), moor: T("terrain/heath"), volcanic: T("terrain/ash"), badlands: T("terrain/red"), steppe: T("terrain/dry") };
const VILLAGE_GREEN: Partial<Record<FloraLand, number>> = { desert: T("terrain/sand"), snow: T("terrain/snow"), badlands: T("terrain/dry") };
const GRASS = T("terrain/grass");

/** The ground of a patch in its own land: the art's grass under trees, stones and houses becomes the land's. `own`: the tile is a settlement's. */
export function landGround(host: Pick<ViewHost, "country">, at: { x: number; y: number } | string): (ground: number, object: number, own: boolean) => number {
  const land = host.country?.(at)?.land;
  const out = land && STANDS_ON[land];
  const home = land && VILLAGE_GREEN[land];
  if (!out && !home) return (g) => g;
  return (g, o, own) => (g !== GRASS ? g : own ? (home ?? g) : o !== 0 ? (out ?? g) : g);
}

const WILD_GROUND: ReadonlySet<number> = new Set(["terrain/grass", "terrain/hill", "terrain/sand", "terrain/snow", "terrain/scree", "terrain/ash", "terrain/heath", "terrain/dry", "terrain/red"].map(T));
const LAND_GROUND: ReadonlySet<number> = new Set(Object.values(STANDS_ON));
const STANDING: ReadonlySet<number> = new Set([O("props/tree"), O("props/rock")]);

/**
 * Trees and stones take the ground they stand among (N134): the most of what lies open round them in the patch, so a birch on the heath has no
 * square of snow under it. Only where `landGround` gave them their land's own.
 */
export function seatGround(ground: number[], objects: readonly number[], w: number): void {
  const was = [...ground];
  const h = ground.length / w;
  was.forEach((g, n) => {
    if (!STANDING.has(objects[n]!) || !LAND_GROUND.has(g)) return;
    for (let r = 1; r <= 2; r++) {
      const seen = new Map<number, number>();
      for (let j = Math.max(0, ((n / w) | 0) - r); j <= Math.min(h - 1, ((n / w) | 0) + r); j++)
        for (let i = Math.max(0, (n % w) - r); i <= Math.min(w - 1, (n % w) + r); i++) {
          const q = j * w + i;
          if (!objects[q] && WILD_GROUND.has(was[q]!)) seen.set(was[q]!, (seen.get(was[q]!) ?? 0) + 1);
        }
      if (seen.size === 0) continue;
      const most = Math.max(...seen.values());
      if (seen.get(g) !== most) ground[n] = [...seen].find(([, k]) => k === most)![0];
      return;
    }
  });
}

/** The plants of a patch, or nothing where the host knows of no country. `crops` holds what is sown by "x,y", `stages` how it stands. */
export function patchFlora(host: Pick<ViewHost, "country">, at: { x0: number; y0: number; w: number; h: number; site?: string }, tiles: FloraTile[], stages?: ReadonlyMap<string, number>, crops?: ReadonlyMap<string, string>): { flora?: number[]; under?: number[]; land?: string } {
  const c = host.country?.(at.site ?? { x: at.x0 + (at.w >> 1), y: at.y0 + (at.h >> 1) });
  if (!c || tiles.every((t) => t === "none")) return {};
  const crop = (x: number, y: number): number | undefined => {
    const stage = stages?.get(`${x},${y}`);
    if (stage === undefined) return undefined;
    const what = crops?.get(`${x},${y}`);
    // An orchard: its trees in rows, grass between them.
    if (what === "fruit") return x % 4 === 0 && y % 4 === 0 && stage < 10 ? orchardTree(c, x, y) : 0;
    return cropFlora(what, stage);
  };
  const ask = { ...c, x0: at.x0, y0: at.y0, w: at.w, h: at.h, tiles, crop };
  const flora = floraFor(ask);
  return { flora, under: underFor(ask, flora), land: c.land };
}

/** What a plot of fruit is planted with, by how warm it is. */
const ORCHARDS: Array<[warmTo: number, trees: string[]]> = [[0.62, ["apple", "apple", "pear", "plum"]], [0.75, ["pear", "quince", "almond", "plum"]], [2, ["olive", "fig", "almond", "olive"]]];
function orchardTree(c: FloraCountry, x: number, y: number): number {
  const row = ORCHARDS.find((o) => c.warm < o[0])![1];
  return floraIndex(row[valueNoise(c.seed + 47, x, y, 24) >> 8]!);
}

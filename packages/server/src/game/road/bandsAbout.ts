import type { RoadPoint, Territory } from "@garden-of-eden/shared";
import { knob } from "../../catalog/tuning.js";
import { streamFor } from "../dice.js";
import type { Pack } from "../realm/types.js";
import type { Town } from "../town.js";
import { bandsIn } from "../wild/bands.js";
import { cellAt, neighbours } from "../wild/cells.js";
import { peekWild } from "../wild/state.js";
import { landOf } from "./ground.js";
import { hourlyChance } from "./hostiles.js";
import { statePois } from "./wildPlaces.js";

/**
 * The wild's bands on the land round the player (N125). N79 keeps every wolf pack, bear, goblin band and kelpie as rows in a land cell of
 * 2,048 tiles, but only the packs of a stretch of road ever came out on the map, so off the road the player met nothing. Here the bands of
 * the cell the player walks in, those of the cells next to it that range over, and a pack by its lair, may cross the player's way: a roll
 * for each a game hour (420 tiles), at most once a day for each, and one lot at a time. What comes is that very band's own beasts.
 *
 * They do not come straight on. They draw near and stop, and the player is told what they see: by day they notice someone only close by,
 * so there is time to go round or to go for them; at night those that hunt come on. What does not hunt people only looks back.
 */

/** Share of its chance a band of a neighbouring cell has. */
const NEXT_DOOR = knob("road.band_next_door", 0.4, [0, 1], "How often a wild band of the next land cell crosses the player's way, as a share of one of the cell they are in.");
/** Everything's chance, up or down. */
const RATE = knob("road.band_rate", 1, [0, 4], "How often the wild's bands cross the player's way off in the country (1: as written).");
/** Tiles from a settlement's edge within which none come: the last houses are safe. */
export const SAFE = 90;
/** Tiles from its lair a pack by a place roams, off the road. */
const LAIR_RANGE = 700;
/** They stop this far off and watch. */
export const WATCH = 12;
/** By day they notice someone this close. */
export const NOTICE = 7;
/** Where they turn up: past the edge of what is seen. */
export const BAND_NEAR = 34;
export const BAND_FAR = 48;

/** Lives in water too deep to meet from the bank. */
const DEEP = new Set(["sea_serpent", "river_wyrm"]);
/** About after dark only. */
const NIGHT = new Set(["skeleton", "ghoul", "wight", "wisp", "black_dog"]);
const BEASTS = new Set(["wolf", "bear", "boar", "spider", "lynx"]);

export const isBandId = (id: string): boolean => id.startsWith("band:");

/** The chance in a game hour that a band of a species crosses the player's way. */
export function bandChance(species: string, hour: number): number {
  if (BEASTS.has(species)) return hourlyChance("pack", species === "lynx" ? "wolf" : species, hour, "clear");
  const night = hour >= 20 || hour < 5;
  if (NIGHT.has(species)) return night ? 0.4 : 0.02;
  return night ? 0.3 : hour >= 17 || hour < 7 ? 0.35 : 0.2;
}

/** The bands that may be met at a point, with their share of the chance. */
export function bandsAbout(town: Town, at: RoadPoint): Array<{ pack: Pack; share: number }> {
  const realm = town.world.realm;
  if (!realm) return [];
  const out: Array<{ pack: Pack; share: number }> = [];
  const st = peekWild(realm);
  const cell = st ? cellAt(st.cells, at.x, at.y) : undefined;
  if (st && cell) {
    for (const p of bandsIn(realm, cell.id)) out.push({ pack: p, share: 1 });
    for (const n of neighbours(st.cells, cell)) for (const p of bandsIn(realm, n.id)) out.push({ pack: p, share: NEXT_DOOR() });
  }
  for (const l of statePois(realm, landOf(realm).data)) {
    if (l.kind !== "lair" || Math.abs(l.x - at.x) > LAIR_RANGE || Math.abs(l.y - at.y) > LAIR_RANGE) continue;
    const p = realm.packs[l.ref];
    if (p) out.push({ pack: p, share: 1 });
  }
  return out.filter((x) => x.pack.count > 0 && !DEEP.has(x.pack.species) && !!town.templates[x.pack.species]).sort((a, b) => (a.pack.id < b.pack.id ? -1 : 1));
}

/** Is a settlement, or anything else laid on the land, too near for them to come? */
export function settledNear(town: Town, at: RoadPoint, r = SAFE): boolean {
  const land = landOf(town.world.realm!);
  const near = (b: { x0: number; y0: number; x1: number; y1: number }) => at.x >= b.x0 - r && at.x <= b.x1 + r && at.y >= b.y0 - r && at.y <= b.y1 + r;
  for (const p of land.placed.values()) if (near(p)) return true;
  return land.data.footprints.some(near);
}

/** The band that comes out this game hour, as a territory of its own, or null. */
export function bandThisHour(town: Town): Territory | null {
  const realm = town.world.realm;
  const road = town.world.player.road;
  if (!realm || !road || Object.values(town.roadCreatures).some((c) => !c.outcome) || settledNear(town, road)) return null;
  const { day, hour } = town.world;
  for (const { pack, share } of bandsAbout(town, road)) {
    const id = `band:${pack.id}`;
    // Met today already, here or on its own stretch of road or at its lair: once a day is enough. And one worn down keeps to its den.
    if ([id, `lair:${pack.id}`].some((k) => road.met[k] === day) || Object.entries(road.met).some(([k, d]) => d === day && k.split("#")[0] === `pack:${pack.id}`)) continue;
    if (pack.near && pack.count < Math.ceil(pack.cap * 0.6)) continue;
    if (streamFor(realm.seed, "band-out", pack.id, day, hour)() >= bandChance(pack.species, hour) * share * RATE()) continue;
    return { id, kind: "pack", owner: pack.id, road: "", t0: 0, t1: 0, width: 0, near: pack.near };
  }
  return null;
}

/** The most of a band that come at once: enough to fear, not more than someone of the player's standing could live through. */
export const bandParty = (town: Town): number => 2 + Math.floor(town.world.player.level / 2) + town.companions().length;

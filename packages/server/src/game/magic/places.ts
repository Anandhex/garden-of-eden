import type { RoadData } from "@garden-of-eden/shared";
import { unitFor } from "../dice.js";
import { roadDataOf } from "../road/generateRoads.js";
import type { Realm } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Magical places (N51 decision 5): where magic is strong and where it is wrong. They are the old places the land already has (N26F's
 * roadside places, N27's places in the wilds), not new ones:
 * - **ley stones:** every ring of standing stones beside a road sits on a ley line; the place nearer it draws on it (all schools a little
 *   stronger there).
 * - **cursed ruins:** about one ruin in three is cursed (seeded by its id): forbidden schools are strong near it, healing and growth weak;
 *   searching it is dangerous, and a forbidden book may lie in it.
 * - **wild magic:** standing stones out in the deep wilds (off the road, N27) answer anyone gifted who draws on them, but not tamely.
 */
export type MagicPlaceKind = "ley" | "cursed" | "wild";

export interface MagicPlace {
  /** The road or wild place's own id (`stones:<road>:<t>`, `ruin:…`, `w:…`). */
  id: string;
  kind: MagicPlaceKind;
  name: string;
  /** The settlement it lies nearer (null in the wilds). */
  near: string | null;
}

/** Share of ruins that are cursed. */
export const CURSED_SHARE = knob("magic.cursed_share", 0.34, [0, 1], "Share of ruins that are cursed.");
/** What a near place adds to a school's strength (magicAt is 0.5..2). */
export const LEY_BOOST = knob("magic.ley_boost", 0.3, [0, 1], "What a near place adds to a school's strength (magicAt is 0.5..2).");
export const CURSE_BOOST = knob("magic.curse_boost", 0.5, [0, 1], "CURSE_BOOST in game/magic/places.ts");
export const CURSE_DRAIN = knob("magic.curse_drain", 0.3, [0, 1], "CURSE_DRAIN in game/magic/places.ts");
/** Schools a curse feeds, and schools it starves. */
const FED_BY_CURSE = new Set(["necromancy", "blood", "illusion"]);
const STARVED_BY_CURSE = new Set(["healing", "growth"]);

export const isCursed = (seed: number, placeId: string): boolean => unitFor(seed, "cursed", placeId) < CURSED_SHARE();
/** Stones off the road (a wild place, N27) are wild magic; stones by the road are a ley stone. */
export const isWildStone = (placeId: string): boolean => placeId.startsWith("w:");

const cache = new WeakMap<RoadData, MagicPlace[]>();

/** The realm's magical places, from its road data (cached with it: the road data is rebuilt only when the map changes). */
export function magicPlacesOf(realm: Realm): MagicPlace[] {
  const data = roadDataOf(realm);
  const hit = cache.get(data);
  if (hit) return hit;
  const len = new Map(data.roads.map((r) => [r.id, { a: r.a, b: r.b, length: r.length }]));
  const out: MagicPlace[] = [];
  for (const pl of data.places) {
    if (pl.kind !== "stones" && pl.kind !== "ruin") continue;
    if (pl.kind === "ruin" && !isCursed(realm.seed, pl.id)) continue;
    const r = len.get(pl.road);
    const near = r ? (pl.t < r.length / 2 ? r.a : r.b) : null;
    out.push({ id: pl.id, kind: pl.kind === "stones" ? "ley" : "cursed", name: pl.kind === "stones" ? "standing stones on a ley line" : "a cursed ruin", near });
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  cache.set(data, out);
  return out;
}

/** The magical places near a settlement. */
export const magicPlacesNear = (realm: Realm, site: string): MagicPlace[] => magicPlacesOf(realm).filter((m) => m.near === site);

/** What the places near a settlement add to (or take from) a school's strength there. */
export function placeMagic(realm: Realm, site: string, school: string): number {
  const near = magicPlacesNear(realm, site);
  const leys = near.filter((m) => m.kind === "ley").length;
  const ley = leys === 0 ? 0 : leys === 1 ? LEY_BOOST() : LEY_BOOST() * 1.5;
  const cursed = near.some((m) => m.kind === "cursed");
  return ley + (cursed && FED_BY_CURSE.has(school) ? CURSE_BOOST() : 0) - (cursed && STARVED_BY_CURSE.has(school) ? CURSE_DRAIN() : 0);
}

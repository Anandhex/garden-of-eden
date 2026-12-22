import { siteMap, type SiteMap } from "../../web/sites.js";
import type { Building } from "../../web/map.js";
import { streamFor, type Rng } from "../dice.js";
import type { Realm, Settlement } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * A fire on a place's real map (N62 decision 2): its buildings are a graph by distance; the fire starts in one and each hour spreads to
 * its neighbours by how close they stand and what they're built of (hovels and cottages of wood, halls and temples of stone), faster on
 * a dry or windy day; the townsfolk near it fight it, more of them in a bigger place but never more than can reach. A crowded town burns
 * more than a hamlet because its houses stand close and are wooden. Worked out at hour grain in one go (tens of buildings: cheap), the
 * same for a lived place and one caught up.
 */

/** How readily a building catches, by what it is. */
export function material(b: Pick<Building, "kind" | "style">): number {
  if (b.kind === "house") return b.style === "hovel" ? 1.3 : b.style === "merchant" ? 0.6 : b.style === "craft" ? 0.9 : 1;
  if (b.kind === "smithy" || b.kind === "inn" || b.kind === "market" || b.kind === "stable") return 0.9;
  if (b.kind === "temple" || b.kind === "palace" || b.kind === "manor" || b.kind === "hall" || b.kind === "keep" || b.kind === "castle") return 0.3;
  return 0.7;
}

/** Tiles between two buildings' walls (0: touching). */
export function gap(a: Pick<Building, "x" | "y" | "w" | "h">, b: Pick<Building, "x" | "y" | "w" | "h">): number {
  const gx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const gy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.max(gx, gy);
}

/** Sparks carry this many tiles at most. */
export const REACH = knob("disaster.reach", 6, [0, 24], "Sparks carry this many tiles at most.", { int: true });
/** An hour's chance to catch from a burning neighbour that touches it, on an ordinary day. */
export const CATCH = knob("disaster.catch", 0.5, [0, 1], "An hour's chance to catch from a burning neighbour that touches it, on an ordinary day.");
/** Hours a building burns before it is a shell. */
export const BURN_HOURS = knob("disaster.burn_hours", 3, [0, 12], "Hours a building burns before it is a shell.", { int: true });

export interface FireConditions {
  /** 1 on an ordinary day; more when it hasn't rained, in a drought, in a storm's wind. */
  dry: number;
  /** Townsfolk fighting it with buckets. */
  fighters: number;
  /** The building it starts in (an index on the map), or the forge, the inn's kitchen or a house by the dice. */
  start?: number;
}

export interface FireResult {
  burned: number[];
  houses: number;
  of: number;
  start: number;
  startKind: string;
}

/** The townsfolk who can reach a fire and fight it: a share of the people, a few at least, never more than a crowd round a few houses. */
export const fightersOf = (s: Pick<Settlement, "population">): number => Math.max(2, Math.min(8, Math.round(s.population * 0.04)));

/** Jobs that are first to the buckets: those who work with water, fire and their hands, and the watch. */
export const BUCKET_JOBS = ["guard", "smith", "labourer", "porter", "carpenter", "farmer", "stablehand"] as const;

/** Which buildings a spark from each can reach. */
export function neighboursOf(bs: SiteMap["buildings"]): number[][] {
  const near: number[][] = bs.map(() => []);
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (gap(bs[i]!, bs[j]!) <= REACH()) {
    near[i]!.push(j);
    near[j]!.push(i);
  }
  return near;
}

/** One hour of a fire: what catches from what burns, what the bucket line puts out, what has burned to a shell. */
export function burnHour(bs: SiteMap["buildings"], near: number[][], lit: Map<number, number>, done: Set<number>, hour: number, cond: Pick<FireConditions, "dry" | "fighters">, rng: Rng): void {
  // The bucket line: the fighters gather over the first hours and spread over what's burning; each burning building may be put out.
  const fighting = cond.fighters * Math.min(1, (hour + 1) / 3);
  const douse = Math.min(0.3, fighting / (30 * lit.size));
  for (const [i, h] of [...lit]) {
    for (const j of near[i]!) {
      if (lit.has(j) || done.has(j)) continue;
      const g = gap(bs[i]!, bs[j]!);
      if (rng() < (CATCH() * cond.dry * material(bs[j]!)) / (1 + g * g / 4)) lit.set(j, 0);
    }
    if (rng() < douse) {
      lit.delete(i);
      if (h >= 1) done.add(i);
      continue;
    }
    if (h + 1 >= BURN_HOURS()) {
      lit.delete(i);
      done.add(i);
    } else lit.set(i, h + 1);
  }
}

/** Where a fire of its own accord begins: the forge, the inn's kitchen, or a house by the dice. */
export function whereItStarts(bs: SiteMap["buildings"], rng: Rng): number {
  const forge = bs.findIndex((b) => b.kind === "smithy");
  const inn = bs.findIndex((b) => b.kind === "inn");
  const houses = bs.map((b, i) => ({ b, i })).filter((x) => x.b.kind === "house");
  return forge >= 0 && rng() < 0.4 ? forge : inn >= 0 && rng() < 0.3 ? inn : (houses[Math.floor(rng() * houses.length)]?.i ?? 0);
}

export function spreadFire(realm: Realm, s: Settlement, day: number, cond: FireConditions): FireResult {
  const m = siteMap(s, "village", realm);
  const bs = m.buildings;
  const rng = streamFor(realm.seed, "fire", s.id, day);
  const near = neighboursOf(bs);
  const start = cond.start ?? whereItStarts(bs, rng);
  const lit = new Map<number, number>([[start, 0]]);
  const done = new Set<number>();
  for (let hour = 0; hour < 24 && lit.size > 0; hour++) {
    burnHour(bs, near, lit, done, hour, cond, rng);
  }
  return resultOf(bs, done, start);
}

/** What a fire that is out came to. What caught but was put out within the hour is scorched, not burned; the rest are shells. */
export function resultOf(bs: SiteMap["buildings"], done: ReadonlySet<number>, start: number): FireResult {
  const burned = [...done].sort((a, b) => a - b);
  return { burned, houses: burned.filter((i) => bs[i]!.kind === "house").length, of: bs.length, start, startKind: bs[start]?.kind ?? "house" };
}

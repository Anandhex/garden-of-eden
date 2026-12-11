import { config } from "../../config.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement, SettlementKind } from "../realm/types.js";
import { bandsIn, bandsOf, forgetRanges } from "../wild/bands.js";
import { cellDistance, cellHash, homeCell, neighbours, type Cell } from "../wild/cells.js";
import { peekWild } from "../wild/state.js";
import { hasRing, logWork, WORKS, worksOf } from "./model.js";
import { millFood } from "./built.js";

/**
 * Growth and land (N91 decision 7). A village becomes a town only with a defensive ring and a market, a town a city only with stone walls:
 * short of that it waits, and its works build what it lacks. A place that grows takes in land round it: the nearest wild cell next to its
 * own with no band, den or other place in it becomes its own (N79's `owner`), up to a number by its kind; a place bursting its kind takes
 * one more a year. Each cell taken in adds a little to its food.
 */
export const LAND_CELLS: Record<SettlementKind, number> = { hamlet: 0, village: 1, town: 2, city: 4, capital: 6 };

const on = (): boolean => config.society.works;

/** What a place still lacks to become `next`, or null when it may. */
export function lacksFor(s: Settlement, next: SettlementKind): string | null {
  if (!on() || s.species || s.way) return null;
  if (next === "town") {
    if (!hasRing(s)) return "a palisade or walls";
    if ((s.buildings.market ?? 0) < 1) return "a market";
  }
  if (next === "city" && (s.buildings.walls ?? 0) < 1) return "stone walls";
  return null;
}

/**
 * The economy asks before it promotes a place. Null: it may grow. Else what it lacks, written on the place's works (`waiting`) so they
 * build it; news once, when it starts waiting.
 */
export function mayGrow(realm: Realm, s: Settlement, next: SettlementKind, day: number): boolean {
  const lack = lacksFor(s, next);
  if (!lack) {
    if (s.works?.waiting) delete s.works.waiting;
    return true;
  }
  const w = worksOf(s);
  if (w.waiting !== lack) {
    w.waiting = lack;
    logWork(w, day, `big enough to be a ${next}, but lacks ${lack}`);
    realmNews(realm, day, s.id, "growth", `${s.name} has people enough to be a ${next}, but it lacks ${lack}.`, 2, [s.name], { why: `a ${next} needs ${lack}` });
  }
  return false;
}

/** Food from the land a place has taken in (a share added to what its fields make). */
export const landFood = (s: Pick<Settlement, "works" | "built">): number => (s.works?.land?.length ?? 0) * WORKS.landFood + millFood(s);

/** The wild cell a place would take in next, or undefined. */
export function nextCell(realm: Realm, s: Settlement): Cell | undefined {
  const st = peekWild(realm);
  if (!st) return undefined;
  const own = Object.values(st.cells).filter((c) => c.owner === s.id);
  const home = homeCell(st.cells, s.pos);
  const from = own.length > 0 ? own : home ? [home] : [];
  const dens = bandsOf(st).dens;
  const seen = new Set<string>();
  const out: Cell[] = [];
  for (const c of from) {
    for (const n of neighbours(st.cells, c)) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      if (n.owner !== null || n.places.length > 0 || dens[n.id] || n.features.includes("deep") || bandsIn(realm, n.id).length > 0) continue;
      out.push(n);
    }
  }
  return out.sort((a, b) => cellDistance(a, s.pos) - cellDistance(b, s.pos) || cellHash(realm.seed, a, "works-land") - cellHash(realm.seed, b, "works-land"))[0];
}

/** The place takes in a wild cell, if one is free. Returns it. */
export function takeLand(realm: Realm, s: Settlement, day: number, why: string): Cell | undefined {
  if (!on() || !config.society.wild || s.species || s.way || s.nomadic) return undefined;
  const c = nextCell(realm, s);
  if (!c) return undefined;
  c.owner = s.id;
  forgetRanges();
  const w = worksOf(s);
  (w.land ??= []).push(c.id);
  w.landYear = Math.floor(day / config.daysPerYear);
  tally(realm, "land_taken");
  logWork(w, day, `took in the ${c.terrain} at ${c.id} ${why}`);
  realmNews(realm, day, s.id, "growth", `The people of ${s.name} have cleared and taken in more of the ${c.terrain} round it ${why}.`, 3, [s.name], { why });
  return c;
}

/** A place newly grown takes in land up to what its kind holds. */
export function onGrown(realm: Realm, s: Settlement, day: number): void {
  if (!on()) return;
  const want = LAND_CELLS[s.kind];
  for (let i = 0; i < 2 && (s.works?.land?.length ?? 0) < want; i++) if (!takeLand(realm, s, day, `now it is a ${s.kind}`)) break;
}

/** Once a year, a thriving place a third past what its kind holds takes in one more cell (up to its kind's land). */
export function landDay(realm: Realm, s: Settlement, day: number, threshold: number | undefined): void {
  if (!on() || threshold === undefined || threshold <= 0) return;
  if (s.population < threshold * (4 / 3) || s.prosperity < 60) return;
  const year = Math.floor(day / config.daysPerYear);
  if (s.works?.landYear === year) return;
  if ((s.works?.land?.length ?? 0) >= LAND_CELLS[s.kind]) return;
  takeLand(realm, s, day, "for its crowding fields");
}

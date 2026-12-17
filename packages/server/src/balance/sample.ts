import type { WorldStore } from "../game/db.js";
import { totalCoin, unaccounted } from "../game/realm/ledger.js";
import type { Realm, Settlement } from "../game/realm/types.js";
import { HEAVY } from "../game/realm/director.js";
import { officeSample, type OfficeSample } from "../game/office/bounds.js";
import { careOf, FILTHY } from "../game/upkeep/model.js";
import { peekNeeds } from "../game/supply/state.js";

/**
 * One day of the world, in numbers (N22 decision 2): the runner takes one a day, and the bounds read the series. Later
 * phases add their own numbers here (N26F's territories and beasts, N26G's harvests, N26I's fallen places).
 */
export interface Sample {
  day: number;
  kingdoms: Record<string, { alive: boolean; places: number; people: number; weariness: number; atWar: boolean; united?: boolean }>;
  population: number;
  /** Over places that are lived in (not abandoned, not fallen, not waystations). */
  food: { min: number; mean: number };
  prosperity: { min: number; mean: number };
  /** Places with food under 15 today. */
  starving: string[];
  wars: number;
  /** The longest war going on, in days. */
  longestWar: number;
  factions: number;
  factionsByKind: Record<string, number>;
  places: number;
  abandoned: number;
  /** Places held by a pack or a gang (N26I). */
  fallen: number;
  coin: { total: number; unaccounted: number };
  packs: { count: number; beasts: number; worstOverCap: number };
  journeys: number;
  /** Offices, treasuries, guilds, renown and epithets (N69). */
  office?: OfficeSample;
  /** Splits so far (the realm's tally), for the after-defeat bound. */
  splits?: number;
  /** How well places are kept (N71): the mean care, and places filthy (under the line) today. */
  care?: { mean: number; filthy: number; why?: Record<string, number> };
  /** Homes (N105): how many are counted, how many have a part fallen in, and their mean soundness (0..100). */
  homes?: { count: number; fallen: number; mean: number };
  /** The director's morning (N72): places pushed today, and the heavy pushes made (realm-wide, and most in one kingdom). */
  director?: { pushed: string[]; heavy: number; heavyKingdom: number };
}

export interface SampleCtx {
  /** The realm's coin when the run began, and its book then. */
  coinStart: number;
  bookStart: { minted: number; sunk: number };
}

const lived = (realm: Realm) => Object.values(realm.settlements).filter((s) => !s.way && !s.abandoned && !s.fallen);

export function sampleWorld(realm: Realm, store: WorldStore | null, day: number, ctx: SampleCtx): Sample {
  const places = lived(realm);
  const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
  const kingdoms: Sample["kingdoms"] = {};
  for (const k of Object.values(realm.kingdoms)) {
    const mine = places.filter((s) => s.kingdom === k.id);
    const atWar = realm.wars.some((w) => w.end === undefined && [...w.attackers, ...w.defenders].includes(`k:${k.id}`));
    kingdoms[k.id] = { alive: !k.fallen && mine.length > 0, places: mine.length, people: mine.reduce((a, s) => a + s.population, 0), weariness: k.weariness, atWar, ...(k.fallen && realm.factions[k.crown]?.mergedInto ? { united: true } : {}) };
  }
  // The trades' own bodies (customary.ts) are one a trade a kingdom, bounded by the realm's shape: not counted with the director's foundings.
  // Nor the crowns and each crown's church: one a kingdom, bounded by the realm's shape like the customary bodies (ten-year runs peaked at
  // 45-55 with them; the band is for the factions people found and split).
  const churches = new Set(Object.values(realm.kingdoms).filter((k) => !k.fallen).map((k) => k.policy?.state_faith?.value).filter((v): v is string => !!v && v !== "none"));
  const active = Object.values(realm.factions).filter((f) => f.dissolved === undefined && !f.custom && f.kind !== "crown" && !churches.has(f.id));
  const byKind: Record<string, number> = {};
  for (const f of active) byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
  const wars = realm.wars.filter((w) => w.end === undefined);
  const packs = Object.values(realm.packs);
  return {
    day,
    kingdoms,
    population: store && store.people.count() > 0 ? places.reduce((a, s) => a + s.population, 0) : places.reduce((a, s) => a + s.population, 0),
    food: { min: Math.min(100, ...places.map((s) => s.food)), mean: mean(places.map((s) => s.food)) },
    prosperity: { min: Math.min(100, ...places.map((s) => s.prosperity)), mean: mean(places.map((s) => s.prosperity)) },
    starving: places.filter((s) => s.food < 15).map((s) => s.id),
    wars: wars.length,
    longestWar: Math.max(0, ...wars.map((w) => day - w.start)),
    factions: active.length,
    factionsByKind: byKind,
    places: places.length,
    abandoned: Object.values(realm.settlements).filter((s) => !s.way && s.abandoned).length,
    fallen: Object.values(realm.settlements).filter((s) => s.fallen).length,
    coin: { total: totalCoin(realm), unaccounted: unaccounted(realm, ctx.coinStart, ctx.bookStart) },
    packs: { count: packs.filter((p) => p.count > 0).length, beasts: packs.reduce((a, p) => a + p.count, 0), worstOverCap: Math.max(0, ...packs.map((p) => p.count / Math.max(1, p.cap))) },
    journeys: realm.journeys.length,
    office: officeSample(realm, day),
    splits: realm.stats.splits ?? 0,
    care: careSample(places),
    director: directorSample(realm, day),
    ...homesSample(realm),
  };
}

/** Today's pushes of the code director: the places they touched, and how many were heavy. */
function directorSample(realm: Realm, day: number): NonNullable<Sample["director"]> {
  const log = realm.directorDay;
  const pushes = log && log.day === day ? log.pushes.filter((p) => p.ok) : [];
  const pushed = new Set<string>();
  for (const p of pushes) {
    if (p.place) pushed.add(p.place);
    else if (realm.settlements[p.target]) pushed.add(p.target);
  }
  const heavy = pushes.filter((p) => HEAVY.has(p.kind));
  const by = new Map<string, number>();
  for (const p of heavy) by.set(p.kingdom ?? "", (by.get(p.kingdom ?? "") ?? 0) + 1);
  return { pushed: [...pushed], heavy: heavy.length, heavyKingdom: Math.max(0, ...by.values()) };
}

/** Homes counted by N105, those with a part fallen in, and their mean soundness; nothing before its first week. */
function homesSample(realm: Realm): { homes?: { count: number; fallen: number; mean: number } } {
  const homes = Object.values(peekNeeds(realm)?.places ?? {}).flatMap((p) => Object.values(p.homes));
  if (homes.length === 0) return {};
  return { homes: { count: homes.length, fallen: homes.filter((h) => h.fell !== undefined).length, mean: Math.round(homes.reduce((a, h) => a + (h.c[0]! + h.c[1]! + h.c[2]!) / 3, 0) / homes.length) } };
}

/** Care today, with the filthy places told by kind, people and coffers for care-band's detail ("6 town, 3 other peoples, 5 broke"). */
function careSample(places: Settlement[]): NonNullable<Sample["care"]> {
  const filthy = places.filter((s) => careOf(s) < FILTHY());
  const why: Record<string, number> = {};
  const add = (k: string) => (why[k] = (why[k] ?? 0) + 1);
  for (const s of filthy) {
    add(s.kind);
    if (s.species && s.species !== "human") add("other peoples");
    if (s.treasury < s.population) add("broke");
    if (s.food < 30) add("hungry");
    if (s.founded) add("founded");
  }
  const care = places.map((s) => careOf(s));
  return { mean: care.length === 0 ? 0 : care.reduce((a, b) => a + b, 0) / care.length, filthy: filthy.length, why };
}

import { DAYS_PER_YEAR, daysInSeason, seasonAt, seasonDay, type SeasonName } from "./calendar.js";
import { landOfKind } from "./land/lands.js";
import { hash2 } from "./road/noise.js";

/**
 * Regional weather (N30 decision 2): still a pure hash of the realm's seed and the day, so it is the same every time it
 * is asked for, on the server and in the browser, and needs nothing in the save. Each point has a climate from where it
 * lies (the north of the realm is colder, hills colder still, the coast and marsh wetter) and the day's roll mixes a
 * realm-wide part with the part of its region (a 4×3 grid over the realm map), so neighbouring places share the weather
 * on most days and a storm can lie over one region and not the next.
 */
export const WEATHER_KINDS = ["clear", "rain", "storm", "snow", "fog"] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];

/** The realm map's size in map units (game/realm/generate.ts REALM_W × REALM_H). */
export const REALM_MAP = { w: 1000, h: 700 } as const;

export interface Climate {
  /** 0 (the warm south) to 1 (the cold north, high up). */
  cold: number;
  /** 0 (dry) to 1 (wet: coast and marsh). */
  wet: number;
  /** Fog lies here on autumn mornings (marsh, coast, river valleys). */
  foggy: boolean;
}

/** The climate of a point on the realm map (map units) with the terrain around it. */
export function climateOf(pos: { x: number; y: number }, terrain = "plains"): Climate {
  const north = 1 - Math.max(0, Math.min(1, pos.y / REALM_MAP.h));
  const land = landOfKind(terrain);
  return { cold: Math.max(0, Math.min(1, north * 0.85 + land.cold)), wet: land.wet, foggy: !!land.foggy };
}

/** 0..1 from a hash of the seed, the day and a cell (-1 for the realm-wide roll). */
const unit = (seed: number, day: number, cell: number, salt: number) => hash2(seed ^ salt, day, cell) / 4294967296;

/** The region a point is in: a cell of a 4×3 grid over the realm map. */
export const regionOf = (pos: { x: number; y: number }): number => Math.max(0, Math.min(3, Math.floor((pos.x / REALM_MAP.w) * 4))) + 4 * Math.max(0, Math.min(2, Math.floor((pos.y / REALM_MAP.h) * 3)));

/** The realm's base odds by season (the weather before region and climate: N6's, tuned against everything since). */
const BASE: Record<SeasonName, Record<WeatherKind, number>> = {
  spring: { clear: 0.55, rain: 0.35, storm: 0.1, snow: 0, fog: 0 },
  summer: { clear: 0.75, rain: 0.15, storm: 0.1, snow: 0, fog: 0 },
  autumn: { clear: 0.45, rain: 0.4, storm: 0.15, snow: 0, fog: 0 },
  winter: { clear: 0.4, rain: 0.05, storm: 0.1, snow: 0.45, fog: 0 },
};

/**
 * The character of a season in a region (N86, years with their own weather): most seasons are ordinary, but now and then one is mild,
 * hard (deep cold and snow in winter, heat in summer), wet, dry or stormy. Rolled from the seed, the season's number and the region, so
 * it is the same on the server and in the browser and needs nothing in the save. It leans the day's odds (`weatherAt`).
 */
export const SEASON_CHARACTERS = ["ordinary", "mild", "hard", "wet", "dry", "stormy"] as const;
export type SeasonCharacter = (typeof SEASON_CHARACTERS)[number];

let seasonYears = true;
/** Turn N86's season characters off (every season ordinary) or on: the server sets it from its config. */
export function setSeasonYears(on: boolean): void {
  seasonYears = on;
}

/** The number of a season since the world began (0 for the first spring). */
export const seasonNumber = (day: number, dpy = DAYS_PER_YEAR): number => Math.floor(Math.max(0, day - 1) / daysInSeason(dpy));

/** The character of the season a day falls in, in the region of a point. */
export function seasonCharacter(seed: number, day: number, pos: { x: number; y: number }, dpy = DAYS_PER_YEAR): SeasonCharacter {
  if (!seasonYears) return "ordinary";
  const u = unit(seed, seasonNumber(day, dpy), regionOf(pos), 0xc4a7);
  const season = seasonAt(day, dpy);
  // A dry season is a spring or summer thing; a hard one most of all a winter's.
  if (u < 0.08) return "mild";
  if (u < (season === "winter" ? 0.22 : 0.14)) return "hard";
  if (u < (season === "winter" ? 0.29 : 0.23)) return "wet";
  if (u < (season === "winter" ? 0.29 : season === "autumn" ? 0.27 : 0.32)) return "dry";
  if (u < (season === "winter" ? 0.34 : 0.37)) return "stormy";
  return "ordinary";
}

/** The odds of a season leant by its character. */
function leanOdds(odds: Record<WeatherKind, number>, ch: SeasonCharacter, season: SeasonName): Record<WeatherKind, number> {
  if (ch === "ordinary") return odds;
  const o = { ...odds };
  const move = (from: WeatherKind, to: WeatherKind, n: number) => {
    const k = Math.min(n, o[from]);
    o[from] -= k;
    o[to] += k;
  };
  if (ch === "hard") {
    if (season === "winter") move("clear", "snow", 0.3);
    else if (season === "summer") move("rain", "clear", 0.1);
    else move("clear", "storm", 0.08);
  } else if (ch === "mild") {
    if (season === "winter") move("snow", "clear", 0.25);
    else move("storm", "clear", 0.06);
  } else if (ch === "wet") {
    move("clear", season === "winter" ? "snow" : "rain", 0.25);
  } else if (ch === "dry") {
    move("rain", "clear", 0.2);
    move("storm", "clear", 0.05);
    if (season === "winter") move("snow", "clear", 0.15);
  } else if (ch === "stormy") {
    move("clear", "storm", 0.18);
  }
  return o;
}

/** How far a region leans the realm's roll (either way, half of this). */
const REGION_LEAN = 0.24;

/** A number in [0, 1) that depends only on `n` (a small integer hash): the base roll of a day. */
export function hashUnit(n: number): number {
  let t = Math.imul(n, 0x9e3779b9) >>> 0;
  t = Math.imul(t ^ (t >>> 16), 0x21f0aaad);
  t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
  t ^= t >>> 15;
  return (t >>> 0) / 4294967296;
}

/** Pick from odds with a roll in [0, 1). */
function pick(odds: Record<WeatherKind, number>, roll: number): WeatherKind {
  let r = roll;
  for (const w of WEATHER_KINDS) {
    r -= odds[w];
    if (r < 0) return w;
  }
  return "clear";
}

/** The realm-wide weather of a day, before region and climate (the old one-weather-for-all roll). */
export const baseWeather = (day: number, dpy = DAYS_PER_YEAR): WeatherKind => pick(BASE[seasonAt(day, dpy)], hashUnit(day));

type Override = (day: number, pos: { x: number; y: number } | null) => WeatherKind | undefined;
let override: Override | null = null;
/** For tests: force the weather (return undefined to leave a day alone). `null` clears it. */
export function overrideWeather(fn: Override | null): void {
  override = fn;
}

/**
 * The weather at a point on a day. `seed` is the realm's; `dpy` the length of the year. The realm's base roll leant a
 * little by the region; then the climate: in the cold north rain falls as snow in winter, at
 * the end of autumn and the start of spring; in the warm south snow falls as rain; fog lies on clear autumn and winter
 * days by marsh, coast and river valley. Last, what the land itself makes of the day (N131): most of the desert's rain never falls, the high
 * mountains' falls as snow.
 */
export function weatherAt(seed: number, day: number, pos: { x: number; y: number }, terrain = "plains", dpy = DAYS_PER_YEAR): WeatherKind {
  const forced = override?.(day, pos);
  if (forced) return forced;
  const c = climateOf(pos, terrain);
  const season = seasonAt(day, dpy);
  const region = regionOf(pos);
  // The region's own lean on the realm's roll: near a border between two kinds of day (fair and wet, wet and stormy)
  // one region gets one and its neighbour the other.
  const roll = Math.min(0.999999, Math.max(0, hashUnit(day) + (unit(seed, day, region, 0x5eed) - 0.5) * REGION_LEAN));
  const ch = seasonCharacter(seed, day, pos, dpy);
  let w = pick(leanOdds(BASE[season], ch, season), roll);
  const sd = seasonDay(day, dpy);
  const spd = daysInSeason(dpy);
  if (w === "snow" && c.cold < (ch === "hard" ? 0.2 : 0.35)) w = "rain";
  else if (w === "rain" && c.cold > 0.7 && (season === "winter" || (season === "autumn" && sd > spd - Math.max(1, Math.round(spd / 4))) || (season === "spring" && sd <= Math.max(1, Math.round(spd / 6))))) w = "snow";
  if (w === "clear" && c.foggy && (season === "autumn" || season === "winter") && unit(seed, day, region, 0xf06) < 0.25) w = "fog";
  const turns = landOfKind(terrain).turns;
  if (turns) for (let i = 0; i < turns.length; i++) {
    const t = turns[i]!;
    if (t.from === w && (!t.in || t.in.includes(season)) && unit(seed, day, region, 0x1a4d + i) < t.chance) return t.to;
  }
  return w;
}

/** Did it snow at this point on any of the `days` days up to and including `day` (for snow on the ground)? */
export function snowedWithin(seed: number, day: number, pos: { x: number; y: number }, terrain = "plains", days = 2, dpy = DAYS_PER_YEAR): boolean {
  for (let d = day; d > day - days; d--) if (weatherAt(seed, d, pos, terrain, dpy) === "snow") return true;
  return false;
}

/** The forced weather for a day with no position (the server's old `weatherOn`), if a test set one. */
export const forcedWeather = (day: number): WeatherKind | undefined => override?.(day, null);

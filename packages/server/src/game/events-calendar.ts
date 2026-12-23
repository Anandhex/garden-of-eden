import { plagueAt } from "./epidemic/model.js";
import { dominant, type Mood } from "./mood/model.js";
import { REALM_MAP, daylight, daysInSeason, seasonDay, type CrowdDay } from "@garden-of-eden/shared";
import { config } from "../config.js";
import { seedFrom } from "./dice.js";
import { parseItem } from "./items.js";
import { describeWeather, isCold, seasonOf, weatherOn, whereOf } from "./weather.js";
import type { Realm } from "./realm/types.js";
import type { WorldSnapshot } from "../npc/types.js";
import { orderAt } from "./unrest/hope.js";
import { servicesHere } from "./faith/life.js";
import { policyAt } from "./realm/policy.js";
import { herbDemand } from "./epidemic/model.js";
import { goodOfItem } from "./trade/goods.js";
import { peekTrade, priceFactorAt } from "./trade/model.js";
import { knob } from "../catalog/tuning.js";

/**
 * Town events (N6.4): a market every seventh day (on a day of the week that is each place's own, N25a), a
 * midsummer festival, and a bandit raid day whenever a raid made the news (game/underworld.ts). Each changes needs,
 * prices, schedules and the news line, all in code; the model only hears it in words.
 */
export const TOWN_EVENTS = ["market", "festival", "raid"] as const;
export type TownEvent = (typeof TOWN_EVENTS)[number];

/** A market comes to the square every this many days. */
export const MARKET_EVERY = knob("events_calendar.market_every", 7, [0, 28], "A market comes to the square every this many days.", { int: true });
/** Days a raid keeps the town shaken (the raid day and the day after). */
export const RAID_DAYS = knob("events_calendar.raid_days", 2, [0, 8], "Days a raid keeps the town shaken (the raid day and the day after).", { int: true });

/** The town the world is about (game/site.ts gives a saved world its place's `marketOffset`): a market day of the week of its own. */
type Calendar = Pick<WorldSnapshot, "day" | "recentEvents" | "lastRaidDay"> & { marketOffset?: number };

/** The offset of a place's market day, from its id: not every place has its market on the same day. */
export const marketOffsetOf = (site: string): number => seedFrom(`market:${site}`) % MARKET_EVERY();

/** The four festivals of the year (N30 decision 8), one on the second day of each season. */
export const FESTIVALS = { spring: "planting", summer: "midsummer", autumn: "harvest home", winter: "midwinter" } as const;
export type Festival = (typeof FESTIVALS)[keyof typeof FESTIVALS];

/** The festival on a day, if there is one: the second day of each season (the first in a year too short for that). */
export function festivalOn(day: number): Festival | null {
  const sd = seasonDay(day, config.daysPerYear);
  const want = daysInSeason(config.daysPerYear) >= 2 ? 2 : 1;
  return sd === want ? FESTIVALS[seasonOf(day)] : null;
}

/** What's on in town today. */
export function townEventsOn(world: Calendar): TownEvent[] {
  const events: TownEvent[] = [];
  if ((world.day + (world.marketOffset ?? 0)) % MARKET_EVERY() === 0) events.push("market");
  // The festivals: one a season (N30).
  if (festivalOn(world.day)) events.push("festival");
  if (world.lastRaidDay !== undefined && world.day - world.lastRaidDay < RAID_DAYS() && world.day >= world.lastRaidDay) events.push("raid");
  return events;
}

/** The mine road closes after a raid until the news is old. */
export function mineRoadClosed(world: Calendar): boolean {
  return townEventsOn(world).includes("raid");
}

const PELTS = new Set(["rabbit pelt", "wolf pelt"]);
const FOOD = new Set(["bread loaf", "stew", "eggs", "turnips"]);
const WEAPONS_AND_ARMOUR = (name: string) => {
  const def = parseItem(name)?.def;
  return def?.weapon !== undefined || def?.armor !== undefined;
};

/** How full the granaries are where the player is (0..100), or null with no realm (a bare town). */
export function storesHere(world: object): number | null {
  const w = world as { realm?: Realm | null; player?: { site?: string } };
  const s = w.player?.site ? w.realm?.settlements[w.player.site] : undefined;
  return s ? s.food : null;
}

/** The mood of the place the player is in (N36), or null. */
export function moodHere(world: object): Partial<Record<string, number>> | null {
  const w = world as { realm?: Realm | null; player?: { site?: string } };
  const s = w.player?.site ? w.realm?.settlements[w.player.site] : undefined;
  return (s?.mood as Partial<Record<string, number>> | undefined) ?? null;
}

/** What the stores do to the price of food (N30 decision 4): dear as they run low (up to twice near empty), down to a tenth cheaper when full. */
export function storesFactor(food: number): number {
  const f = Math.max(0, Math.min(100, food));
  return f < 50 ? 1 + (50 - f) / 50 : 1 - (0.1 * (f - 50)) / 50;
}

/**
 * Price multiplier for an item today: pelts are dear in the cold, weapons and armour
 * after a raid or while the kingdom is at war (food too), iron ore while the mine
 * road is shut, and food as the place's stores run low (N30). 1 when nothing applies.
 */
export function priceFactor(item: string, world: Calendar & { atWar?: boolean }): number {
  const name = parseItem(item)?.name ?? item;
  let factor = 1;
  // The kingdom at war (N13.5): armies buy up blades, armour and food.
  if (world.atWar) {
    if (WEAPONS_AND_ARMOUR(name)) factor *= 1.25;
    if (FOOD.has(name)) factor *= 1.15;
  }
  if (PELTS.has(name) && isCold(world.day, whereOf(world))) factor *= 1.5;
  // The living economy (N94 E1): where the place has a market, the good's price follows its stock there, and the calendar below is only a
  // small modifier on it (the stores' own factor is in the market's grain and bread prices already).
  const market = marketFactor(world, name);
  if (market !== null) factor *= market;
  const stores = market === null && FOOD.has(name) ? storesHere(world) : null;
  if (stores !== null) factor *= storesFactor(stores);
  // The place's mood (N36): grief and fear make drink and blades dearer; a glad town pours cheaper.
  const mood = moodHere(world);
  if (mood) {
    if ((name === "ale" || WEAPONS_AND_ARMOUR(name)) && Math.max(mood.grief ?? 0, mood.fear ?? 0) >= 40) factor *= 1.1;
    if (name === "ale" && (mood.joy ?? 0) >= 40) factor *= 0.9;
  }
  // Unrest (N58): under a crackdown the watch seizes blades and taxes the carts, so arms are dear and food and ale dearer; a crown's tax relief
  // makes everything a little cheaper while it lasts.
  const order = unrestPrices(world);
  if (order.crackdown) {
    if (WEAPONS_AND_ARMOUR(name)) factor *= 1.3;
    if (FOOD.has(name) || name === "ale") factor *= 1.1;
  }
  if (order.relief) factor *= 0.95;
  // A sickness in the place (N61): herbs and salves are dear.
  factor *= herbPrice(world, name);
  if (townEventsOn(world).includes("raid")) {
    if (WEAPONS_AND_ARMOUR(name)) factor *= 1.25;
    if (name === "iron ore") factor *= 1.5;
  }
  return factor;
}

/** The supply-and-demand factor of an item's good where the player is (N94), or null with the economy off or no market there. */
function marketFactor(world: object, name: string): number | null {
  const w = world as { realm?: Realm | null; player?: { site?: string } };
  const site = w.player?.site;
  if (!site || !w.realm || !config.society.trade || !peekTrade(w.realm)?.places[site]) return null;
  const g = goodOfItem(name);
  return g ? priceFactorAt(w.realm, site, g) : null;
}

/** The herbs' price where the player is, while a sickness is in the place (N61). */
function herbPrice(world: object, name: string): number {
  const w = world as { realm?: Realm | null; player?: { site?: string } };
  const site = w.player?.site;
  return site && w.realm && config.society.epidemics ? herbDemand(w.realm, site, name) : 1;
}

/** The unrest laws in force where the player is (N58), for prices. */
function unrestPrices(world: object): { crackdown: boolean; relief: boolean } {
  const w = world as { realm?: Realm | null; player?: { site?: string }; day?: number };
  const site = w.player?.site;
  const s = site ? w.realm?.settlements[site] : undefined;
  if (!s || !w.realm || w.day === undefined || !config.society.unrest) return { crackdown: false, relief: false };
  return { crackdown: orderAt(w.realm, s.id, w.day).crackdown, relief: policyAt(w.realm, s.id, "tax_relief", w.day) === "lowered" };
}

/** Village sales are twice as likely on market day. */
export function saleChanceFactor(world: Calendar): number {
  return townEventsOn(world).includes("market") ? 2 : 1;
}

const EVENT_WORDS: Record<TownEvent, string> = {
  market: "it's market day, and the square is busy with traders",
  festival: "it's a festival, and the village gathers in the square tonight",
  raid: "after the bandit raid the roads are shut, and weapons and ore are dear",
};

/** The news line about today: weather, season and anything on in town. */
export function describeToday(world: Calendar): string {
  const fest = festivalOn(world.day);
  const events = townEventsOn(world).map((e) => (e === "festival" && fest ? `it's the ${fest} festival, and the village gathers in the square tonight` : EVENT_WORDS[e]));
  return `Today: ${describeWeather(world.day, whereOf(world))}${events.length > 0 ? `; ${events.join("; ")}` : ""}.`;
}

/** For tests and the browser: today's weather, season and events. */
export function todayInfo(world: Calendar) {
  const where = whereOf(world);
  const snow = weatherOn(world.day, where) === "snow" || weatherOn(world.day - 1, where) === "snow";
  return { weather: weatherOn(world.day, where), season: seasonOf(world.day), events: townEventsOn(world), daysPerYear: config.daysPerYear, snow, festival: festivalOn(world.day) };
}

/** How many of a place's people are in bed with something on a day (shared crowd.ts `unwell` says who). */
export const illShare = (realm: Realm | null | undefined, site: string | null | undefined, season: string): number => Math.round(1000 * Math.min(0.35, (season === "winter" ? 0.02 : 0.012) + (site && realm ? plagueAt(realm, site) * 0.8 : 0))) / 1000;

/**
 * Today's conditions for where the townsfolk of `site` go (N16, N30): the weather there, a festival, the light (sunrise and
 * sunset by the season and how far north the place lies), the season, and whether it is harvest time.
 */
export function crowdDayAt(world: Calendar & { realm?: Realm | null }, site: string | null): CrowdDay {
  const s = site ? world.realm?.settlements[site] : undefined;
  const north = s ? 1 - s.pos.y / REALM_MAP.h : 0.5;
  const { rise, set } = daylight(world.day, config.daysPerYear, north);
  const season = seasonOf(world.day);
  const mood = dominant(s?.mood as Mood | undefined);
  return {
    weather: weatherOn(world.day, { realm: world.realm ?? null, site }),
    festival: townEventsOn(world).includes("festival"),
    ...(mood ? { mood } : {}),
    rise,
    set,
    season,
    harvest: season === "autumn",
    // Ill in bed: a few in any place, more in winter, a good many when a sickness is about.
    ill: illShare(world.realm, site, season),
    // A holy day with a service at the place's temple (N74): the devout go to it.
    ...(s && world.realm && config.society.belief && servicesHere(world.realm, s, world.day) ? { service: true } : {}),
    // A curfew from dusk (N58): the townsfolk's day follows it.
    ...(site && world.realm && orderAt(world.realm, site, world.day).curfew ? { curfew: true } : {}),
    // Longer slave hours (N58): a crackdown where slavery is the law.
    ...(site && world.realm && s?.kingdom && world.realm.kingdoms[s.kingdom]?.laws.slavery && orderAt(world.realm, site, world.day).crackdown ? { slaveHours: true } : {}),
  };
}

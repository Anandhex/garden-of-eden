import { landOfKind } from "@garden-of-eden/shared";
import { broken } from "../../balance/break.js";
import { taxTake } from "../estates/state.js";
import { knob } from "../../catalog/tuning.js";
import { gameShare, minedOut, oreYield, timberCost } from "../ecology/model.js";
import { mineShut } from "../disaster/model.js";
import { mint, sink } from "./ledger.js";
import type { Rng } from "../dice.js";
import { perDay, seasonDays, seasonOf } from "../weather.js";
import { addDeed, addRenown, residents, titled } from "./figures.js";
import { neighbours } from "./generate.js";
import { crowding, housesOf } from "./houses.js";
import { realmNews, tally } from "./log.js";
import { type BuildingId, KIND_POPULATION, type Realm, type Settlement, type SettlementKind } from "./types.js";
import { sendArrival } from "./arrivals.js";
import { cofferMod, placeInst, unrun, worksMod } from "../office/posts.js";
import { noteDay } from "../office/repute.js";
import { judgeHarvest, noteHarvest, seasonYield } from "./harvest.js";
import { peopleOf } from "../../world/species.js";
import { squalorOf } from "../upkeep/model.js";
import { claimedFood, holdsAt, onAbandoned, refugeFor } from "./abandon.js";
import { packsNear } from "./packIndex.js";
import { digForBuilding, materialCost } from "../wild/deposits.js";
import { config } from "../../config.js";
import { landFood, mayGrow, onGrown } from "../works/growth.js";
import { beginBuilding } from "../works/builders.js";
import { councilSites } from "../works/civic.js";
import { buildOpts } from "../works/day.js";
import { sendRelief } from "../trade/ship.js";

/**
 * Prosperity, building and moving (N13.2), a day at a time, in code.
 *
 * Food: farms and the land feed the people, more in the harvest, less in winter;
 * a granary softens winter. Coin: markets, mines, smithies and inns earn, with
 * prosperity; buildings cost upkeep. Prosperity drifts toward what food, coin,
 * safety, taxes and buildings make of it. People are born when fed and safe, and
 * starve when not. A settlement with coin builds what it needs most; one that grows
 * is promoted (hamlet → village → town → city); one that empties is abandoned.
 * People, and ambitious figures, move to better places nearby.
 */
const TERRAIN_FOOD: Record<string, number> = { valley: 1.05, plains: 1.08, coast: 1.02, forest: 0.98, hills: 0.96, marsh: 0.94, lakeland: 1.04, volcanic: 1.04, steppe: 1, jungle: 0.99, moor: 0.95, badlands: 0.94, mountain: 0.94, snow: 0.94, desert: 0.94 };
/** How big a place is, for costs and upkeep. */
export const KIND_SCALE: Record<SettlementKind, number> = { hamlet: 0.5, village: 1, town: 2.5, city: 5, capital: 7 };
/** Highest level of a building each kind of place can have. */
export const MAX_LEVEL: Record<SettlementKind, number> = { hamlet: 1, village: 2, town: 3, city: 4, capital: 5 };
/** Buildings in words, for news. */
export const BUILDING_WORDS: Record<BuildingId, string> = { farms: "new fields", market: "a market", walls: "walls", smithy: "a smithy", inn: "an inn", temple: "a temple", guildhall: "a guild hall", barracks: "barracks", mine: "a mine", granary: "a granary" };

/** Days a raid keeps a place feeling unsafe. */
export const UNSAFE_DAYS = knob("realm.unsafe_days", 12, [0, 48], "Days a raid keeps a place feeling unsafe.", { int: true });
/** Copper a working head brings in a day, before buildings and prosperity. */
export const INCOME_PER_HEAD = knob("realm.income_per_head", 0.35, [0, 1], "Copper a working head brings in a day, before buildings and prosperity.");
/** Yearly growth of a fed, safe place at prosperity 50 (a day's part each day), where people are a number. */
export const GROWTH = knob("realm.growth", 0.018, [0, 1], "Yearly growth of a fed, safe place at prosperity 50 (a day's part each day), where people are a number.");
/**
 * How far a year of (food ratio − 1) moves a place's stores (0-100): with a winter ratio near 0.8 its stores fall about
 * 25 over the winter, whatever the length of the year. A level of granary gives back GRANARY_WINTER over a winter.
 */
export const FOOD_SWING = knob("realm.food_swing", 480, [0, 1920], "How far a year of (food ratio − 1) moves a place's stores (0-100): with a winter ratio near 0.8 its stores fall about 25 over the winter, whatever the length of the year. A level of granary gives back GRANARY_WINTER over a winter.", { int: true });
export const GRANARY_WINTER = knob("realm.granary_winter", 4.5, [0, 18], "GRANARY_WINTER in game/realm/economy.ts");
/** Shares of a place's people (where they are a number) lost over a year of famine, or leaving a year of famine or raids, or drawn by a better place. */
export const STARVING_SHARE = knob("realm.starving_share", 0.18, [0, 1], "Shares of a place's people (where they are a number) lost over a year of famine, or leaving a year of famine or raids, or drawn by a better place.");
export const FLEEING_SHARE = knob("economy.fleeing_share", 0.24, [0, 1], "Share of a place's people (where they are a number) leaving over a year of famine or raids.");
export const BETTER_SHARE = knob("economy.better_share", 0.036, [0, 1], "Share of a place's people drawn over a year to a better place, per 15 points of prosperity it has over theirs.");
/** Below this, people starve. */
export const FAMINE = knob("realm.famine", 12, [0, 48], "Below this, people starve.", { int: true });
/**
 * Food a day that a starving place nobody feeds finds for itself in the woods, the marsh and the hills (snares, roots, fish, bark bread):
 * enough to crawl out of a famine in a season, never enough to live well. Before this a home of another people (no lord, no coin, no
 * roads for grain) or a broke new hamlet sat at nothing for two or three seasons (2026-12-17: hunger runs of 51-83 days in ten-year runs).
 */
export const FORAGE_DAILY = knob("realm.forage_daily", 0.8, [0, 5], "Food a day that a starving place nobody feeds finds for itself in the wild (snares, roots, fish): enough to climb out of famine in about a season.");
/** Share of what people eat that comes out of the granary (the rest is gardens, livestock, game and market): N26G. */
export const FROM_STORES = 0.7;
/** Food points (100 is a year's stores for everyone) eaten from the granary in a year, where the fields are kept (N26G). */
export const EATEN_PER_YEAR = 100 * FROM_STORES;

const level = (s: Settlement, b: BuildingId) => s.buildings[b] ?? 0;
const sumLevels = (s: Settlement) => Object.values(s.buildings).reduce<number>((a, b) => a + (b ?? 0), 0);

/** Stochastic rounding, so small places still change. */
function roundBy(rng: Rng, n: number): number {
  const f = Math.floor(n);
  return f + (rng() < n - f ? 1 : 0);
}

/** Is the settlement's kingdom at war? */
export function atWar(realm: Realm, s: Settlement): boolean {
  return realm.wars.some((w) => w.end === undefined && [...w.attackers, ...w.defenders].some((p) => p === `k:${s.kingdom}` || p === `s:${s.id}`));
}

/** Trade treaties the settlement (or its kingdom) is part of, in force. */
export function tradeTreaties(realm: Realm, s: Settlement, day: number): number {
  return realm.treaties.filter((t) => t.kind === "trade" && !t.broken && t.until >= day && [t.a, t.b].some((p) => p === `s:${s.id}` || p === `k:${s.kingdom}`)).length;
}

/** Copper a settlement earns in a day. */
export function income(realm: Realm, s: Settlement, day: number): number {
  const work = (0.4 + 0.25 * level(s, "market") + 0.2 * level(s, "mine") * oreYield(realm, s.id) * (mineShut(realm, s.id, day) ? 0 : 1) + 0.1 * level(s, "smithy") + 0.1 * level(s, "inn")) * INCOME_PER_HEAD();
  return Math.round(s.population * work * (s.prosperity / 50) * (1 + 0.15 * tradeTreaties(realm, s, day)) * (atWar(realm, s) ? 0.8 : 1));
}

/** Copper a settlement spends in a day on its buildings and watch. */
export function upkeep(s: Settlement): number {
  return Math.round(3 * sumLevels(s) * KIND_SCALE[s.kind] + 2 * level(s, "barracks") * KIND_SCALE[s.kind]);
}

/** Meat from the woods (N60): where the game is all but gone, hunters' families go short (up to 3% less food). */
const gameFood = (share: number): number => 1 - 0.03 * Math.max(0, 0.25 - share) / 0.25;

/** Food made per head before the season, as a share of what's eaten. */
/**
 * What another people's home gets from hunting, herding and gathering besides its fields, as a share of what it eats. Their homes have no
 * lord to send grain and no coin to buy it, and on hills and marsh their fields alone made 0.90-0.97 of what they ate in a year, so they
 * sank to nothing and stayed there (2026-12-17: hobgoblin, lizardfolk and frost giant homes hungry 60-83 days running in ten-year runs).
 */
export const WILD_LIVING = knob("realm.wild_living", 0.15, [0, 1], "What another people's home gets from hunting, herding and gathering besides its fields, as a share of what it eats.");

function baseFood(realm: Realm, s: Settlement): number {
  const workers = residents(realm, s.id).filter((f) => f.role === "farmer" || f.role === "hunter").length;
  const wild = s.species && s.species !== "human" ? WILD_LIVING() : 0;
  return (0.92 + 0.08 * level(s, "farms") + 0.02 * workers + claimedFood(s) + landFood(s) + wild) * gameFood(gameShare(realm, s.id)) * (TERRAIN_FOOD[s.terrain] ?? 1) * (s.species ? (peopleOf(s.species)?.economy?.farm ?? 1) : 1);
}

/** Food made per head, as a share of what's eaten (1 = enough): the land, and the farming year (N30, harvest.ts). */
export function foodRatio(realm: Realm, s: Settlement, day: number): number {
  return baseFood(realm, s) * seasonYield(realm, s, day, atWar(realm, s)).now;
}

/** Points of prosperity a place at full squalor loses (N71). */
export const SQUALOR_PROSPERITY = knob("realm.squalor_prosperity", 8, [0, 32], "Points of prosperity a place at full squalor loses (N71).", { int: true });

/** What a name for something is worth to a place: people come for it, and pay. */
export const CALLING_PROSPERITY = knob("callings.prosperity", 4, [0, 30], "N135 callings: Points of prosperity a place with a calling gains.");

/** Where prosperity is heading: food, coin, safety, taxes, buildings and how well it is kept. */
export function prosperityTarget(realm: Realm, s: Settlement, day: number): number {
  const perHead = s.population > 0 ? income(realm, s, day) / s.population : 0;
  const unsafe = s.lastRaided !== undefined && day - s.lastRaided <= UNSAFE_DAYS() ? 15 : 0;
  const war = atWar(realm, s) ? 10 : 0;
  // A place nobody runs (most of its posts empty, N69) drifts lower.
  const neglected = unrun(realm, s) ? 5 : 0;
  // Filthy streets drive trade and the better-off away (N71).
  const squalid = SQUALOR_PROSPERITY() * squalorOf(s);
  return Math.max(0, Math.min(100, 28 + s.food * 0.25 + Math.min(20, perHead * 15) - unsafe - war - neglected - squalid - s.taxRate * 40 + Math.min(15, sumLevels(s) * 1.5) + (s.calling ? CALLING_PROSPERITY() : 0)));
}

/** What a settlement would build next, and why (null: nothing needed). */
export function neededBuilding(realm: Realm, s: Settlement, day: number): { building: BuildingId; why: string } | null {
  const max = MAX_LEVEL[s.kind];
  const can = (b: BuildingId) => level(s, b) < max;
  const raided = s.lastRaided !== undefined && day - s.lastRaided <= UNSAFE_DAYS() * 2;
  const beasts = packsNear(realm, s.id).some((p) => p.count >= p.cap * 0.7);
  // With N91 on, walls are the works' to build (game/works/): a ditch and a palisade first, stone when the danger stays.
  if (!config.society.works && (raided || beasts || atWar(realm, s)) && can("walls")) return { building: "walls", why: raided ? "after the raid" : beasts ? "against the beasts" : "for the war" };
  if (s.food < 45 && can("farms")) return { building: "farms", why: "to feed its people" };
  if (atWar(realm, s) && s.kind !== "hamlet" && can("barracks")) return { building: "barracks", why: "for the war" };
  if (s.food < 35 && level(s, "farms") >= 2 && can("granary")) return { building: "granary", why: "against lean winters" };
  const guild = Object.values(realm.factions).find((f) => !f.dissolved && f.kind === "guild" && f.branches.includes(s.id));
  if (guild && level(s, "guildhall") === 0 && can("guildhall")) return { building: "guildhall", why: `for ${guild.name}` };
  if (s.prosperity > 55 && can("market")) return { building: "market", why: "for its trade" };
  if (s.prosperity > 65 && can("temple")) return { building: "temple", why: "to give thanks" };
  if (landOfKind(s.terrain).ore && can("mine") && !minedOut(realm, s.id)) return { building: "mine", why: s.terrain === "hills" ? "for the ore in the hills" : "for the ore in the rock" };
  if (s.prosperity > 50 && can("inn")) return { building: "inn", why: "for travellers" };
  if (s.prosperity > 50 && can("smithy")) return { building: "smithy", why: "for tools and blades" };
  return null;
}

export function buildCost(s: Settlement, b: BuildingId): number {
  return Math.round((level(s, b) + 1) ** 2 * 250 * KIND_SCALE[s.kind]);
}

const NEXT_KIND: Partial<Record<SettlementKind, Exclude<SettlementKind, "capital" | "hamlet">>> = { hamlet: "village", village: "town", town: "city" };

/** One day of economy for every settlement. Returns lines worth telling. */
export function economyDay(realm: Realm, day: number, rng: Rng, live: ReadonlySet<string> = NONE): void {
  for (const s of Object.values(realm.settlements)) {
    if (s.abandoned) continue;
    // Where the people are rows of their own (N25), births, deaths and moving are theirs: the economy only sets the
    // conditions (food, prosperity, crowding) their lives read, and counts the heads afterwards.
    const own = live.has(s.id);
    // Food.
    // Where the fields are kept (N26G), food is what they yield, on harvest days, less what is eaten every day; else the old formula.
    judgeHarvest(realm, s, day);
    const base = baseFood(realm, s);
    const yieldNow = seasonYield(realm, s, day, atWar(realm, s));
    const ratio = base * yieldNow.now;
    let delta = s.fields?.kept ? -perDay(EATEN_PER_YEAR) : (ratio - 1) * perDay(FOOD_SWING());
    // The autumn's harvest, against what fair weather would have brought (judged on the first day of winter).
    if (!s.fields?.kept && seasonOf(day) === "autumn") noteHarvest(s, day, ratio * perDay(FOOD_SWING()), base * yieldNow.ideal * perDay(FOOD_SWING()));
    if (seasonOf(day) === "winter") delta += (level(s, "granary") * GRANARY_WINTER()) / seasonDays();
    s.food = clamp(s.food + delta);
    // Short of food, a place with coin buys it from its neighbours; one with bare coffers is sent grain by its lord's place, which owes
    // it that (a hamlet new-founded on a find, or a village with nothing left, otherwise starved for years: N22's food-band).
    if (s.food < 30 && !broken("no-famine-relief")) {
      const cost = Math.round(s.population * 0.8 * worksMod(realm, s));
      // Its own coffers first; else its lord's place, or that lord's own lord (a village lord with every copper in its buildings sent
      // nothing, and its hamlet starved for a year: N22's food-band).
      let lord = s.liege ? realm.settlements[s.liege] : undefined;
      for (let up = 0; up < 3 && lord && (lord.abandoned || lord.fallen || lord.treasury <= lord.population + cost); up++) lord = lord.liege && lord.liege !== s.id ? realm.settlements[lord.liege] : undefined;
      const payer = s.treasury > s.population ? s : lord && !lord.abandoned && !lord.fallen && lord.treasury > lord.population + cost ? lord : null;
      // With the living economy on (N94), the grain is a real load from a place that has it, and comes in when it arrives; only where
      // nobody near can spare any is it bought in from beyond the realm, as before.
      if (payer && !(config.society.trade && sendRelief(realm, s, payer, cost, day))) {
        sink(realm, `s:${payer.id}`, cost, payer === s ? "grain bought in" : `grain sent to ${s.name}`, undefined, day);
        s.food = clamp(s.food + 8);
      }
      // Nobody to buy from or be sent grain by: they go out and find what the land gives.
      // Until they have a little put by again, not only till the worst is over (N22's food-band counts under 15 as hungry).
      if (!payer && s.food < FAMINE() + 6) s.food = clamp(s.food + FORAGE_DAILY());
    }
    // Coin: what its people earn comes in (as well as its keeper of the coffers gathers it, N69); the upkeep of its buildings and watch goes out.
    // N97 G1: less where households hide goods from the collector, a farmer takes his cut or a tax revolt simmers.
    mint(realm, `s:${s.id}`, income(realm, s, day) * cofferMod(realm, placeInst(s.id)) * taxTake(realm, s.id), "the day's earnings", undefined, day);
    sink(realm, `s:${s.id}`, upkeep(s), "upkeep", undefined, day);
    // Prosperity drifts toward its target, 2 points a day at most.
    const target = prosperityTarget(realm, s, day);
    s.prosperity = clamp(s.prosperity + Math.max(-2, Math.min(2, (target - s.prosperity) * 0.2)));
    // How long it has been hungry, and its stores at the end of winter (N30's bounds).
    if (s.food < FAMINE()) s.hungrySince ??= day;
    else delete s.hungrySince;
    if (seasonOf(day) === "winter" && seasonOf(day + 1) !== "winter" && s.harvest) s.harvest.end = Math.round(s.food * 10) / 10;
    // People.
    if (s.food < FAMINE()) {
      const lost = own ? 0 : roundBy(rng, s.population * perDay(STARVING_SHARE()));
      s.population = Math.max(0, s.population - lost);
      if ((own ? rng() < 0.15 : lost > 0 && rng() < 0.15)) realmNews(realm, day, s.id, "famine", `Hunger in ${s.name}: people are going without bread.`, 4, [s.name]);
      tally(realm, "starved", lost);
    } else if (!own && s.food > 30 && s.prosperity > 35) {
      // Other peoples breed at their own pace (N54 B3): goblins fast, giants and elves slowly.
      const breed = s.species ? (peopleOf(s.species)?.economy?.breed ?? 1) : 1;
      s.population += roundBy(rng, s.population * perDay(GROWTH()) * (s.prosperity / 50) * breed);
    }
    build(realm, s, day);
    housesDay(realm, s, day);
    growOrEmpty(realm, s, day, own);
  }
  migrate(realm, day, rng, live);
}

const NONE: ReadonlySet<string> = new Set();

/** People per house against what it holds, past which a place with coin builds more houses. */
export const HOUSE_CROWDING = knob("realm.house_crowding", 1.25, [0, 5], "People per house against what it holds, past which a place with coin builds more houses.");
/** Copper a house costs, by size of place. */
export const HOUSE_COST = knob("realm.house_cost", 30, [0, 120], "Copper a house costs, by size of place.", { int: true });

/** A crowded place with coin builds houses (N25): the map gets them, appended, so nobody's home moves. */
function housesDay(realm: Realm, s: Settlement, day: number): void {
  if (crowding(s) < HOUSE_CROWDING()) return;
  const add = Math.max(1, Math.ceil(housesOf(s) * 0.06));
  const cost = Math.round(add * HOUSE_COST() * KIND_SCALE[s.kind]);
  if (s.treasury < cost * 2) return;
  sink(realm, `s:${s.id}`, cost, "new houses", undefined, day);
  s.houses = housesOf(s) + add;
  tally(realm, "houses", add);
  realmNews(realm, day, s.id, "building", `${s.name} has built ${add === 1 ? "a new house" : `${add} new houses`} for its growing people.`, 1, [s.name]);
}

/** Finish a building that's done, or start the one needed if the coffers allow. */
function build(realm: Realm, s: Settlement, day: number): void {
  if (s.project && day >= s.project.done) {
    const b = s.project.building;
    s.buildings[b] = Math.min(MAX_LEVEL[s.kind], level(s, b) + 1);
    s.project = null;
    tally(realm, "buildings");
    const lead = s.leader ? realm.figures[s.leader] : undefined;
    if (lead) {
      addRenown(lead, 2);
      addDeed(lead, `raised the ${b} of ${s.name}`);
      noteDay(lead, "built", day);
    }
    realmNews(realm, day, s.id, "building", `${s.name} finished ${b === "farms" ? "clearing new fields" : `building ${BUILDING_WORDS[b]}`} (level ${s.buildings[b]}).`, b === "walls" || b === "guildhall" ? 4 : 3, [s.name]);
    return;
  }
  if (s.project) return;
  const need = neededBuilding(realm, s, day);
  if (!need) return;
  // A good steward or clerk builds for less (N69).
  const cost = Math.round(buildCost(s, need.building) * worksMod(realm, s) * timberCost(realm, s.id) * materialCost(realm, s.id));
  // N96: a building is a site its builder (the town, a guild, the church, a family, a lord) pays for as the hands work (game/works/).
  if (config.society.projects && need.building !== "farms") {
    beginBuilding(realm, s, need.building, need.why, cost, day, councilSites(realm).has(s.id), buildOpts(realm));
    return;
  }
  if (s.treasury < cost * 1.2) {
    // A hungry place that cannot pay for new fields clears them by hand, slowly: a village whose land never quite fed it spent every
    // copper it earned on bought grain and never saved for a farm, and starved for years (N22's food-band, the marsh villages above all).
    if (need.building !== "farms" || s.food >= 35) return;
    s.project = { building: "farms", done: day + 4 * seasonDays(), cost: 0 };
    tally(realm, "projects");
    realmNews(realm, day, s.id, "building", `The people of ${s.name} have taken up axes and spades to clear new fields by their own hands.`, 2, [s.name], { why: "they are hungry and the coffers cannot pay for it" });
    return;
  }
  sink(realm, `s:${s.id}`, cost, `building ${need.building}`, undefined, day);
  // Its stone or clay is dug from its own land (N79).
  digForBuilding(realm, s, cost, `building ${need.building}`, day);
  s.project = { building: need.building, done: day + 4 + level(s, need.building) * 3, cost };
  tally(realm, "projects");
  realmNews(realm, day, s.id, "building", `${s.name} has started ${need.building === "farms" ? "clearing new fields" : `building ${BUILDING_WORDS[need.building]}`} ${need.why}.`, 2, [s.name], { why: need.why });
}

/** A place that grew enough is promoted; one that emptied is abandoned (its people and figures go elsewhere). */
function growOrEmpty(realm: Realm, s: Settlement, day: number, own = false): void {
  const next = NEXT_KIND[s.kind];
  // A village becomes a town only with a ring of defences and a market, a town a city only with stone walls (N91): short of that it waits.
  if (next && s.population >= KIND_POPULATION[next] && mayGrow(realm, s, next, day)) {
    const was = s.kind;
    s.kind = next;
    tally(realm, "promotions");
    realmNews(realm, day, s.id, "growth", `${s.name} has grown from a ${was} into a ${next}.`, 5, [s.name]);
    // It takes in more of the land round it (N91).
    onGrown(realm, s, day);
  }
  // A hamlet founded in play (N63) gets a season to fill before it can be given up.
  const young = s.founded !== undefined && day - s.founded.day < 12;
  // A hamlet founded in play that has gone hungry a whole season with few hands is given up: its settlers go where there is bread rather
  // than starve on cleared ground (2026-12-17: an eight-soul hamlet with no fields and no coin hungry for 66 days in a ten-year run).
  const failed = s.founded !== undefined && s.population < 2 * holdsAt(s) && s.hungrySince !== undefined && day - s.hungrySince >= seasonDays();
  if ((s.population < holdsAt(s) || failed) && s.kind !== "capital" && !young) {
    s.abandoned = true;
    // Somewhere to go even from an inn on the road, which has no roads of its own (abandon.ts).
    const to = refugeFor(realm, s);
    // Its people (if they are rows) walk there in the day's moves (game/people/migration.ts).
    if (!own) {
      if (to) to.population += s.population;
      s.population = 0;
    }
    onAbandoned(realm, s, to, day);
    tally(realm, "abandoned");
    realmNews(realm, day, s.id, "abandoned", `${s.name} stands empty: the last of its people have left${to ? ` for ${to.name}` : ""}.`, 6, [s.name, ...(to ? [to.name] : [])]);
  }
}

/** People move to better places one road away; ambitious figures too. */
function migrate(realm: Realm, day: number, rng: Rng, live: ReadonlySet<string>): void {
  for (const s of Object.values(realm.settlements)) {
    // People who are rows move as households (game/people/migration.ts), between places that both have them.
    if (s.abandoned || s.population < 10 || live.has(s.id)) continue;
    const fleeing0 = s.food < FAMINE() || (s.lastRaided !== undefined && day - s.lastRaided <= 2);
    // A small place only empties out when it has to.
    if (!fleeing0 && s.population < 30) continue;
    const better = neighbours(realm, s.id)
      .filter((n) => !live.has(n.id) && n.prosperity - s.prosperity > 15 && n.food > 30)
      .sort((a, b) => b.prosperity - a.prosperity)[0];
    const fleeing = s.food < FAMINE() || (s.lastRaided !== undefined && day - s.lastRaided <= 2);
    if (!better && !fleeing) continue;
    const to = better ?? neighbours(realm, s.id).filter((n) => !live.has(n.id)).sort((a, b) => b.prosperity - a.prosperity)[0];
    if (!to) continue;
    const share = fleeing ? perDay(FLEEING_SHARE()) : perDay(BETTER_SHARE()) * ((to.prosperity - s.prosperity) / 15);
    const moving = Math.min(s.population - 5, roundBy(rng, s.population * share));
    if (moving <= 0) continue;
    s.population -= moving;
    to.population += moving;
    tally(realm, "migrants", moving);
    if (moving >= 3) sendArrival(realm, to.id, { day, kind: "refugees", count: Math.min(4, Math.ceil(moving / 3)), by: s.name });
    if (fleeing && moving >= 5 && rng() < 0.3) realmNews(realm, day, s.id, "refugees", `Folk are leaving ${s.name} for ${to.name}: ${moving} gone of late.`, 3, [s.name, to.name]);
  }
  // An ambitious figure in a poor place looks for better.
  for (const f of Object.values(realm.figures)) {
    if (!f.alive || f.talks || !f.home || f.role === "beast" || f.ambition < 0.6) continue;
    const home = realm.settlements[f.home];
    if (!home || home.leader === f.id || home.prosperity >= 35 || rng() >= 0.08) continue;
    const to = neighbours(realm, home.id).filter((n) => n.prosperity - home.prosperity >= 20).sort((a, b) => b.prosperity - a.prosperity)[0];
    if (!to) continue;
    f.home = to.id;
    f.superior = to.leader;
    tally(realm, "movers");
    realmNews(realm, day, home.id, "moved", `${titled(f)} has left ${home.name} to seek a better life in ${to.name}.`, 2, [f.name, home.name, to.name], { why: `${home.name} is poor (prosperity ${Math.round(home.prosperity)}) and ${to.name} is better off, and ${f.name} is ambitious` });
  }
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

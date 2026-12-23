import { config } from "../../config.js";
import { MARKET_EVERY, festivalOn, marketOffsetOf } from "../events-calendar.js";
import { servicesHere } from "../faith/life.js";
import { FEAST_NAMES, feastOn, feastWill, type FeastKind } from "../feasts/day.js";
import { courtAt } from "../justice/courts.js";
import { contestOn, gameHour } from "../leisure/contests.js";
import { peekPart } from "../liveness/common.js";
import type { LeisureState } from "../leisure/events.js";
import { roadDataOf } from "../road/generateRoads.js";
import { journeysOf } from "../road/journeys.js";
import { marketTownOf, SELLERS } from "../road/trips/market.js";
import { peekStatecraft } from "../statecraft/state.js";
import { peekTribes } from "../tribes/day.js";
import { armiesHeadedFor } from "../war/march.js";
import { seasonOf, weatherAtSite } from "../weather.js";
import { fairDay, hasMarket } from "../works/civic.js";
import { crewFrom, H, raise, say, shifts, task, unit, type OccCtx } from "./model.js";

/**
 * What people know is coming (N122): the days before are for getting ready, the day itself for being there, and the day after for clearing
 * up. Market day, the feasts of the year, the season's festival, fairs, tournaments, a holy day, the judge, the ruler on progress, a storm,
 * the winter, a journey, and an enemy on the road.
 */
const TRADES = ["stallholder", "merchant", "weaver", "potter", "baker", "cobbler", "tailor", "smith", "fisher", "herbalist"] as const;
/** Who stays at their counter or their post while others gather. */
const STAYS = ["guard", "slave", "innkeeper", "server"] as const;

export const isMarketDay = (c: Pick<OccCtx, "s">, day: number): boolean => hasMarket(c.s) && (day + marketOffsetOf(c.s.id)) % MARKET_EVERY() === 0;

export function ahead(c: OccCtx): void {
  soldiersComing(c);
  journeys(c);
  tournaments(c);
  for (const d of [-1, 0, 1, 2]) {
    const kind = feastOn(c.day + d);
    if (kind) feast(c, kind, c.day + d);
    const name = festivalOn(c.day + d);
    if (name && !kind) festival(c, name, c.day + d);
    if (fairOn(c, c.day + d)) fair(c, c.day + d);
  }
  progress(c);
  for (const d of [-1, 0, 1]) if (isMarketDay(c, c.day + d) && !bigDay(c, c.day + d)) market(c, c.day + d);
  toMarket(c);
  games(c);
  court(c);
  holyDay(c);
  weatherAhead(c);
}

/** A day already given over to something bigger than a market. */
export const bigDay = (c: OccCtx, day: number): boolean => feastOn(day) !== null || festivalOn(day) !== null || fairOn(c, day);

const leisure = (c: OccCtx) => peekPart<LeisureState>(c.realm, "leisure")?.events ?? [];
const fairOn = (c: OccCtx, day: number): boolean => fairDay(c.realm, c.s, day) || leisure(c).some((e) => e.kind === "fair" && e.site === c.s.id && e.day === day);

// ---------- market day ----------

function market(c: OccCtx, on: number): void {
  const key = `market:${on}`;
  const { realm, s, day } = c;
  // The stalls go up the afternoon before, and come down as the day ends.
  const hands = Math.max(2, Math.min(6, Math.round(c.rows.length / 40)));
  const crew = crewFrom(c, key, hands);
  const up = shifts(realm, `${key}:${s.id}`, on - 1, on - 1, 780 / Math.max(1, crew.length), [13 * H, 15.5 * H], 20 * H);
  const down = shifts(realm, `${key}:${s.id}:down`, on, on, 420 / Math.max(1, crew.length), [15.5 * H, 17 * H], 20 * H);
  raise(c, { id: key, kind: "stalls", spot: "stalls", crew, up, down });
  if (day === on - 1) {
    task(c, { key: `${key}:pack`, doing: "getting their goods ready for market day", at: "home", hold: "sack", from: 14.5 * H, to: 18.5 * H, stay: [50, 150], jobs: [...TRADES], share: 0.85 });
    task(c, { key: `${key}:pick`, doing: "picking and bundling for market day", at: "fields", hold: "basket", from: 14 * H, to: 17 * H, stay: [60, 130], jobs: ["farmer"], share: 0.4 });
    say(c, ["Market tomorrow.", "I've still the baskets to pack."], ["You'll have a stall tomorrow?", "If the carpenters ever finish it."]);
  } else if (day === on) {
    task(c, { key: `${key}:sell`, doing: "selling at the market", at: "stage:stalls", hold: "basket", from: 6 * H, to: 8.75 * H, stay: [5 * H, 8 * H], jobs: ["stallholder", "merchant"] });
    task(c, { key: `${key}:sell2`, doing: "selling what they made at the market", at: "market", hold: "basket", from: 6.25 * H, to: 9 * H, stay: [4 * H, 7.5 * H], jobs: [...TRADES, "farmer"], share: 0.4 });
    task(c, { key: `${key}:buy`, doing: "at the market for the household", at: "market", hold: "basket", from: 7.5 * H, to: 14.5 * H, stay: [45, 160], one: true });
    task(c, { key: `${key}:look`, doing: "looking round the market", at: "market", from: 9 * H, to: 15 * H, stay: [30, 120], ages: [6, 99], share: 0.4, post: true, not: [...STAYS] });
    task(c, { key: `${key}:pack-up`, doing: "packing up what is left", at: "market", hold: "sack", from: 15.25 * H, to: 17 * H, stay: [25, 70], jobs: [...TRADES] });
    say(c, ["What do they want for eggs?", "Robbery."], ["Found what you came for?", "Found three things I didn't."], ["Busy today.", "It's market day. When isn't it?"]);
  }
}

/** A village whose market is in the town down the road: what goes to it is made ready the evening before they set out. */
function toMarket(c: OccCtx): void {
  if (c.s.kind !== "hamlet" && c.s.kind !== "village") return;
  const to = marketTownOf(c.realm, roadDataOf(c.realm), c.s);
  if (!to || (c.day + 1 + to.walk + marketOffsetOf(to.id)) % MARKET_EVERY() !== 0) return;
  const name = c.realm.settlements[to.id]!.name;
  task(c, { key: `to-market:${c.day}`, doing: `loading up for the market in ${name}`, at: "home", hold: "sack", from: 15 * H, to: 18 * H, stay: [40, 110], jobs: [...SELLERS] as never, share: 0.3 });
  say(c, [`Are you for ${name} tomorrow?`, "If the axle holds."]);
}

// ---------- feasts, festivals, fairs, tournaments ----------

const PREPARING: Record<FeastKind | "festival", Array<[doing: string, at: string, hold: string]>> = {
  midsummer: [["carrying wood for the bonfire", "stage:feast", "sack"], ["cutting green branches", "fields", "basket"], ["bringing flowers in for the maypole", "square", "basket"]],
  harvest: [["bringing the last sheaves in for the feast", "stage:feast", "sack"], ["plaiting corn dollies", "home", "basket"], ["rolling barrels to the square", "stage:feast", "plank"]],
  midwinter: [["dragging in the great log", "stage:feast", "plank"], ["bringing in holly and ivy", "square", "basket"], ["carrying wood for the fire", "stage:feast", "sack"]],
  festival: [["hanging bunting", "square", "basket"], ["rolling barrels to the square", "stage:feast", "plank"]],
};

function readying(c: OccCtx, key: string, name: string, kind: FeastKind | "festival", to: number, much: number): void {
  PREPARING[kind].forEach(([doing, at, hold], k) => task(c, { key: `${key}:ready${k}:${to}`, doing, at, hold, from: 9 * H, to: 16 * H, stay: [70, 170], share: 0.13 * much, ages: [12, 60], ...(k === 2 ? { ages: [8, 40] as [number, number] } : {}) }));
  task(c, { key: `${key}:dance:${to}`, doing: `practising the dances for ${name}`, at: "square", from: 17 * H, to: 19.5 * H, stay: [40, 100], ages: [12, 30], share: 0.35 * much });
  if (to === 1) {
    task(c, { key: `${key}:bake`, doing: `baking for ${name}`, at: "home", hold: "basket", from: 10 * H, to: 17 * H, stay: [80, 200], one: true });
    task(c, { key: `${key}:clothes`, doing: "airing their good clothes", at: "home", from: 9 * H, to: 18 * H, stay: [25, 60], one: true, share: 0.6 });
    task(c, { key: `${key}:garlands`, doing: "making garlands", at: "square", hold: "basket", from: 13 * H, to: 16.5 * H, stay: [50, 130], ages: [5, 15], share: 0.6 });
  }
}

function clearing(c: OccCtx, key: string, name: string): void {
  task(c, { key: `${key}:lie-in`, doing: `sleeping off ${name}`, at: "in", from: 5.5 * H, to: 7 * H, stay: [90, 240], share: 0.4, not: ["innkeeper"] });
  task(c, { key: `${key}:sweep`, doing: `sweeping up after ${name}`, at: "square", hold: "staff", from: 8 * H, to: 11 * H, stay: [50, 140], share: 0.12 });
  task(c, { key: `${key}:return`, doing: "carrying borrowed pots and benches home", at: "square", hold: "plank", from: 9 * H, to: 13 * H, stay: [30, 80], one: true, share: 0.25 });
  say(c, ["My head.", "You danced on the table."], [`That was a ${name}.`, "Help me with this bench."]);
}

/** A storm on the day itself: the food is eaten at home, and those near the inn or with room to spare have the neighbours in. */
function keptIndoors(c: OccCtx, key: string, name: string): boolean {
  if (weatherAtSite(c.realm, c.s.id, c.day) !== "storm") return false;
  task(c, { key: `${key}:inn`, doing: `keeping ${name} at the inn, out of the storm`, at: "inn", hold: "mug", from: 14 * H, to: 18 * H, stay: [2 * H, 5 * H], share: 0.25, post: true, wet: true, not: [...STAYS] });
  task(c, { key: `${key}:in`, doing: `keeping ${name} at home, out of the storm`, at: "in", from: 13 * H, to: 17 * H, stay: [3 * H, 6 * H], ages: [3, 99], together: "home", post: true, wet: true, not: [...STAYS] });
  say(c, [`All that baking, and it storms on ${name}!`, "Come in to ours. There's plenty."]);
  return true;
}

function feast(c: OccCtx, kind: FeastKind, on: number): void {
  const name = FEAST_NAMES[kind];
  const how = feastWill(c.realm, c.s, c.day).how;
  const key = `feast:${on}`;
  if (how === "none" || c.s.population < 20) {
    if (on >= c.day) say(c, [`There'll be no ${name} this year.`, "Not with things as they are."]);
    return;
  }
  const much = how === "poor" ? 0.45 : 1;
  const crew = crewFrom(c, key, Math.max(2, Math.min(8, Math.round((c.rows.length / 30) * much))));
  raise(c, { id: key, kind: "feast", what: how === "poor" ? `${kind}:poor` : kind, spot: "feast", crew, up: shifts(c.realm, `${key}:${c.s.id}`, on - 2, on, 2100 / Math.max(1, crew.length)), down: shifts(c.realm, `${key}:${c.s.id}:down`, on + 1, on + 1, 900 / Math.max(1, crew.length)) });
  if (on > c.day) {
    readying(c, key, name, kind, on - c.day, much);
    say(c, [`${on - c.day === 1 ? "Tomorrow" : "Two days"} to ${name}!`, "And nothing baked."], [`Will you dance at ${name}?`, "If you ask nicely."]);
  } else if (on === c.day) {
    if (keptIndoors(c, key, name)) return;
    task(c, { key: `${key}:last`, doing: `getting the food out for ${name}`, at: "stage:feast", hold: "basket", from: 10 * H, to: 13 * H, stay: [40, 90], one: true, share: 0.4 });
    // Work stops early, and nearly everyone comes: households together, when they are ready, and home when they have had enough.
    task(c, { key: `${key}:there`, doing: how === "poor" ? `keeping a poor ${name}` : `at the feast of ${name}`, at: "square", from: 12.5 * H, to: 17.5 * H, stay: [3 * H, 7.5 * H], ages: [3, 99], share: how === "poor" ? 0.55 : 0.94, together: "home", post: true, not: [...STAYS] });
    say(c, [`A good ${name} to you!`, "And to yours!"], ["Have you tried the pie?", "Twice."], ["They've done the square up well.", "Took them two days."]);
  } else clearing(c, key, name);
}

function festival(c: OccCtx, name: string, on: number): void {
  if (c.rows.length > 0 && c.rows.length < 12) return;
  const key = `festival:${on}`;
  const crew = crewFrom(c, key, Math.max(2, Math.min(5, Math.round(c.rows.length / 50))));
  raise(c, { id: key, kind: "platform", spot: "feast", crew, up: shifts(c.realm, `${key}:${c.s.id}`, on - 1, on, 900 / Math.max(1, crew.length)), down: shifts(c.realm, `${key}:${c.s.id}:down`, on + 1, on + 1, 500 / Math.max(1, crew.length)) });
  if (on === c.day + 1) {
    readying(c, key, `the ${name} festival`, "festival", 1, 0.8);
    say(c, [`It's the ${name} festival tomorrow.`, "I know. I've been baking since noon."]);
  } else if (on === c.day) {
    if (keptIndoors(c, key, "the festival")) return;
    task(c, { key: `${key}:there`, doing: "at the festival", at: "square", from: 13.5 * H, to: 19 * H, stay: [2.5 * H, 6 * H], ages: [3, 99], share: 0.85, together: "home", post: true, not: [...STAYS] });
    say(c, ["Come on, the music's started!", "I'm coming, I'm coming."]);
  } else if (on === c.day - 1) clearing(c, key, "the festival");
}

function fair(c: OccCtx, on: number): void {
  const key = `fair:${on}`;
  const crew = crewFrom(c, key, Math.max(3, Math.min(8, Math.round(c.rows.length / 40))));
  raise(c, { id: key, kind: "tents", spot: "tents", crew, up: shifts(c.realm, `${key}:${c.s.id}`, on - 2, on - 1, 2400 / Math.max(1, crew.length)), down: shifts(c.realm, `${key}:${c.s.id}:down`, on + 1, on + 1, 1000 / Math.max(1, crew.length)) });
  if (on > c.day) {
    task(c, { key: `${key}:goods${on - c.day}`, doing: "making ready for the fair", at: "work", hold: "sack", from: 11 * H, to: 17 * H, stay: [90, 240], jobs: [...TRADES] });
    task(c, { key: `${key}:beds${on - c.day}`, doing: "making up beds for the fair's visitors", at: "home", hold: "basket", from: 10 * H, to: 16 * H, stay: [40, 90], one: true, share: 0.3 });
    say(c, ["They're putting the fair up already.", "I've been saving since spring."]);
  } else if (on === c.day) {
    if (weatherAtSite(c.realm, c.s.id, c.day) === "storm") return say(c, ["The fair's blown half away.", "They'll not get their money back."]);
    task(c, { key: `${key}:sell`, doing: "selling at the fair", at: "stage:tents", hold: "tray", from: 7 * H, to: 9 * H, stay: [7 * H, 11 * H], jobs: [...TRADES], share: 0.8 });
    task(c, { key: `${key}:there`, doing: "at the fair", at: unit(c, key) < 0.5 ? "stage:tents" : "market", from: 9.5 * H, to: 17 * H, stay: [2 * H, 6 * H], ages: [3, 99], share: 0.88, together: "home", post: true, not: [...STAYS] });
    say(c, ["Did you see the man with the bear?", "I saw what he charged."], ["Hold on to your purse in here.", "I left it at home."]);
  } else if (on === c.day - 1) clearing(c, key, "the fair");
}

function tournaments(c: OccCtx): void {
  for (const ev of leisure(c)) {
    if (ev.kind !== "tournament" || ev.site !== c.s.id || ev.day - c.day > 3 || c.day - ev.day > 2) continue;
    const key = ev.id;
    const crew = crewFrom(c, key, Math.max(4, Math.min(10, Math.round(c.rows.length / 35))));
    raise(c, { id: key, kind: "lists", spot: "lists", crew, up: shifts(c.realm, key, ev.day - 3, ev.day - 1, 4200 / Math.max(1, crew.length)), down: shifts(c.realm, `${key}:down`, ev.day + 1, ev.day + 2, 1800 / Math.max(1, crew.length)) });
    const riders = ev.entrants.filter((id) => c.rows.some((r) => r.id === id));
    if (ev.day > c.day) {
      if (riders.length > 0) task(c, { key: `${key}:practice${ev.day - c.day}`, doing: "practising for the tournament", at: "stage:lists", hold: "lance", ids: riders, from: 8 * H, to: 12 * H, stay: [90, 240], post: true });
      task(c, { key: `${key}:watch${ev.day - c.day}`, doing: "watching the lists go up", at: "stage:lists", from: 12 * H, to: 18 * H, stay: [15, 50], ages: [6, 15], share: 0.4 });
      say(c, [`Knights in ${c.s.name}. Imagine it.`, "Imagine what they'll eat."]);
    } else if (ev.day === c.day) {
      if (riders.length > 0) task(c, { key: `${key}:ride`, doing: "riding in the tournament", at: "stage:lists", hold: "lance", ids: riders, from: 9 * H, to: 10 * H, stay: [6 * H, 8 * H], post: true });
      task(c, { key: `${key}:there`, doing: "watching the tournament", at: "stage:lists", from: 9.5 * H, to: 14 * H, stay: [2.5 * H, 6 * H], ages: [4, 99], share: 0.85, together: "home", post: true, not: [...STAYS] });
      say(c, ["Who have you got your coin on?", "The one still on his horse."]);
    } else if (ev.day === c.day - 1) clearing(c, key, "the tournament");
  }
}

/** The games of a contest day (at festivals, and on some market days): a crowd for each, at its hour. */
function games(c: OccCtx): void {
  if (!config.leisure || !contestOn(c.realm, c.s.id, c.day)) return;
  for (const [g, name] of [["archery", "the archery"], ["wrestling", "the wrestling"], ["foot_race", "the foot race"]] as const) {
    const at = gameHour(c.realm, c.s.id, c.day, g) * H;
    task(c, { key: `game:${g}:${c.day}`, doing: `watching ${name}`, at: "square", from: at - 20, to: at + 15, stay: [40, 70], ages: [6, 99], share: 0.22, post: true, not: [...STAYS] });
  }
  if (!bigDay(c, c.day)) say(c, ["There's games in the square today.", "Then I've work to be late for."]);
}

// ---------- the judge, the ruler, the holy day ----------

function court(c: OccCtx): void {
  const sits = courtAt(c.realm, c.s, c.day);
  if (!sits) return;
  if (c.day - sits.arrived < 2) {
    task(c, { key: `court:${sits.arrived}:hall${c.day}`, doing: "setting out benches for the judge", at: "hall", hold: "plank", from: 9 * H, to: 14 * H, stay: [50, 120], jobs: ["clerk", "servant", "labourer"], share: 0.25 });
    say(c, [`The judge is come. ${sits.judgeName}.`, "Then somebody had better start sweating."]);
  }
  task(c, { key: `court:watch:${c.day}`, doing: `hearing cases before ${sits.judgeName}`, at: "hall", from: 9.5 * H, to: 14 * H, stay: [50, 150], share: 0.06, post: true, not: [...STAYS] });
}

function progress(c: OccCtx): void {
  const all = Object.values(peekStatecraft(c.realm)?.progress ?? {}).filter((p) => p.ended === undefined);
  for (const p of all) {
    const next = p.towns[p.towns.indexOf(p.at) + 1];
    const comes = p.at === c.s.id ? p.arrived : next === c.s.id ? p.until : null;
    if (comes === null || comes - c.day > 2) continue;
    const key = `progress:${p.k}:${c.s.id}:${p.since}`;
    if (comes > c.day) {
      task(c, { key: `${key}:sweep${comes - c.day}`, doing: `sweeping the street for ${p.rulerName}`, at: "home", hold: "staff", from: 8 * H, to: 17 * H, stay: [30, 90], one: true, share: 0.7 });
      task(c, { key: `${key}:banners${comes - c.day}`, doing: `hanging banners for ${p.rulerName}`, at: "hall", hold: "banner", from: 10 * H, to: 16 * H, stay: [50, 120], jobs: ["servant", "clerk", "tailor", "weaver"], share: 0.5 });
      say(c, [`${p.rulerName} is coming here. Here!`, "Hide the pig, then. And sweep."]);
    }
    const crew = crewFrom(c, key, 4);
    raise(c, { id: key, kind: "platform", spot: "royal", crew, up: shifts(c.realm, key, comes - 2, comes, 360), down: next !== c.s.id ? shifts(c.realm, `${key}:down`, p.until, p.until, 180) : [] });
    if (comes === c.day) task(c, { key: `${key}:cheer`, doing: `out to see ${p.rulerName} come in`, at: "gate", from: 10 * H, to: 12.5 * H, stay: [50, 130], ages: [3, 99], share: 0.7, together: "home", post: true, not: [...STAYS] });
    else if (comes < c.day) task(c, { key: `${key}:court:${c.day}`, doing: `at ${p.rulerName}'s court`, at: "stage:royal", from: 9.5 * H, to: 15 * H, stay: [40, 140], share: 0.12, post: true, not: [...STAYS] });
  }
}

function holyDay(c: OccCtx): void {
  if (!config.society.belief) return;
  if (servicesHere(c.realm, c.s, c.day + 1)) {
    task(c, { key: `holy:${c.day}:sweep`, doing: "making the temple ready for the holy day", at: "temple", hold: "candle", from: 13 * H, to: 17 * H, stay: [50, 140], jobs: ["priest", "acolyte"] });
    task(c, { key: `holy:${c.day}:wash`, doing: "washing and mending clothes for the holy day", at: "home", hold: "basket", from: 14 * H, to: 18 * H, stay: [30, 80], one: true, share: 0.5 });
  }
  if (servicesHere(c.realm, c.s, c.day)) task(c, { key: `holy:${c.day}:after`, doing: "talking outside the temple", at: "temple", from: 10.25 * H, to: 11.5 * H, stay: [20, 70], devout: true, share: 0.6, post: true, not: ["guard", "slave"] });
}

// ---------- the weather, the winter, the road ----------

function weatherAhead(c: OccCtx): void {
  const { day, s, realm } = c;
  const [was, now, next] = [weatherAtSite(realm, s.id, day - 1), weatherAtSite(realm, s.id, day), weatherAtSite(realm, s.id, day + 1)];
  if (next === "storm" && now !== "storm") {
    task(c, { key: `storm:${day}:shut`, doing: "closing the shutters and tying things down before the storm", at: "home", hold: "hammer", from: 14.5 * H, to: 18.5 * H, stay: [30, 80], one: true, wet: true });
    task(c, { key: `storm:${day}:beasts`, doing: "bringing the beasts and the hay in before the storm", at: "fields", hold: "sack", from: 14 * H, to: 17 * H, stay: [60, 130], jobs: ["farmer"], share: 0.8, wet: true });
    say(c, ["Smell that? There's a storm on the way.", "I've the shutters to see to."]);
  }
  if (was === "storm" && now !== "storm") task(c, { key: `storm:${day}:mend`, doing: "mending the roof after the storm", at: "home", hold: "hammer", from: 7.5 * H, to: 12 * H, stay: [60, 180], one: true, share: 0.45 });
  const season = seasonOf(day);
  const late = season === "autumn" && seasonOf(day + 6) === "winter";
  if (season === "winter" || late) task(c, { key: `wood:${day}`, doing: late ? "stacking wood for the winter" : "splitting firewood", at: "home", hold: "hammer", from: 8 * H, to: 16 * H, stay: [30, 90], one: true, share: late ? 0.5 : 0.3 });
  if (late) say(c, ["Have you wood enough?", "Is there ever enough?"]);
}

/** Those who set out today (their goodbyes are at home, not at the inn: townsfolk.ts), and whoever sees them to the gate. */
function journeys(c: OccCtx): void {
  const start = (c.day - 1) * 1440;
  let n = 0;
  for (const j of journeysOf(c.realm)) {
    if (j.path[0] !== c.s.id || j.closed || j.depart < start || j.depart >= start + 1440 || j.kind === "army") continue;
    if (n++ >= 12) break;
    const leaves = j.depart - start;
    const ids = j.party.map((t) => t.person);
    task(c, { key: `pack:${j.id}`, doing: "packing for the road", at: "home", hold: "sack", ids, from: Math.max(4 * H, leaves - 150), to: Math.max(4 * H, leaves - 90), stay: [60, 80], together: "all", post: true, wet: true });
    task(c, { key: `off:${j.id}`, doing: "at the gate, ready for the road", at: "gate", hold: "sack", ids, from: Math.max(4 * H, leaves - 25), to: Math.max(4 * H, leaves - 20), stay: [60, 60], together: "all", post: true, wet: true });
    const homes = [...new Set(ids.map((id) => c.store?.people.get(id)?.home).filter((h): h is number => typeof h === "number"))].slice(0, 4);
    if (homes.length > 0) task(c, { key: `bye:${j.id}`, doing: `seeing ${j.party[0]!.name.split(" ")[0]} off on the road`, at: "gate", homes, one: true, from: Math.max(4 * H, leaves - 20), to: Math.max(4 * H, leaves - 15), stay: [30, 45], ages: [6, 99], post: true });
  }
}

// ---------- an enemy on the road ----------

function soldiersComing(c: OccCtx): void {
  const army = armiesHeadedFor(c.realm, c.s.id).filter((a) => a.side === "attackers")[0];
  const w = peekTribes(c.realm)?.warlord;
  const host = !army && w && !w.ended && w.target === c.s.id ? w : undefined;
  if (!army && !host) return;
  const since = army ? c.day - Math.max(0, (army.camp?.marchDays ?? 1) - 1) : c.day - (c.day % 14);
  const key = army ? `army:${army.id}` : `host:${host!.rose}`;
  const crew = crewFrom(c, key, Math.max(4, Math.min(12, Math.round(c.rows.length / 20))));
  raise(c, { id: key, kind: "barricade", spot: "barricade", crew, up: shifts(c.realm, `${key}:${c.s.id}`, since, since + 4, 3200 / Math.max(1, crew.length), [6.5 * H, 8 * H], 18 * H), down: [] });
  task(c, { key: `${key}:hide:${c.day}`, doing: "hiding food and coin before the soldiers come", at: "home", hold: "chest", from: 8 * H, to: 18 * H, stay: [40, 120], one: true, share: 0.6, wet: true });
  task(c, { key: `${key}:water:${c.day}`, doing: "filling every bucket in the house", at: "square", hold: "bucket", from: 8 * H, to: 17 * H, stay: [25, 60], one: true, share: 0.5 });
  task(c, { key: `${key}:drill:${c.day}`, doing: "drilling with the watch", at: "square", hold: "spear", from: 9 * H, to: 16 * H, stay: [60, 150], ages: [16, 45], gender: "male", share: 0.3 });
  say(c, ["How far off are they?", "Too near. Help me with this chest."], ["Will the barricade hold?", "It has to."]);
}


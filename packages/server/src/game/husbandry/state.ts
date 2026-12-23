import { knob } from "../../catalog/tuning.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/**
 * Land and animals (N102): the state, kept in `realm.society.husbandry` (an optional part, so no save bump).
 *
 * A place's own sights and counts are in `places` (by place id); the household beasts (X2) are in `animals` by an id of their own; long
 * plantings (X12) are in `plantings` by id; what a wild band or beast has learned (X7) is in `beasts` by pack id; the decade's climate (X6)
 * is one record.
 *
 * Determinism (N25.9): the realm's part (realm.ts) runs once a week (day % 7 === 0) and reads only the realm and this phase's state from
 * before today: it rolls the decade's lean and carries a cattle plague or a pest along the roads (as `caught` on the next place, which that
 * place takes up on its own week). A place's week (day.ts) runs on its own weekday, once it has been worked out to yesterday (liveness
 * `homeRows`), and writes only its own entries and rows.
 */

/** The numbers of N102, each a tuning knob: read them by calling, `HU.murrain()`. */
export const HU = {
  // ---- X1 animal plagues and pests ----
  murrain: knob("husbandry.murrain", 0.01, [0, 1], "X1 plagues: Weekly chance a murrain breaks out among a place's cattle by itself (more catch it from a neighbour along the road)."),
  rats: knob("husbandry.rats", 0.015, [0, 1], "X1 plagues: Weekly chance rats get into a full granary (cats keep them down)."),
  blight: knob("husbandry.blight", 0.01, [0, 1], "X1 plagues: Weekly chance blight or locusts take a standing crop in summer and autumn (more after wet weeks)."),
  spread: knob("husbandry.spread", 0.25, [0, 1], "X1 plagues: Weekly chance a plague or pest at a place is carried along a road to a neighbour."),
  pestWeeks: knob("husbandry.pest_weeks", 2, [1, 26], "X1 plagues: Weeks a murrain, rats or blight runs at a place.", { int: true }),
  pestFood: knob("husbandry.pest_food", 1.5, [0, 10], "X1 plagues: Stores a place loses a week to rats or blight (a murrain takes cattle, and a little food)."),
  // ---- X2 domestic animals ----
  oxYears: knob("husbandry.ox_years", 12, [4, 25], "X2 domestic animals: Years an ox works before it dies of age.", { int: true }),
  oxDeath: knob("husbandry.ox_death", 0.002, [0, 1], "X2 domestic animals: Weekly chance a household's ox dies before its time (lamed, sick)."),
  foal: knob("husbandry.foal", 0.02, [0, 1], "X2 domestic animals: Weekly chance a place with a mare and a stallion has a foal."),
  horseSale: knob("husbandry.horse_sale", 0.02, [0, 1], "X2 domestic animals: Weekly chance a horse is sold to another household of the place."),
  horsePrice: knob("husbandry.horse_price", 40, [0, 300], "X2 domestic animals: Copper a horse goes for between households.", { int: true }),
  horseTheft: knob("husbandry.horse_theft", 0.004, [0, 1], "X2 domestic animals: Weekly chance a horse is stolen from a place (more where thieves live)."),
  maxAnimals: knob("husbandry.max_animals", 40, [0, 200], "X2 domestic animals: Most household beasts kept in the books for one place.", { int: true }),
  // ---- X3 clearing and regrowth ----
  clear: knob("husbandry.clear", 0.05, [0, 1], "X3 clearing: Weekly chance a growing place clears a piece of forest for a field (not in winter)."),
  clearTimber: knob("husbandry.clear_timber", 0.04, [0, 0.5], "X3 clearing: Share of the place's timber capacity a clearing takes (game moves off with it)."),
  regrow: knob("husbandry.regrow", 0.004, [0, 0.1], "X3 clearing: Share of an abandoned field that goes back to scrub (then woods) each week."),
  flood: knob("husbandry.flood", 0.15, [0, 1], "X3 clearing: Weekly chance, in a wet week, that a place below cleared land floods (per clearing upstream, at most 3)."),
  // ---- X4 tired soil and fallow ----
  fallow: knob("husbandry.fallow", 0.33, [0, 0.6], "X4 fallow: Share of a place's fields left fallow a year when its lord keeps the old course (the three fields)."),
  forced: knob("husbandry.forced", 0.08, [0, 0.6], "X4 fallow: Share left fallow when a greedy lord forces the land."),
  restWeek: knob("husbandry.rest_week", 0.006, [0, 0.05], "X4 fallow: Soil a fallow field gets back a week (grazing sheep and their muck)."),
  drainWeek: knob("husbandry.drain_week", 0.004, [0, 0.05], "X4 fallow: Extra soil a forced field loses a week."),
  poorYears: knob("husbandry.poor_years", 5, [1, 20], "X4 fallow: Years of forcing after which the land gives a poor decade.", { int: true }),
  // ---- X6 long climate swings ----
  swing: knob("husbandry.swing", 0.6, [0, 1], "X6 climate: How far a decade may lean warm or cold (0: every decade ordinary)."),
  coldFood: knob("husbandry.cold_food", 0.3, [0, 3], "X6 climate: Stores a place loses a week in the short ends of the growing season of a cold decade."),
  // ---- X7 beasts that learn ----
  wary: knob("husbandry.wary", 2, [1, 10], "X7 beasts: Of its own lost to hunters in a season, how many make a band wary (it moves off, and keeps from snares).", { int: true }),
  bold: knob("husbandry.bold", 2, [1, 10], "X7 beasts: Raids won without loss that make a band bold.", { int: true }),
  // ---- X8 mines ----
  strike: knob("husbandry.strike", 0.04, [0, 1], "X8 mines: Weekly chance a place's prospectors find a new vein once its mine runs low or is worked out."),
  badAir: knob("husbandry.bad_air", 0.03, [0, 1], "X8 mines: Weekly chance bad air in the mine lays a miner low."),
  boomWeeks: knob("husbandry.boom_weeks", 14, [1, 104], "X8 mines: Weeks a new strike keeps a boom (tents of newcomers by the mine).", { int: true }),
  // ---- X9 hungry beasts at the door ----
  door: knob("husbandry.door", 0.25, [0, 1], "X9 hungry beasts: Weekly chance, in a hard winter, that hungry wolves or a band come to the edge of a place."),
  bite: knob("husbandry.bite", 0.08, [0, 1], "X9 hungry beasts: Chance such a night ends with someone bitten (hurt, never killed)."),
  // ---- X10 weather in daily life ----
  ale: knob("husbandry.ale", 1, [0, 10], "X10 weather: Copper a household spends at the tavern in a rainy week (to the tavern-keeper's purse).", { int: true }),
  // ---- X11 night ----
  night: knob("husbandry.night", 0.1, [0, 1], "X11 night: Weekly chance, at full danger, of trouble in the night (stock taken, a traveller frightened)."),
  // ---- X12 orchards ----
  plant: knob("husbandry.plant", 0.01, [0, 1], "X12 orchards: Weekly chance a household with coin to spare plants an orchard, a vineyard or a hedge."),
  plantCost: knob("husbandry.plant_cost", 20, [0, 200], "X12 orchards: Copper a household lays out for young trees or vines.", { int: true }),
  bearYears: knob("husbandry.bear_years", 6, [1, 20], "X12 orchards: Years before an orchard or vineyard bears.", { int: true }),
  fruit: knob("husbandry.fruit", 0.15, [0, 2], "X12 orchards: Stores a bearing orchard adds a week in summer and autumn."),
  // ---- caps ----
  maxKept: knob("husbandry.max_kept", 3000, [0, 20000], "caps: household beasts and plantings kept in the realm's books each.", { int: true }),
};

export type PestKind = "murrain" | "rats" | "blight" | "locusts";
export type AnimalKind = "horse" | "ox" | "dog" | "cat";

/** A place's land and animals as it shows this week (the locale's `husbandry`). */
export interface PlaceHusbandry {
  week: number;
  /** X1: the place's cattle (head), and the plague or pest at it (till a day); one caught from a neighbour, taken up next week. */
  cattle: number;
  /** The cattle and sheep by name (herd.ts), the last number given, and who heads each household that keeps beasts (lot to person). */
  herd?: HerdBeast[];
  herdNext?: number;
  owners?: Record<string, string>;
  pest?: { kind: PestKind; since: number; until: number; dead: number; from?: string };
  caught?: { kind: PestKind; day: number; from: string };
  /** X3: pieces of forest cleared (stumps shown till a day), fields gone back to scrub (0..1), floods. */
  cleared: number;
  clearedDay?: number;
  stumps?: number;
  scrub: number;
  regrown: number;
  peak: number;
  flooded?: number;
  /** X4: the course the land is kept in this year, the years it has been forced running, a poor decade till a day. */
  course?: { year: number; rest: number; forced: boolean; plots: number[] };
  forcedYears: number;
  poorUntil?: number;
  /** X8: a mine's boom (till a day), worked out, or failing; bad air this week. */
  boom?: number;
  mine?: "working" | "failing" | "out";
  badAir?: number;
  /** X9: hungry beasts at the edge this week (how many), and what they took. */
  door?: { n: number; kind: string; took: string; day: number; pack?: string };
  /** X10: the week's weather days, as lived (rain, snow, heat). */
  weather?: { rain: number; snow: number; hot: number };
  /** X10: the year the children last went sledding (once a winter). */
  sled?: number;
  /** X11: the night's danger (0..1) and the gates closing at dusk. */
  danger: number;
  gates?: boolean;
  /** X7: beasts near grown wary of the place's snares (pack ids), and bold ones. */
  wary: string[];
  bold: string[];
}

/** A cow or a sheep of the village herd (herd.ts); its name and coat follow from its id. */
export interface HerdBeast {
  id: string;
  kind: "cow" | "sheep";
  /** The home of the household it belongs to (-1: held in common). */
  lot: number;
  born: number;
  died?: number;
  how?: string;
}

export interface Animal {
  id: string;
  kind: AnimalKind;
  name: string;
  /** The household it belongs to (`hh:<site>:<home>`), the place, the home's lot. */
  hh: string;
  site: string;
  lot: number;
  born: number;
  sex: "f" | "m";
  /** Ridden off to war with a levy (till it comes back), stolen by whom. */
  away?: string;
  died?: number;
  how?: string;
}

export interface Planting {
  id: string;
  kind: "orchard" | "vineyard" | "hedge";
  site: string;
  hh: string;
  lot: number;
  /** Who planted it (a row id), the day, when it first bears. */
  by: string;
  planted: number;
  bears: number;
  /** It has borne its first fruit (told once). */
  bore?: boolean;
  burned?: number;
}

/** What a wild band or beast has learned (X7), by pack id. */
export interface BeastMind {
  /** Its own killed by people in the last season (day, by whom). */
  hurt: Array<{ day: number; by: string }>;
  /** Wary till a day (keeps from snares, moved off); bold since a day. */
  wary?: number;
  bold?: number;
  /** A named beast's grudges: the people who killed its own. */
  grudge: string[];
  /** Raids it has seen counted (to tell new wins). */
  raids: number;
}

export interface HusbandryState {
  places: Record<string, PlaceHusbandry>;
  animals: Record<string, Animal>;
  plantings: Record<string, Planting>;
  beasts: Record<string, BeastMind>;
  /** X6: the decade's lean (-1 cold .. 1 warm), and its number. */
  climate: { decade: number; lean: number };
  next: number;
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "husbandry";

export function husbandryPart(realm: Realm): HusbandryState {
  const d = societyPart<Partial<HusbandryState>>(realm, KEY, () => ({}));
  d.places ??= {};
  d.animals ??= {};
  d.plantings ??= {};
  d.beasts ??= {};
  d.climate ??= { decade: -1, lean: 0 };
  d.next ??= 1;
  d.counts ??= {};
  d.last ??= [];
  return d as HusbandryState;
}

export const peekHusbandry = (realm: Realm | null | undefined): HusbandryState | undefined => (realm ? peekPart<HusbandryState>(realm, KEY) : undefined);

export function placeHu(realm: Realm, site: string): PlaceHusbandry {
  return (husbandryPart(realm).places[site] ??= { week: 0, cattle: -1, cleared: 0, scrub: 0, regrown: 0, peak: 0, forcedYears: 0, danger: 0, wary: [], bold: [] });
}

export function count(realm: Realm, key: string, n = 1): void {
  const c = husbandryPart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "husbandry", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = husbandryPart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

/** A new id of the phase's own ("an12"). */
export const nextId = (realm: Realm, prefix: string): string => `${prefix}${husbandryPart(realm).next++}`;

export const huDice = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "husbandry102", ...keys);
export const huUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "husbandry102", ...keys);

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const r2 = (x: number): number => Math.round(x * 100) / 100;

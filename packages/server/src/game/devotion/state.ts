import { config } from "../../config.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";
import { peekFaith } from "../faith/model.js";
import { seasonOf, seasonDays } from "../weather.js";
import { seasonDay } from "@garden-of-eden/shared";

/**
 * Faith lived (N99): the state, kept in `realm.society.devotion` (an optional part, so no save bump).
 *
 * Saints are keyed by the dead townsperson's row id; religious houses, sacred places, hunts and minorities by the place (one each);
 * preachers and clergy by the person's row id; orders of knights by an id of their own (`ko:<church>`).
 *
 * Determinism (N25.9): only the realm's weekly pass (day.ts) writes a place's entries, each place on its own weekday and only once it has
 * been worked out to yesterday (liveness `homeRows`). What a place's own day reads (the choice menu's pulls, `devotionPulls`) is only the
 * person's own faith and its creed. The week reads the dead of the days before today and its own people.
 */

export const DEV = {
  // ---- H1 saints and relics ----
  /** Devotion a dead person needs to be thought holy, and the chance a martyr, a healer or a holy old one is venerated. */
  holy: 0.8,
  martyr: 0.5,
  healer: 0.2,
  elder: 0.06,
  /** Weekly chance a cure is credited to a saint at its shrine, and coin a pilgrim leaves on the saint's day (minted into the church). */
  cure: 0.12,
  offering: 1,
  /** Weekly chance a rich shrine's relics are stolen (to a place nearby), and a pedlar sells fake relics in a place of the faith. */
  theft: 0.01,
  richShrine: 60,
  fake: 0.015,
  // ---- H2 religious houses ----
  /** Weekly chance a place with a temple founds a house (its church rich enough), and the church's coin it needs. */
  found: 0.004,
  foundCoin: 150,
  minPeople: 60,
  /** Most taken in a week (younger sons, orphans, widows), and a house's size. */
  takeIn: 2,
  maxMembers: 24,
  /** What a house makes a week from its brewing and land (sold out of the books, minted into its church), and ale put on the market. */
  brew: 0.6,
  ale: 2,
  /** Chance a raid plunders a house, and the share of its coin that goes. */
  plunder: 0.3,
  // ---- H3 scapegoats ----
  /** A week's bad luck is kept by this, and a hunt starts above `blame` with the place's fear high. */
  luckKeep: 0.8,
  blame: 0.6,
  hunt: 0.25,
  /** Weeks a place rests between hunts; the mob and the mark show this long. */
  huntRest: 26,
  markWeeks: 8,
  // ---- H4 preachers ----
  /** Weekly chance a preacher rises from the people in hard times; weeks they wander; followers at which the movement turns. */
  rise: 0.02,
  wander: 30,
  turnAt: 30,
  // ---- H6 the afterlife ----
  /** Share of a dying devout's household purse left to the church, and a pardon's price. */
  deathbed: 0.1,
  pardon: 4,
  /** Pardons sold in a place in a week before it is resented. */
  resentAt: 4,
  // ---- H7 fasts ----
  /** Meat and ale not eaten in a fasting week, per hundred people; salt fish bought. */
  meatCut: 0.6,
  aleCut: 1.2,
  fish: 0.4,
  /** Weekly chance an undevout glutton or drinker is caught breaking the fast. */
  broken: 0.25,
  // ---- H8 sacred places ----
  /** Weekly chance a banned site is desecrated by zealots; weeks the fear lasts. */
  desecrate: 0.02,
  fearWeeks: 12,
  // ---- H9 clergy ----
  /** Weekly chance a priest's vice is found out; and a priest rises a rank. */
  caught: 0.02,
  rise9: 0.02,
  // ---- H10 minorities ----
  /** Believers of another faith a place needs for a quarter (and a share), its own temple, a week's tax, and the weekly chance of flight. */
  quarterAt: 6,
  quarterShare: 0.06,
  templeAt: 15,
  tax: 1,
  flee: 0.2,
  // ---- H11 orders of knights ----
  /** Church coin to found an order, and what it gives; knights at the founding; a year's gifts from the devout; when a crown fears it. */
  orderCoin: 400,
  orderGift: 150,
  knights: 6,
  fearAt: 900,
  // ---- caps ----
  maxSaints: 400,
  maxPeople: 6000,
} as const;

export type SaintKind = "martyr" | "healer" | "holy";

export interface Saint {
  id: string;
  name: string;
  faith: string;
  kind: SaintKind;
  /** Where the shrine (and the relics) are now; where they died. */
  shrine: string;
  home: string;
  died: number;
  /** Made a saint by the church (`day`), or venerated by the folk only (a local cult). */
  canonised?: number;
  cures: number;
  pilgrims: number;
  offerings: number;
  /** The relics were stolen (the day and from where), and fakes sold of them. */
  stolen?: { day: number; from: string };
  fakes: number;
  /** The day of the year the saint is kept (their death). */
  feast: number;
}

export interface House {
  site: string;
  name: string;
  faith: string;
  kind: "monastery" | "convent";
  founded: number;
  members: string[];
  /** Who was taken in and why (the last few, for the admin). */
  took: Array<{ id: string; why: "younger child" | "orphan" | "widow" | "vocation"; day: number }>;
  /** Its coin, held in the church's coffer (a sub-account): what it made and gave. */
  coin: number;
  land: number;
  books: number;
  pupils: number;
  sick: number;
  plundered?: number;
  envied?: number;
}

export interface Hunt {
  site: string;
  target: string;
  name: string;
  why: string;
  as: "witch" | "herbalist" | "heretic" | "outsider";
  outcome: "trial" | "lynched" | "fled" | "spared";
  day: number;
  home?: number;
}

export interface Preacher {
  id: string;
  name: string;
  home: string;
  at: string;
  faith: string | null;
  since: number;
  followers: string[];
  crowd: number;
  visits: number;
  /** What it came to, and when. */
  fate?: "order" | "heresy" | "rising" | "faded";
  ended?: number;
}

export interface Cleric {
  rank: "priest" | "canon" | "bishop";
  site: string;
  since: number;
  vice?: "simony" | "lover" | "tithes";
  stripped?: number;
}

export interface Minority {
  faith: string;
  people: number;
  homes: number[];
  temple: boolean;
  /** How the crown treats them: tolerated, taxed or persecuted (the kingdom's heresy law and its purse). */
  treat: "tolerated" | "taxed" | "persecuted";
  fled: number;
  taxed: number;
}

export interface Sacred {
  id: string;
  site: string;
  kind: "spring" | "stones" | "grove";
  name: string;
  offerings: number;
  church?: "blessed" | "banned";
  desecrated?: number;
}

export interface KnightOrder {
  id: string;
  name: string;
  church: string;
  /** Its castle (a place of the church's lands) and its master (a figure, who holds its coin). */
  castle: string;
  master: string;
  knights: string[];
  founded: number;
  colour: number;
  escorts: number;
  suppressed?: number;
}

/** A place's faith lived as it shows this week (the locale's `devotion`). */
export interface PlaceDevotion {
  week: number;
  luck: number;
  /** Saint's day crowd this week (pilgrims), a cure. */
  saintDay?: number;
  cured?: string;
  /** Homes where a devout died this week with a priest at the bed. */
  deathbeds: number[];
  /** Confessions and pardons sold this week. */
  confessed: number;
  pardons: number;
  /** A fasting week: fish stalls up, butchers shut. A fast broken in public. */
  fast?: boolean;
  fastBroken?: string;
  /** The church's men stripped a priest here this week (a name). */
  stripped?: string;
  /** Fear of a desecrated holy place, till this day. */
  dread?: number;
}

export interface DevotionState {
  saints: Record<string, Saint>;
  houses: Record<string, House>;
  hunts: Record<string, Hunt>;
  preachers: Record<string, Preacher>;
  clergy: Record<string, Cleric>;
  minorities: Record<string, Minority>;
  sacred: Record<string, Sacred>;
  orders: Record<string, KnightOrder>;
  places: Record<string, PlaceDevotion>;
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "devotion";

export function devotionPart(realm: Realm): DevotionState {
  const d = societyPart<Partial<DevotionState>>(realm, KEY, () => ({}));
  d.saints ??= {};
  d.houses ??= {};
  d.hunts ??= {};
  d.preachers ??= {};
  d.clergy ??= {};
  d.minorities ??= {};
  d.sacred ??= {};
  d.orders ??= {};
  d.places ??= {};
  d.counts ??= {};
  d.last ??= [];
  return d as DevotionState;
}

export const peekDevotion = (realm: Realm | null | undefined): DevotionState | undefined => (realm ? peekPart<DevotionState>(realm, KEY) : undefined);

export function placeDev(realm: Realm, site: string): PlaceDevotion {
  return (devotionPart(realm).places[site] ??= { week: 0, luck: 0, deathbeds: [], confessed: 0, pardons: 0 });
}

export function count(realm: Realm, key: string, n = 1): void {
  const c = devotionPart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "devotion", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = devotionPart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

export const devDice = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "devotion", ...keys);
export const devUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "devotion", ...keys);

/** A faith's creed. */
export const creedOf = (realm: Realm, faith: string | null | undefined): string[] => (faith ? (peekFaith(realm)?.faiths[faith]?.tenets ?? []) : []);

/** A strict faith (H6): one that teaches purity, want of nothing or holy order, and fears for the soul. */
export const strictFaith = (realm: Realm, faith: string | null | undefined): boolean => creedOf(realm, faith).some((t) => t === "purity" || t === "ascetic" || t === "obedience");

/**
 * The sacred calendar (H7): a faith that keeps fasts (every church; an ascetic or pure one the more) fasts the last three weeks of winter
 * (a Lent before the spring) and, for the strictest, the first week of autumn too. Only orders and cults with a creed fast.
 */
export function fastOn(realm: Realm, faith: string | null | undefined, day: number): boolean {
  if (!faith || !peekFaith(realm)?.faiths[faith]) return false;
  const season = seasonOf(day);
  const sd = seasonDay(day, config.daysPerYear);
  const len = seasonDays();
  if (season === "winter" && sd > len - 21) return true;
  const c = creedOf(realm, faith);
  return season === "autumn" && sd <= 7 && (c.includes("ascetic") || c.includes("purity"));
}

/** The day of the year a day is (1-based). */
export const dayOfYear = (day: number): number => ((Math.max(1, day) - 1) % config.daysPerYear) + 1;

/** Is a saint's day in the week that starts today? */
export const saintsWeek = (s: Pick<Saint, "feast">, day: number): boolean => {
  const d = dayOfYear(day);
  const f = s.feast;
  return (f - d + config.daysPerYear) % config.daysPerYear < 7;
};

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const r2 = (x: number): number => Math.round(x * 100) / 100;

/** A place's saints (shrines there now). */
export const saintsAt = (realm: Realm | null | undefined, site: string): Saint[] =>
  Object.values(peekDevotion(realm)?.saints ?? {})
    .filter((s) => s.shrine === site)
    .sort((a, b) => a.died - b.died || (a.id < b.id ? -1 : 1));

import { knob } from "../../catalog/tuning.js";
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

/** The numbers of N99, each a tuning knob (N95 step 8): read them by calling, `DEV.cure()`. */
export const DEV = {
  // ---- H1 saints and relics ----
  holy: knob("devotion.holy", 0.8, [0, 1], "H1 saints and relics: Devotion a dead person needs to be thought holy, and the chance a martyr, a healer or a holy old one is venerated."),
  martyr: knob("devotion.martyr", 0.5, [0, 1], "H1 saints and relics: Devotion a dead person needs to be thought holy, and the chance a martyr, a healer or a holy old one is venerated."),
  healer: knob("devotion.healer", 0.2, [0, 1], "H1 saints and relics: Devotion a dead person needs to be thought holy, and the chance a martyr, a healer or a holy old one is venerated."),
  elder: knob("devotion.elder", 0.06, [0, 1], "H1 saints and relics: Devotion a dead person needs to be thought holy, and the chance a martyr, a healer or a holy old one is venerated."),
  cure: knob("devotion.cure", 0.12, [0, 1], "H1 saints and relics: Weekly chance a cure is credited to a saint at its shrine, and coin a pilgrim leaves on the saint's day (minted into the church)."),
  offering: knob("devotion.offering", 1, [0, 4], "H1 saints and relics: Weekly chance a cure is credited to a saint at its shrine, and coin a pilgrim leaves on the saint's day (minted into the church).", { int: true }),
  theft: knob("devotion.theft", 0.01, [0, 1], "H1 saints and relics: Weekly chance a rich shrine's relics are stolen (to a place nearby), and a pedlar sells fake relics in a place of the faith."),
  richShrine: knob("devotion.rich_shrine", 60, [0, 240], "H1 saints and relics: Weekly chance a rich shrine's relics are stolen (to a place nearby), and a pedlar sells fake relics in a place of the faith.", { int: true }),
  fake: knob("devotion.fake", 0.015, [0, 1], "H1 saints and relics: Weekly chance a rich shrine's relics are stolen (to a place nearby), and a pedlar sells fake relics in a place of the faith."),
  // ---- H2 religious houses ----
  found: knob("devotion.found", 0.004, [0, 1], "H2 religious houses: Weekly chance a place with a temple founds a house (its church rich enough), and the church's coin it needs."),
  foundCoin: knob("devotion.found_coin", 150, [0, 600], "H2 religious houses: Weekly chance a place with a temple founds a house (its church rich enough), and the church's coin it needs.", { int: true }),
  minPeople: knob("devotion.min_people", 60, [0, 240], "H2 religious houses: Weekly chance a place with a temple founds a house (its church rich enough), and the church's coin it needs.", { int: true }),
  takeIn: knob("devotion.take_in", 2, [0, 8], "H2 religious houses: Most taken in a week (younger sons, orphans, widows), and a house's size.", { int: true }),
  maxMembers: knob("devotion.max_members", 24, [0, 96], "H2 religious houses: Most taken in a week (younger sons, orphans, widows), and a house's size.", { int: true }),
  brew: knob("devotion.brew", 0.6, [0, 1], "H2 religious houses: What a house makes a week from its brewing and land (sold out of the books, minted into its church), and ale put on the market."),
  ale: knob("devotion.ale", 2, [0, 8], "H2 religious houses: What a house makes a week from its brewing and land (sold out of the books, minted into its church), and ale put on the market.", { int: true }),
  plunder: knob("devotion.plunder", 0.3, [0, 1], "H2 religious houses: Chance a raid plunders a house, and the share of its coin that goes."),
  // ---- H3 scapegoats ----
  luckKeep: knob("devotion.luck_keep", 0.8, [0, 1], "H3 scapegoats: A week's bad luck is kept by this, and a hunt starts above `blame` with the place's fear high."),
  blame: knob("devotion.blame", 0.6, [0, 1], "H3 scapegoats: A week's bad luck is kept by this, and a hunt starts above `blame` with the place's fear high."),
  hunt: knob("devotion.hunt", 0.25, [0, 1], "H3 scapegoats: A week's bad luck is kept by this, and a hunt starts above `blame` with the place's fear high."),
  huntRest: knob("devotion.hunt_rest", 26, [0, 104], "H3 scapegoats: Weeks a place rests between hunts; the mob and the mark show this long.", { int: true }),
  markWeeks: knob("devotion.mark_weeks", 8, [0, 32], "H3 scapegoats: Weeks a place rests between hunts; the mob and the mark show this long.", { int: true }),
  // ---- H4 preachers ----
  rise: knob("devotion.rise", 0.02, [0, 1], "H4 preachers: Weekly chance a preacher rises from the people in hard times; weeks they wander; followers at which the movement turns."),
  wander: knob("devotion.wander", 30, [0, 120], "H4 preachers: Weekly chance a preacher rises from the people in hard times; weeks they wander; followers at which the movement turns.", { int: true }),
  turnAt: knob("devotion.turn_at", 30, [0, 120], "H4 preachers: Weekly chance a preacher rises from the people in hard times; weeks they wander; followers at which the movement turns.", { int: true }),
  // ---- H6 the afterlife ----
  deathbed: knob("devotion.deathbed", 0.1, [0, 1], "H6 the afterlife: Share of a dying devout's household purse left to the church, and a pardon's price."),
  pardon: knob("devotion.pardon", 4, [0, 16], "H6 the afterlife: Share of a dying devout's household purse left to the church, and a pardon's price.", { int: true }),
  resentAt: knob("devotion.resent_at", 4, [0, 16], "H6 the afterlife: Pardons sold in a place in a week before it is resented.", { int: true }),
  // ---- H7 fasts ----
  meatCut: knob("devotion.meat_cut", 0.6, [0, 1], "H7 fasts: Meat and ale not eaten in a fasting week, per hundred people; salt fish bought."),
  aleCut: knob("devotion.ale_cut", 1.2, [0, 4.8], "H7 fasts: Meat and ale not eaten in a fasting week, per hundred people; salt fish bought."),
  fish: knob("devotion.fish", 0.4, [0, 1], "H7 fasts: Meat and ale not eaten in a fasting week, per hundred people; salt fish bought."),
  broken: knob("devotion.broken", 0.25, [0, 1], "H7 fasts: Weekly chance an undevout glutton or drinker is caught breaking the fast."),
  // ---- H8 sacred places ----
  desecrate: knob("devotion.desecrate", 0.02, [0, 1], "H8 sacred places: Weekly chance a banned site is desecrated by zealots; weeks the fear lasts."),
  fearWeeks: knob("devotion.fear_weeks", 12, [0, 48], "H8 sacred places: Weekly chance a banned site is desecrated by zealots; weeks the fear lasts.", { int: true }),
  // ---- H9 clergy ----
  caught: knob("devotion.caught", 0.02, [0, 1], "H9 clergy: Weekly chance a priest's vice is found out; and a priest rises a rank."),
  rise9: knob("devotion.rise9", 0.02, [0, 1], "H9 clergy: Weekly chance a priest's vice is found out; and a priest rises a rank."),
  // ---- H10 minorities ----
  quarterAt: knob("devotion.quarter_at", 6, [0, 24], "H10 minorities: Believers of another faith a place needs for a quarter (and a share), its own temple, a week's tax, and the weekly chance of flight.", { int: true }),
  quarterShare: knob("devotion.quarter_share", 0.06, [0, 1], "H10 minorities: Believers of another faith a place needs for a quarter (and a share), its own temple, a week's tax, and the weekly chance of flight."),
  templeAt: knob("devotion.temple_at", 15, [0, 60], "H10 minorities: Believers of another faith a place needs for a quarter (and a share), its own temple, a week's tax, and the weekly chance of flight.", { int: true }),
  tax: knob("devotion.tax", 1, [0, 4], "H10 minorities: Believers of another faith a place needs for a quarter (and a share), its own temple, a week's tax, and the weekly chance of flight.", { int: true }),
  flee: knob("devotion.flee", 0.2, [0, 1], "H10 minorities: Believers of another faith a place needs for a quarter (and a share), its own temple, a week's tax, and the weekly chance of flight."),
  // ---- H11 orders of knights ----
  orderCoin: knob("devotion.order_coin", 400, [0, 1600], "H11 orders of knights: Church coin to found an order, and what it gives; knights at the founding; a year's gifts from the devout; when a crown fears it.", { int: true }),
  orderGift: knob("devotion.order_gift", 150, [0, 600], "H11 orders of knights: Church coin to found an order, and what it gives; knights at the founding; a year's gifts from the devout; when a crown fears it.", { int: true }),
  knights: knob("devotion.knights", 6, [0, 24], "H11 orders of knights: Church coin to found an order, and what it gives; knights at the founding; a year's gifts from the devout; when a crown fears it.", { int: true }),
  orderFound: knob("devotion.order_found", 0.01, [0, 1], "H11 orders of knights: Weekly chance a rich church founds an order at its holy seat."),
  suppress: knob("devotion.suppress", 0.04, [0, 1], "H11 orders of knights: Weekly chance a crown that fears an order puts it down."),
  fearAt: knob("devotion.fear_at", 900, [0, 3600], "H11 orders of knights: Church coin to found an order, and what it gives; knights at the founding; a year's gifts from the devout; when a crown fears it.", { int: true }),
  // ---- caps ----
  maxSaints: knob("devotion.max_saints", 400, [0, 1600], "caps: maxSaints", { int: true }),
  maxPeople: knob("devotion.max_people", 6000, [0, 24000], "caps: maxPeople", { int: true }),
};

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
  /** The day they came to `at`. */
  arrived?: number;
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
  /** Its coin (outside the books once the church endowed it: sunk from the church), the fights it rode to, when a crown came to fear it. */
  coin: number;
  fought: number;
  feared?: number;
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

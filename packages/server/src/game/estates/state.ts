import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";
import { cultureAt } from "../culture/model.js";

/**
 * Land, money and class (N97): the state, kept in `realm.society.estates` (optional, no save bump).
 *
 * A household's purse (E23) is the coin of townsfolk, which sits outside the realm's coin book like every townsperson's own coin (a fine
 * paid by a townsperson is minted into the place, law/justice.ts): what a household pays to a treasury, a lord, a guild or the crown is
 * minted into that holder, and what a holder pays to a household is sunk out of the books. Between households it only moves here.
 *
 * Keys: a household is `hh:<site>:<home>` (farm/fields.ts `householdOf`).
 */

/** A household's purse (E23), weighed once a week. */
export interface Purse {
  /** Coin laid by. */
  coin: number;
  /** What it owes, and to whom (`hh:...`, `temple:<site>`, `lord:<figure>`). */
  debt: number;
  lender?: string;
  /** Weeks running it could not pay what it owed (rent or a loan). */
  missed: number;
  /** Last week's coin in and out, for the person card. */
  inc: number;
  out: number;
  rent: number;
  tax: number;
  /** Owns an ox (a big choice it made). */
  ox?: boolean;
  /** Saving for a daughter's marriage payment and not there yet (F3: she waits). */
  short?: boolean;
  /** The day it was last weighed. */
  week: number;
}

/** A place's land, rents and collectors (E12, G1, G2, E5), and what is seen there this week. */
export interface EstatePlace {
  /** Plot owner where it is not what it was born with: plot id → owner (`lord:<fig>`, `temple:<site>`, `crown:<k>`, `hh:...`). */
  owners: Record<string, string>;
  /** Homes the rent collector called at this week. */
  rent: number[];
  /** Homes the tax collector and his two guards called at this week; whether the taxes are farmed out here. */
  tax: number[];
  farmed?: string;
  /** Homes bailiffs carried goods out of this week (debt or tax). */
  bailiff: number[];
  /** Families put out on the road (shown for a few weeks). */
  evicted: Array<{ name: string; home: number; until: number }>;
  /** Plots of the commons fenced in by the lord. */
  enclosed: number;
  /** The moneylender's house (a home), if there is one. */
  lender?: number;
  /** A clerk counting hearths here until this day (G2). */
  clerk?: number;
  /** Snares set by poachers this week, and a lord's hunting party out until this day (X5). */
  snares: number;
  hunt?: number;
  /** Family firms' signs over shop doors (F7): homes. */
  signs: number[];
  /** A guild funeral in colours until this day (E19). */
  funeral?: number;
  /** A scandal cried in the square until this day (G4, E19). */
  scandal?: number;
  /** Households that hid goods from the collector, this week. */
  hid: number;
  /** The share of the place's earnings that reached its coffers this week (hiding, flight, a farmer's cut): read by realm/economy.ts. */
  take: number;
  /** A tax revolt simmering until this day. */
  revolt?: number;
  /** The first week it was looked at (marriages before it are not paid for again). */
  seen?: number;
}

/** A kingdom's coin, debts, census and charters (E14, E6, G2, E21). */
export interface CrownPart {
  /** Silver in the coin, 1 = good; a broke crown debases it (down to 0.6). */
  purity: number;
  /** What it owes its bankers: merchant-house figure id → copper. */
  debts: Record<string, number>;
  /** It defaulted on this day (its bankers ruined). */
  defaulted?: number;
  /** A banker refuses it credit until this day. */
  denied?: number;
  /** The last count of hearths: when, what the clerks wrote, what there truly were. */
  census?: { day: number; hearths: number; real: number };
  /** A monopoly granted by charter: the good, to whom (a figure id), since when. */
  charter?: { good: string; holder: string; name: string; since: number };
}

/** A family that holds a shop, a farm or a manor across generations (F7). */
export interface Firm {
  family: string;
  site: string;
  kind: "shop" | "farm" | "manor";
  home: number | null;
  head: string;
  headName: string;
  since: number;
  gens: number;
  /** Coin and land counted as one: purse coin + 20 a plot. */
  fortune: number;
  peak: number;
}

export interface EstatesState {
  purses: Record<string, Purse>;
  places: Record<string, EstatePlace>;
  crowns: Record<string, CrownPart>;
  /** Merchant houses that bank (E6): figure id → what they have lent, and if they fell. */
  houses: Record<string, { name: string; site: string; lent: number; fallen?: number }>;
  firms: Record<string, Firm>;
  /** Guild burial funds (E19): faction id → coin set aside of its coffer (a share it keeps), and when it was robbed. */
  funds: Record<string, { set: number; paid: number; robbed?: number }>;
  /** Rises and falls in class (P8): person id → from, to, why, day. Kept for the newest. */
  ranks: Record<string, { from: string; to: string; why: string; day: number }>;
  /** Dowries owed and unpaid (F3): bride id → from household, to household, how much, since. */
  dowries: Record<string, { from: string; to: string; amount: number; since: number; kind: "dowry" | "bride-price" }>;
  /** Brides already settled (so a marriage is paid for once). */
  wed: Record<string, number>;
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const EST = {
  /** A household's weekly coin per worker by class, before the place's wage (a hand's wage a day, N94). */
  earn: { slave: 0, serf: 2.5, commoner: 4, artisan: 6, merchant: 12, clergy: 6, gentry: 18, noble: 30, royal: 50 } as Record<string, number>,
  /** Grain (sacks) a mouth eats a week. */
  eats: 0.6,
  /** Rent a week for a plot, in coin (towns) or in grain sacks (villages: a share of the crop). */
  rentCoin: 1,
  rentShare: 0.5,
  /** Most rent coin minted into holders per place-week (keeps the books gentle). */
  rentCap: 30,
  /** A head tax a week per household, times the place's tax rate, and the farmer's squeeze. */
  headTax: 4,
  farmSqueeze: 1.4,
  /** Interest a year by the usury law. */
  usury: { banned: 0, capped: 0.15, free: 0.4 } as Record<string, number>,
  /** Weeks missed before bailiffs come; before eviction (in a bad year); before bondage. */
  seizeAfter: 4,
  evictAfter: 6,
  bondAfter: 10,
  /** Coin to buy freedom (serf), to buy land and a minor title (merchant to gentry). */
  freedom: 60,
  title: 600,
  /** Marriage payments by culture template (F3). */
  dowry: 40,
  /** Census every this many years per kingdom (G2). */
  censusYears: 3,
  maxPurses: 6000,
  maxRanks: 600,
};

export function estatesPart(realm: Realm): EstatesState {
  const e = societyPart<EstatesState>(realm, "estates", () => ({ purses: {}, places: {}, crowns: {}, houses: {}, firms: {}, funds: {}, ranks: {}, dowries: {}, wed: {}, counts: {}, last: [] }));
  e.dowries ??= {};
  e.wed ??= {};
  return e;
}

export const peekEstates = (realm: Realm | null | undefined): EstatesState | undefined => (realm ? peekPart<EstatesState>(realm, "estates") : undefined);

export function placeEst(realm: Realm, site: string): EstatePlace {
  const e = estatesPart(realm);
  return (e.places[site] ??= { owners: {}, rent: [], tax: [], bailiff: [], evicted: [], enclosed: 0, snares: 0, signs: [], hid: 0, take: 1 });
}

export function crownOf(realm: Realm, k: string): CrownPart {
  return (estatesPart(realm).crowns[k] ??= { purity: 1, debts: {} });
}

/** A roll of the realm's dice for one thing (hashed by what it is about, so no system moves another's). */
export const estUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "estates", ...keys);

export function count(realm: Realm, key: string, n = 1): void {
  const c = estatesPart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "estates", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = estatesPart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

/** The marriage payment of a place's culture (F3): a bride's family pays a dowry, a groom's a bride-price, or neither. */
export function marriagePayment(realm: Realm, site: string): "dowry" | "bride-price" | "none" {
  const t = cultureAt(realm, site)?.template ?? "";
  if (t === "imperial" || t === "river" || t === "coastal") return "dowry";
  if (t === "steppe" || t === "highland" || t === "forest") return "bride-price";
  return "none";
}

/** A townsperson's household purse (E23), or nothing where none was ever weighed. */
export function purseOfRow(realm: Realm, r: { site: string; home: number | null }): Purse | undefined {
  return !config.society.estates || r.home === null ? undefined : peekEstates(realm)?.purses[`hh:${r.site}:${r.home}`];
}

/** F3: a daughter of a household still saving for her dowry waits; she courts on about half the days. Read by people/step.ts. */
export function dowryAllows(realm: Realm, r: { id: string; site: string; home: number | null; gender: string }, day: number): boolean {
  if (!config.society.estates || r.gender !== "female" || r.home === null) return true;
  const p = peekEstates(realm)?.purses[`hh:${r.site}:${r.home}`];
  if (!p?.short) return true;
  return estUnit(realm, "dowry-wait", r.id, day) < 0.5;
}

/** G1: the share of a place's earnings that reaches its coffers (1 when nothing is hidden). Read by realm/economy.ts. */
export function taxTake(realm: Realm, site: string): number {
  if (!config.society.estates) return 1;
  return peekEstates(realm)?.places[site]?.take ?? 1;
}

/** E14: the crown's coin as a price factor (bad silver buys less). */
export function coinFactor(realm: Realm, kingdom: string | null | undefined): number {
  if (!config.society.estates || !kingdom) return 1;
  return 1 / (peekEstates(realm)?.crowns[kingdom]?.purity ?? 1);
}

export function capMap<T>(m: Record<string, T>, n: number, key: (v: T) => number): void {
  const ids = Object.keys(m);
  if (ids.length <= n) return;
  ids.sort((a, b) => key(m[a]!) - key(m[b]!) || (a < b ? -1 : 1));
  for (const id of ids.slice(0, ids.length - n)) delete m[id];
}

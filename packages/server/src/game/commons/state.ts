import { knob } from "../../catalog/tuning.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/**
 * Neighbours, streets and daily life (N104): the state, kept in `realm.society.commons` (an optional part, so no save bump).
 *
 * A place's own sights and counts are in `places` (by place id; a ruin's entry is written by the realm's week). The standing of two
 * neighbouring places (V1) is in `pairs` by `a|b` (ids in order); embargoes between crowns (V5) in `embargoes` by `a>b` (a bans b's goods);
 * each crown's fashion (E15) in `fashions`; servants and their masters (D7) in `servants` by the servant's id; the realm map year by year
 * (A6) in `history`.
 *
 * Determinism (N25.9): the realm's part (realm.ts) runs once a week (day % 7 === 0) and reads only the realm and this phase's state from
 * before today: it folds each place's nudges into the pairs, carries a fashion along the roads (as `caught` on the next place), decides
 * embargoes and the ruins. A place's week (day.ts) runs on its own weekday, once its people are worked out to yesterday (liveness
 * `homeRows`), and writes only its own entry and rows (what it does to a neighbour it writes as a nudge on its own entry).
 */

/** The numbers of N104, each a tuning knob: read them by calling, `COM.brawl()`. */
export const COM = {
  // ---- B4 quarters ----
  turn: knob("commons.turn", 0.35, [0, 3], "B4 quarters: How far a street's households' coin must sit above (or below) the place's for it to count as a rich (or poor) street."),
  foreign: knob("commons.foreign", 0.3, [0, 1], "B4 quarters: Share of a street's people who came from elsewhere for it to be a foreign quarter."),
  trade: knob("commons.trade", 3, [1, 20], "B4 quarters: People of one trade on one street for it to be that trade's street.", { int: true }),
  // ---- B8 ruins ----
  retake: knob("commons.retake", 0.04, [0, 1], "B8 ruins: Weekly chance an empty ruin is taken by squatters, beasts or settlers."),
  cart: knob("commons.cart", 0.05, [0, 1], "B8 ruins: Weekly chance a neighbour carts stones away from a ruin."),
  stoneWorth: knob("commons.stone_worth", 0.3, [0, 5], "B8 ruins: Prosperity a cartload of old stones is worth to the place that takes it."),
  search: knob("commons.search", 0.03, [0, 1], "B8 ruins: Weekly chance someone searches a ruin for what was left behind."),
  // ---- B9 a place's character ----
  bynameAfter: knob("commons.byname_after", 8, [1, 100], "B9 character: Weeks a place's best claim must hold before it is known by it.", { int: true }),
  // ---- E15 fashion ----
  fashion: knob("commons.fashion", 0.02, [0, 1], "E15 fashion: Weekly chance the court at a crown's seat takes up a new fashion."),
  fashionSpread: knob("commons.fashion_spread", 0.1, [0, 1], "E15 fashion: Weekly chance a fashion is carried down a road to the next place."),
  silk: knob("commons.silk", 12, [0, 200], "E15 fashion: Copper a rich household pays a merchant for silk, spice or fine cloth.", { int: true }),
  fine: knob("commons.fine", 5, [0, 100], "E15 fashion: Copper a commoner is fined for dressing above their station where the sumptuary law holds.", { int: true }),
  // ---- V1 neighbours ----
  restPull: knob("commons.rest_pull", 0.05, [0, 1], "V1 neighbours: How fast a pair's standing drifts back toward what their marriages, trade, faith and crowns make it."),
  // ---- V2 boundary and water ----
  quarrel: knob("commons.quarrel", 0.015, [0, 1], "V2 boundaries: Weekly chance two neighbouring villages quarrel over pasture, woods or a stream."),
  judged: knob("commons.judged", 0.6, [0, 1], "V2 boundaries: Chance a lord over both judges a quarrel (else they fight it out with staves)."),
  // ---- V3 town against town ----
  game: knob("commons.game", 0.5, [0, 1], "V3 games: Chance a place plays its neighbour at football or tug of war on a feast day."),
  hurt: knob("commons.hurt", 0.25, [0, 1], "V3 games: Chance each side has someone hurt in a game (bruised, never killed)."),
  // ---- V4 refugees ----
  welcome: knob("commons.welcome", 0.5, [0, 1], "V4 refugees: How readily a place opens its gates to refugees (with food, mood and fear)."),
  // ---- V5 embargoes ----
  embargo: knob("commons.embargo", 0.05, [0, 1], "V5 embargoes: Weekly chance a crown that hates another bans or taxes its goods."),
  embargoWeeks: knob("commons.embargo_weeks", 26, [1, 400], "V5 embargoes: Weeks a ban lasts unless renewed.", { int: true }),
  pile: knob("commons.pile", 2, [0, 50], "V5 embargoes: Units of goods that pile up a week at a border place under a ban."),
  smuggle: knob("commons.smuggle", 0.3, [0, 1], "V5 embargoes: Weekly chance smugglers run some of the piled goods across (more with a thieves' den)."),
  // ---- D4 visits ----
  visit: knob("commons.visit", 0.6, [0, 1], "D4 visits: Chance kin from elsewhere come to a wedding, a birth or a sickbed."),
  visitShare: knob("commons.visit_share", 0.5, [0, 1], "D4 visits: The share of the kin trip cap that guests may fill (ordinary kin trips first)."),
  // ---- D6 street life ----
  brawl: knob("commons.brawl", 0.03, [0, 1], "D6 streets: Weekly chance of a brawl outside the tavern (more when neighbours are bitter)."),
  lost: knob("commons.lost", 0.03, [0, 1], "D6 streets: Weekly chance a child is lost in a busy town's streets (found by evening)."),
  // ---- D7 servants ----
  hire: knob("commons.hire", 0.03, [0, 1], "D7 servants: Weekly chance a rich household short of servants takes one from a poor family."),
  wage: knob("commons.wage", 3, [0, 50], "D7 servants: Copper a servant's family is paid a week (purse to purse).", { int: true }),
  steal: knob("commons.steal", 0.01, [0, 1], "D7 servants: Weekly chance a servant of a cruel master steals from the house."),
  servantsMax: knob("commons.servants_max", 2, [0, 12], "D7 servants: Most servants a rich household keeps.", { int: true }),
  // ---- M3 immunity ----
  wane: knob("commons.wane", 0.004, [0, 0.1], "M3 immunity: Share of a place's immunity lost a week as survivors die and children are born."),
  fever: knob("commons.fever", 0.03, [0, 1], "M3 immunity: Weekly share of young children down with a common fever (more in towns; laid low, never killed)."),
  // ---- M4 diet ----
  lean: knob("commons.lean", 0.03, [0, 1], "M4 diet: Prosperity a place loses a week when its poor live on thin pottage (weak at work)."),
  // ---- caps ----
  maxServants: knob("commons.max_kept", 3000, [0, 20000], "caps: servants kept in the realm's books.", { int: true }),
  history: knob("commons.history", 40, [0, 400], "A6: years of the realm map kept for the admin's time slider.", { int: true }),
};

export type QuarterKind = "rich" | "poor" | "foreign" | "trade";
export type RuinState = "empty" | "squatters" | "beasts" | "bandits" | "settlers";
export type Quarrel = "pasture" | "woods" | "stream" | "mill";

/** A place's commons as it shows this week (the locale's `commons`). */
export interface PlaceCommons {
  week: number;
  /** B4: streets that turned (the district, what it is now, its homes, the trade on it, since). */
  quarters: Array<{ district: string; kind: QuarterKind; homes: number[]; trade?: string; since: number }>;
  /** B8: what a ruin is now (written on the ruin's own entry by the realm's week); stones carted to this place from one (day, from). */
  ruin?: { state: RuinState; since: number; stones: number; searched?: number; found?: string; banner?: string };
  carted?: { from: string; day: number };
  /** B9: what the place is known for (the word for the byname, why), the claim building toward it. */
  known?: { by: string; kind: string; since: number };
  claim?: { by: string; kind: string; weeks: number };
  /** E15: the fashion here (a colour, a cut), whether commons wear it, a sumptuary fine this week; one carried here, taken next week. */
  fashion?: { colour: string; cut: string; since: number; from?: string; commons: boolean };
  caughtFashion?: { colour: string; cut: string; from: string; day: number };
  fined?: number;
  /** E20 shown: rent or a debt paid in kind (grain) this week. */
  inKind?: number;
  /** V1: what this place did to its neighbours this week, folded into the pairs by the realm's week (neighbour id → change). */
  nudge: Record<string, number>;
  /** V1: the last fair's greeting or jeering (the neighbour, day, friendly?). */
  fair?: { with: string; day: number; friendly: boolean };
  /** V2: the last boundary or water quarrel. */
  quarrel?: { with: string; over: Quarrel; day: number; how: "judged" | "fought"; won: boolean; hurt: number };
  /** V3: the last game against a neighbour. */
  game?: { with: string; kind: "football" | "tug"; day: number; won: boolean; hurt: number };
  /** V4: the gates to refugees (open or shut, why), a camp outside the walls (how many, from where, since). */
  gate: { open: boolean; why: string; day: number };
  camp?: { n: number; from: string; day: number };
  took?: { n: number; from: string; day: number };
  /** V5: goods piling at the border under a ban (the good, units, the crown that banned them, since), smuggled across (day). */
  pile?: { good: string; units: number; by: string; since: number };
  smuggled?: number;
  /** D4: what would bring kin this week (a wedding, a birth, a sickbed: whose), and the guests who set out for here (from where, why). */
  occasions?: Array<{ who: string; name: string; why: "wedding" | "birth" | "sickbed"; day: number; sent?: boolean }>;
  visits: Array<{ who: string; name: string; from: string; why: "wedding" | "birth" | "sickbed"; day: number }>;
  /** D6: the streets this week: performers, hawkers, a procession, a brawl (day), a lost child (day, found). */
  street?: { performers: number; hawkers: number; procession: boolean };
  brawl?: { day: number; a: string; b: string };
  lost?: { day: number; name: string };
  /** D7: servants in the place's houses, one at a cruel master, a theft (day). */
  servants: number;
  cruel: number;
  stole?: number;
  /** M3: the share of the place who came through each disease (immune), survivors with the marks, children down with a fever. */
  immune: Record<string, number>;
  scarred: number;
  fevers: number;
  /** Outbreaks looked at (ids), so each is counted once. */
  seen: string[];
  /** M4: what the poor and the rich eat this week, the share on a lean diet, a fast kept. */
  diet?: { poor: string; rich: string; lean: number; fast: boolean; tavern: string };
}

export interface Servant {
  id: string;
  name: string;
  master: string;
  masterName: string;
  site: string;
  /** The household they serve and the one they come from. */
  hh: string;
  from: string;
  since: number;
  cruel?: boolean;
  loyal?: number;
  left?: number;
}

/** One year of the realm map (A6): the places then (kingdom, lost or fallen, people), wars and plagues. */
export interface MapYear {
  day: number;
  year: number;
  places: Array<{ id: string; k: string | null; pop: number; lost?: 1; fallen?: 1 }>;
  wars: Array<[string, string]>;
  plagues: string[];
  roads: number;
}

export interface CommonsState {
  places: Record<string, PlaceCommons>;
  pairs: Record<string, { standing: number; since: number; why: string }>;
  embargoes: Record<string, { since: number; until: number; kind: "ban" | "tax"; good: string }>;
  fashions: Record<string, { colour: string; cut: string; since: number }>;
  servants: Record<string, Servant>;
  history: MapYear[];
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "commons";

export function commonsPart(realm: Realm): CommonsState {
  const d = societyPart<Partial<CommonsState>>(realm, KEY, () => ({}));
  d.places ??= {};
  d.pairs ??= {};
  d.embargoes ??= {};
  d.fashions ??= {};
  d.servants ??= {};
  d.history ??= [];
  d.counts ??= {};
  d.last ??= [];
  return d as CommonsState;
}

export const peekCommons = (realm: Realm | null | undefined): CommonsState | undefined => (realm ? peekPart<CommonsState>(realm, KEY) : undefined);

export function placeCo(realm: Realm, site: string): PlaceCommons {
  return (commonsPart(realm).places[site] ??= {
    week: 0,
    quarters: [],
    nudge: {},
    gate: { open: true, why: "", day: 0 },
    visits: [],
    servants: 0,
    cruel: 0,
    immune: {},
    scarred: 0,
    fevers: 0,
    seen: [],
  });
}

/** The key of a pair of places (ids in order). */
export const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** How two neighbouring places stand (V1), -1 (bitter) .. 1 (friendly); 0 when nothing is known. */
export const standingOf = (realm: Realm, a: string, b: string): number => peekCommons(realm)?.pairs[pairKey(a, b)]?.standing ?? 0;

/** The price a load fetches from a neighbour, by their standing (V1): a friend pays a little less, a bitter neighbour more. */
export const neighbourPrice = (realm: Realm, from: string, to: string): number => 1 - 0.05 * standingOf(realm, from, to);

export function count(realm: Realm, key: string, n = 1): void {
  const c = commonsPart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "commons", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = commonsPart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

export const coDice = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "commons104", ...keys);
export const coUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "commons104", ...keys);

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const r2 = (x: number): number => Math.round(x * 100) / 100;

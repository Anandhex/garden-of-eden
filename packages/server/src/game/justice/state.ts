import { knob } from "../../catalog/tuning.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/**
 * Crime and justice (N100): the state, kept in `realm.society.justice` (an optional part, so no save bump).
 *
 * Captives, swindlers, outlaws and informers are keyed by the person's row id; stolen goods on a stall by the notable item's id; outlaw
 * camps by the outlaw who leads them; road danger by the road's id (`a~b`); a judge's circuit by the kingdom.
 *
 * Determinism (N25.9): a place's week (day.ts) runs on its own weekday once it has been worked out to yesterday (liveness `homeRows`), and
 * writes only its own entries: its own week's sights, captives taken from it, stalls at it, swindlers and outlaws whose `at` is it, the
 * roads that start at it. A swindler or a judge moved on to another place waits for that place's next week (`arrived`). The judges'
 * circuits and the outlaw camps' moves are the realm's (once a week, on day % 7 === 0), reading only places and roads.
 */

/** The numbers of N100, each a tuning knob (N95 step 8): read them by calling, `JUS.pay()`. */
export const JUS = {
  // ---- C2 protection rackets ----
  racket: knob("justice.racket", 0.5, [0, 1], "C2 rackets: Weekly chance a gang works its racket in a place (a few shops a week), and what a shop pays."),
  racketShops: knob("justice.racket_shops", 3, [0, 12], "C2 rackets: Shops a gang calls on in a week.", { int: true }),
  pay: knob("justice.pay", 3, [0, 12], "C2 rackets: Weekly chance a gang works its racket in a place (a few shops a week), and what a shop pays.", { int: true }),
  burn: knob("justice.burn", 0.05, [0, 1], "C2 rackets: Chance a refused gang guts the shop (boarded up), not just smashes its window; and that a brave keeper goes to the watch."),
  brave: knob("justice.brave", 0.35, [0, 1], "C2 rackets: Chance a refused gang guts the shop (boarded up), not just smashes its window; and that a brave keeper goes to the watch."),
  // ---- C3 gaols ----
  feed: knob("justice.feed", 1, [0, 8], "C3 gaols: Copper a family pays a week to feed one of theirs in the cell; a prisoner's weekly chance of breaking out (fewer guards: more).", { int: true }),
  breakout: knob("justice.breakout", 0.03, [0, 1], "C3 gaols: Copper a family pays a week to feed one of theirs in the cell; a prisoner's weekly chance of breaking out (fewer guards: more)."),
  // ---- C4 stolen goods ----
  steal: knob("justice.steal", 0.04, [0, 1], "C4 stolen goods: Weekly chance a den steals a named item from someone of its place; weeks it sits on a far stall before it is sold."),
  stallWeeks: knob("justice.stall_weeks", 6, [0, 24], "C4 stolen goods: Weekly chance a den steals a named item from someone of its place; weeks it sits on a far stall before it is sold.", { int: true }),
  spot: knob("justice.spot", 0.15, [0, 1], "C4 stolen goods: Weekly chance someone from the owner's place, at market in the far town, knows it again."),
  // ---- C5 a watch that can be bought ----
  bribe: knob("justice.bribe", 4, [0, 16], "C5 the watch: A watchman's weekly bribe from a gang (copper, from its guild), and the chance a crooked captain is found out.", { int: true }),
  foundOut: knob("justice.found_out", 0.03, [0, 1], "C5 the watch: A watchman's weekly bribe from a gang (copper, from its guild), and the chance a crooked captain is found out."),
  crookedAt: knob("justice.crooked_at", 0.35, [0, 1], "C5 the watch: Honesty under which a watchman takes a gang's coin."),
  // ---- C6 swindlers ----
  swindler: knob("justice.swindler", 0.01, [0, 1], "C6 swindlers: Weekly chance a sly soul of a place takes to the road as a quack or a cheat; the coin each mark loses; the chance they are caught."),
  gull: knob("justice.gull", 2, [0, 8], "C6 swindlers: Weekly chance a sly soul of a place takes to the road as a quack or a cheat; the coin each mark loses; the chance they are caught.", { int: true }),
  caught: knob("justice.caught", 0.08, [0, 1], "C6 swindlers: Weekly chance a sly soul of a place takes to the road as a quack or a cheat; the coin each mark loses; the chance they are caught."),
  swindleWeeks: knob("justice.swindle_weeks", 26, [0, 104], "C6 swindlers: Weeks a swindler works the road before going home.", { int: true }),
  // ---- C7 kidnap and ransom ----
  take: knob("justice.take", 0.15, [0, 1], "C7 kidnap: Chance a band that raided a place this week carries off a captive; the ransom asked; weeks before the captive is lost."),
  ransom: knob("justice.ransom", 30, [0, 240], "C7 kidnap: Chance a band that raided a place this week carries off a captive; the ransom asked; weeks before the captive is lost.", { int: true }),
  lostAfter: knob("justice.lost_after", 8, [0, 32], "C7 kidnap: Chance a band that raided a place this week carries off a captive; the ransom asked; weeks before the captive is lost.", { int: true }),
  rescue: knob("justice.rescue", 0.25, [0, 1], "C7 kidnap: A rescue party's weekly chance to free a captive (more with more guards and hunters)."),
  // ---- C8 public punishment ----
  crowdPush: knob("justice.crowd_push", 6, [0, 24], "C8 public punishment: How far a crowd's jeers (anger) or sympathy (grief) at the stocks or the gallows move the place's mood.", { int: true }),
  // ---- C9 blood money ----
  blood: knob("justice.blood", 40, [0, 240], "C9 blood money: Copper a killer's kin pay the dead one's kin where the custom allows (at most what they have); the chance they agree.", { int: true }),
  settle: knob("justice.settle", 0.6, [0, 1], "C9 blood money: Copper a killer's kin pay the dead one's kin where the custom allows (at most what they have); the chance they agree."),
  // ---- C10 informers ----
  inform: knob("justice.inform", 0.1, [0, 1], "C10 informers: Weekly chance the watch (or a gang) turns someone into its informer; the chance one is unmasked; and that the unmasked is killed."),
  unmask: knob("justice.unmask", 0.04, [0, 1], "C10 informers: Weekly chance the watch (or a gang) turns someone into its informer; the chance one is unmasked; and that the unmasked is killed."),
  informKill: knob("justice.inform_kill", 0.08, [0, 1], "C10 informers: Weekly chance the watch (or a gang) turns someone into its informer; the chance one is unmasked; and that the unmasked is killed."),
  // ---- C11 black markets ----
  blackAt: knob("justice.black_at", 1.6, [1, 4], "C11 black markets: Price (against its base) of bread, salt or iron at which a black market opens; the mark-up; the chance the watch catches the runner."),
  markup: knob("justice.markup", 0.5, [0, 2], "C11 black markets: Price (against its base) of bread, salt or iron at which a black market opens; the mark-up; the chance the watch catches the runner."),
  blackCaught: knob("justice.black_caught", 0.05, [0, 1], "C11 black markets: Price (against its base) of bread, salt or iron at which a black market opens; the mark-up; the chance the watch catches the runner."),
  // ---- E11 strikes and guild fights ----
  strike: knob("justice.strike", 0.08, [0, 1], "E11 strikes: Weekly chance a guild with a grievance (a heavy tax, a rival hall, a lean year) shuts its workshops; weeks a strike lasts; the fine on an outsider."),
  strikeWeeks: knob("justice.strike_weeks", 2, [0, 8], "E11 strikes: Weekly chance a guild with a grievance (a heavy tax, a rival hall, a lean year) shuts its workshops; weeks a strike lasts; the fine on an outsider.", { int: true }),
  guildFine: knob("justice.guild_fine", 5, [0, 20], "E11 strikes: Weekly chance a guild with a grievance (a heavy tax, a rival hall, a lean year) shuts its workshops; weeks a strike lasts; the fine on an outsider.", { int: true }),
  // ---- G3 travelling courts ----
  assizeAt: knob("justice.assize_at", 4, [1, 5], "G3 travelling courts: A crime this heavy (of 5) waits in gaol for the judge's circuit; weeks the judge stays at each town.", { int: true }),
  circuitWeeks: knob("justice.circuit_weeks", 1, [1, 8], "G3 travelling courts: A crime this heavy (of 5) waits in gaol for the judge's circuit; weeks the judge stays at each town.", { int: true }),
  // ---- G8 outlaws ----
  outlaw: knob("justice.outlaw", 0.5, [0, 1], "G8 outlaws: Chance a banished or priced head takes to the woods; an outlaw camp's weekly chance to rob a traveller, and of a pardon."),
  rob: knob("justice.rob", 0.3, [0, 1], "G8 outlaws: Chance a banished or priced head takes to the woods; an outlaw camp's weekly chance to rob a traveller, and of a pardon."),
  pardon: knob("justice.pardon", 0.005, [0, 1], "G8 outlaws: Chance a banished or priced head takes to the woods; an outlaw camp's weekly chance to rob a traveller, and of a pardon."),
  // ---- R7 road safety ----
  deadlyAt: knob("justice.deadly_at", 0.7, [0, 1], "R7 roads: Danger at which a road is shunned; at which a lord sends a patrol (and its weekly cost from the treasury)."),
  patrolAt: knob("justice.patrol_at", 0.4, [0, 1], "R7 roads: Danger at which a road is shunned; at which a lord sends a patrol (and its weekly cost from the treasury)."),
  patrolCost: knob("justice.patrol_cost", 6, [0, 24], "R7 roads: Danger at which a road is shunned; at which a lord sends a patrol (and its weekly cost from the treasury).", { int: true }),
  // ---- caps ----
  maxPeople: knob("justice.max_people", 3000, [0, 12000], "caps: entries kept of captives, swindlers, outlaws and informers each.", { int: true }),
};

/** A place's crime and justice as it shows this week (the locale's `justice`). */
export interface PlaceJustice {
  week: number;
  /** C2: shops the gang's thugs called on at closing time this week; windows smashed (shown a few weeks); a shop gutted. */
  thugs: number[];
  smashed: Array<{ lot: number; until: number }>;
  gutted?: string;
  /** C3: homes whose folk stood at the gaol's grate with food this week; prisoners left hungry; one who broke out. */
  grate: number[];
  hungry: number;
  escaped?: string;
  /** C5: the watch's captain (a row id), crooked or honest; coin pocketed by the watch this week. */
  captain?: { id: string; name: string; crooked: boolean; since: number };
  pocketed: number;
  /** C8: the punishment in the square this week, and the crowd: jeers or sympathy. A hanging leaves the gallows up a season. */
  punished?: { name: string; kind: "stocks" | "flogging" | "hanging" | "branded"; jeers: boolean };
  gallows?: number;
  /** C9: blood money handed over before witnesses this week. */
  blood?: { from: string; to: string; amount: number };
  /** C10: an informer seen whispering (to the watch or a gang); one unmasked this week. */
  whisper?: "watch" | "gang";
  unmasked?: string;
  /** C11: a black market at the back doors this week: what, and the homes it is sold from. */
  black?: { goods: string[]; lots: number[]; by: "gang" | "merchant" };
  /** E11: a guild's strike (its workshops shut till `until`), the reason; outsiders fined or beaten this week. */
  strike?: { guild: string; name: string; until: number; lots: number[]; why: string; colour: number };
  fined: number;
  /** G3: the judge's court held here this week: the judge, the cases, the crowd. */
  court?: { judge: string; cases: number; crowd: number };
  /** Cases waiting for the judge (in gaol). */
  waiting: number;
}

export interface Stall {
  item: string;
  name: string;
  /** Where it was stolen, from whom (row id and name), and where it sits on a stall now. */
  from: string;
  owner: string;
  ownerName: string;
  at: string;
  since: number;
  /** Known again (a day) and given back, or sold on. */
  seen?: number;
  sold?: number;
}

export interface Swindler {
  id: string;
  name: string;
  home: string;
  at: string;
  kind: "quack" | "cardsharp" | "false heir";
  since: number;
  arrived: number;
  gulled: number;
  coin: number;
  ended?: number;
  fate?: "caught" | "home";
  /** The cart's paint (a colour index). */
  paint: number;
}

export interface Captive {
  id: string;
  name: string;
  home: string;
  /** Their family's house (the ransom note at its door). */
  homeNo?: number;
  band: string;
  bandName: string;
  since: number;
  asked: number;
  ended?: number;
  fate?: "ransomed" | "rescued" | "lost" | "escaped";
}

export interface Outlaw {
  id: string;
  name: string;
  home: string;
  /** The road its camp is by (`a~b`) and the place it lies nearest. */
  road: string;
  near: string;
  since: number;
  /** The day the camp came to `near` (a camp moved by another place's week waits for this place's next week). */
  arrived: number;
  price: number;
  robbed: number;
  coin: number;
  /** Robs the rich and gives to the poor (folk hero once it has given enough). */
  gave: number;
  hero?: boolean;
  ended?: number;
  fate?: "pardoned" | "taken" | "died";
}

export interface RoadDanger {
  danger: number;
  /** A patrol rides it until this day (paid by the place at its `a` end). */
  patrol?: number;
  /** A gibbet at the crossroads (a hanged outlaw), till this day. */
  gibbet?: number;
  week: number;
}

export interface Circuit {
  /** The judge (a figure id: the crown's own justice, the capital's head) and the towns on the round. */
  judge: string;
  judgeName: string;
  towns: string[];
  at: string;
  arrived: number;
  until: number;
}

export interface JusticeState {
  places: Record<string, PlaceJustice>;
  stalls: Record<string, Stall>;
  swindlers: Record<string, Swindler>;
  captives: Record<string, Captive>;
  outlaws: Record<string, Outlaw>;
  roads: Record<string, RoadDanger>;
  circuits: Record<string, Circuit>;
  informers: Record<string, { side: "watch" | "gang"; site: string; since: number; told: number }>;
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "justice";

export function justicePart(realm: Realm): JusticeState {
  const d = societyPart<Partial<JusticeState>>(realm, KEY, () => ({}));
  d.places ??= {};
  d.stalls ??= {};
  d.swindlers ??= {};
  d.captives ??= {};
  d.outlaws ??= {};
  d.roads ??= {};
  d.circuits ??= {};
  d.informers ??= {};
  d.counts ??= {};
  d.last ??= [];
  return d as JusticeState;
}

export const peekJustice = (realm: Realm | null | undefined): JusticeState | undefined => (realm ? peekPart<JusticeState>(realm, KEY) : undefined);

export function placeJus(realm: Realm, site: string): PlaceJustice {
  return (justicePart(realm).places[site] ??= { week: 0, thugs: [], smashed: [], grate: [], hungry: 0, pocketed: 0, fined: 0, waiting: 0 });
}

export function count(realm: Realm, key: string, n = 1): void {
  const c = justicePart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "justice", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = justicePart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

export const jusDice = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "justice100", ...keys);
export const jusUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "justice100", ...keys);

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const r2 = (x: number): number => Math.round(x * 100) / 100;

/** A road's id between two places (`a~b`, the ids in order, as the road data keeps them). */
export const roadId = (a: string, b: string): string => (a < b ? `${a}~${b}` : `${b}~${a}`);

/** Is a road shunned (R7)? Read by the market and caravan trips. */
export const deadlyRoad = (realm: Realm, id: string): boolean => (peekJustice(realm)?.roads[id]?.danger ?? 0) >= JUS.deadlyAt();

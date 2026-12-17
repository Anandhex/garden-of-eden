import { knob } from "../../catalog/tuning.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { unitFor } from "../dice.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/**
 * Everything needs something (N105): the state, kept in `realm.society.supply` (an optional part, so no save bump).
 *
 * A place's stores of what its things use up (firewood, charcoal, lamp oil and tallow, hay and oats), how well last week went (hearths
 * warm, lamps lit, beasts fed, the forge hot), and each home's parts (frame, walls, roof): what each is made of, how much of it, and how
 * sound it is (0..100).
 *
 * Determinism (N25.9): a place's week runs on its own weekday (liveness `dueToday`), once it has been worked out to yesterday, and writes
 * only its own entry, its own settlement and the purses of its own households.
 */

/** The numbers of N105, each a tuning knob: read them by calling, `NE.hearth()`. */
export const NE = {
  // ---- fuel and warmth ----
  hearth: knob("supply.hearth", 2, [0, 10], "Fuel: loads of firewood a household burns a week in the depth of winter (cooking all year is a fifth of it)."),
  cut: knob("supply.cut", 1.2, [0, 10], "Fuel: loads of firewood a grown worker cuts and carries a week, in well-wooded country (fewer as the woods thin)."),
  cutters: knob("supply.cutters", 0.12, [0, 1], "Fuel: share of a place's grown people who go out for wood each week (more as the woodpiles run low before winter)."),
  woodpile: knob("supply.woodpile", 14, [0, 60], "Fuel: weeks of winter burning a place tries to stack before the cold comes.", { int: true }),
  coldCare: knob("supply.cold_care", 0.6, [0, 5], "Fuel: care (N71) a place loses a week at full cold (no household warm); N71's care feeds its unease (N36) and sickness (N61)."),
  // ---- light ----
  lampOil: knob("supply.lamp_oil", 0.25, [0, 3], "Light: jars of oil (or blocks of tallow) a street lamp burns a week."),
  oilMake: knob("supply.oil_make", 0.06, [0, 1], "Light: jars of oil a week a coast or warm-land place makes a head (fish oil, olives); others render tallow instead."),
  tallowHead: knob("supply.tallow_head", 0.4, [0, 5], "Light: blocks of tallow rendered a week for each head of cattle, in autumn's slaughter (a little all year from the butcher)."),
  darkCare: knob("supply.dark_care", 0.4, [0, 5], "Light: care (N71) lost a week when the lamps are out (dark lanes: N100 thieves, N71 robbery)."),
  // ---- the forge ----
  charcoal: knob("supply.charcoal", 2, [0, 20], "Forge: sacks of charcoal a smithy burns a week (a burner makes 1 sack from 3 loads of wood)."),
  coldForge: knob("supply.cold_forge", 0.5, [0, 5], "Forge: tools not made in a week a forge stands cold (taken from the market's stock: N94)."),
  // ---- fodder ----
  horseFeed: knob("supply.horse_feed", 1, [0, 5], "Fodder: bundles of hay and oats a horse eats a week (an ox the same; a head of cattle a third, only in winter)."),
  hayMake: knob("supply.hay_make", 3, [0, 20], "Fodder: bundles of hay a farming hand cuts and stacks a week in summer (half in a wet week)."),
  hungry: knob("supply.hungry", 0.015, [0, 1], "Fodder: weekly chance a horse or ox with nothing to eat dies (less as it gets some; a head of cattle is lost from the byre the same way)."),
  // ---- homes ----
  wear: knob("supply.wear", 0.5, [0, 10], "Homes: points a sound timber part loses a week in mild weather (thatch twice, stone a fifth; rain, snow and salt air more)."),
  mendBelow: knob("supply.mend_below", 55, [0, 100], "Homes: a part under this is mended, if its household can pay and the stuff is to be had.", { int: true }),
  mendCost: knob("supply.mend_cost", 6, [0, 60], "Homes: copper a mend costs before the stuff (to the craftsman's household).", { int: true }),
  leak: knob("supply.leak", 30, [0, 100], "Homes: a roof under this leaks (the household is cold and wet: its hearth burns more and it grumbles).", { int: true }),
  fall: knob("supply.fall", 8, [0, 100], "Homes: a part under this falls in (a roof, a wall, the frame); the household rebuilds when it can.", { int: true }),
  rebuild: knob("supply.rebuild", 40, [0, 400], "Homes: copper a household needs to put a fallen part back (plus the stuff).", { int: true }),
  // ---- the market (second cut) ----
  thingWear: knob("supply.thing_wear", 1, [0, 10], "Things: how fast piers, boats and carts wear against a home's part of the same stuff (salt water, mud and use)."),
  stormHit: knob("supply.storm_hit", 12, [0, 100], "Things: points a storm week knocks off a pier's deck and each boat's hull (planks torn out, a hull stove in).", { int: true }),
  kitWear: knob("supply.kit_wear", 0.8, [0, 10], "Kit: points a household's tools and clothes lose a week (tools faster with a working trade, clothes faster in winter); under 35 they are replaced from the market."),
  mould: knob("supply.mould", 0.012, [0, 0.2], "Keeping: share of the hay that moulders for each wet day in the week."),
  rot: knob("supply.rot", 0.04, [0, 1], "Keeping: points of a place's stores (N94 grain) that go off for each wet day in the week, less with salt to keep them and more under leaking roofs."),
  saltWeek: knob("supply.salt_week", 0.5, [0, 10], "Keeping: blocks of salt a hundred people use a week to salt and keep their meat and stores."),
  armsWear: knob("supply.arms_wear", 1.2, [0, 10], "Arms: points the watch's blades and mail lose a week (drill and rust; rust more in wet weeks); under 40 the town buys new blades (N94 weapons)."),
  damp: knob("supply.damp", 0.003, [0, 0.1], "Books: share of a place's books (N103 K2) spoiled by damp for each wet day, twice as many under leaking roofs."),
  dung: knob("supply.dung", 0.002, [0, 0.05], "Muck: soil (0..1) a week each horse or ox gives back to the fields (a head of cattle a third); dried for fuel instead where wood is scarce."),
  salvage: knob("supply.salvage", 0.4, [0, 1], "Salvage: share of an empty house's timber and stone stripped and sold back to the market when its household is gone."),
  // ---- hides and leather (fourth cut) ----
  hides: knob("supply.hides", 0.03, [0, 1], "Hides: hides a week from each head of cattle in autumn's slaughter (a sixth of it the rest of the year, from the butcher); a starved or dead beast gives its own."),
  tanWeeks: knob("supply.tan_weeks", 12, [1, 52], "Hides: weeks a hide lies in the tan pits (oak bark and water) before it comes out as leather; twice as long where the woods are thin.", { int: true }),
  tanHands: knob("supply.tan_hands", 6, [0, 40], "Hides: hides one cobbler or labourer can lay in the pits a week.", { int: true }),
  shoeWear: knob("supply.shoe_wear", 0.9, [0, 10], "Leather: points a household's shoes lose a week (more in wet weeks); under 30 they are re-soled from the place's leather (or the market's) by a cobbler."),
  barefootCare: knob("supply.barefoot_care", 0.3, [0, 5], "Leather: care (N71) a place loses a week in winter when all its households go barefoot (a share for fewer)."),
  // ---- ash and soap (fourth cut) ----
  ashPer: knob("supply.ash_per", 0.15, [0, 2], "Ash: bushels of ash a load of firewood leaves in the hearth."),
  soapMake: knob("supply.soap_make", 0.4, [0, 5], "Soap: cakes of soap a household can boil a week from 2 bushels of ash (as lye) and half a block of spare tallow."),
  soapUse: knob("supply.soap_use", 0.25, [0, 5], "Soap: cakes a household uses a week to wash (a washerwoman four times that)."),
  dirtCare: knob("supply.dirt_care", 0.35, [0, 5], "Soap: care (N71) a place loses a week when nobody can wash (fleas and lice, sores and fevers); a share for fewer."),
  ashSoil: knob("supply.ash_soil", 0.0005, [0, 0.05], "Ash: soil (0..1) a bushel of spare ash gives back when it is spread on the fields as potash."),
  // ---- quality and fraud (fourth cut) ----
  poorWear: knob("supply.poor_wear", 1.5, [1, 4], "Quality: how much faster poor tools and clothes wear than middling (good ones wear at its inverse)."),
  cheat: knob("supply.cheat", 0.05, [0, 1], "Fraud: weekly chance a dishonest seller (baker, brewer, miller, stallholder, innkeeper) starts giving short weight or watered ale."),
  cheatTake: knob("supply.cheat_take", 1, [0, 10], "Fraud: copper a cheat takes from each household they serve short in a week (up to 8 households).", { int: true }),
  catchCheat: knob("supply.catch_cheat", 0.06, [0, 1], "Fraud: weekly chance the watch or the market reeve catches a cheat (more with a watch and sharp arms, more the longer it runs)."),
  fine: knob("supply.fine", 20, [0, 400], "Fraud: copper a caught cheat is fined, besides paying back what they took.", { int: true }),
  // ---- pests (fourth cut) ----
  worm: knob("supply.worm", 0.004, [0, 0.2], "Pests: weekly chance woodworm gets into a home's timber, wattle or shingles (more in damp country and the warm months; none for a year after tarring)."),
  wormWear: knob("supply.worm_wear", 0.6, [0, 10], "Pests: extra points a wormy part loses a week, until it is tarred."),
  tarPer: knob("supply.tar_per", 0.3, [0, 2], "Pests: jars of pine tar a sack of charcoal burned gives (the charcoal burner's by-product)."),
  moth: knob("supply.moth", 0.5, [0, 10], "Pests: extra points a household's clothes lose a week to moth in the warm months, unless it keeps herbs (rue, lavender) in the chest."),
  rust: knob("supply.rust", 0.15, [0, 5], "Pests: extra points a household's tools lose for each wet day, unless they are oiled from the place's oil."),
  mice: knob("supply.mice", 0.12, [0, 1], "Pests: how fast mice breed in a place's stores a week when it has food and no cats (cats bring them down)."),
  miceFood: knob("supply.mice_food", 0.25, [0, 10], "Pests: stores (N94 grain, 0..100) a week mice eat at full infestation."),
  buyShare: knob("supply.buy_share", 0.15, [0, 1], "Market: most of its coin a household (or the town's treasury) spends in a week on wood, hay, oil, tallow or charcoal it is short of."),
};

/** What a part is made of. Codes kept short: one letter a part in the store. */
export const MATERIALS = ["timber", "wattle", "stone", "brick", "thatch", "shingle", "slate", "tile", "cloth", "iron"] as const;
export type Material = (typeof MATERIALS)[number];
export const PARTS = ["frame", "walls", "roof"] as const;
export type Part = (typeof PARTS)[number];

/** A home's three parts: what each is made of, how much of it (planks, courses, bundles), and how sound it is (0..100). */
export interface Home {
  mat: [Material, Material, Material];
  /** Counted stuff in each part: beams in the frame, boards or courses in the walls, bundles, shingles or slates on the roof. */
  n: [number, number, number];
  c: [number, number, number];
  /** The day a part fell in (the household lives in what is left until it rebuilds), by part index. */
  fell?: number;
  fellPart?: number;
  /** The last mend: day and what. */
  mended?: { day: number; part: number };
  /** The household's tools and clothes, 0..100 (second cut). */
  kit?: [number, number];
  /** How good its tools and clothes are (fourth cut): 0 poor, 1 middling, 2 good; and whether a cheat sold them as better than they were. */
  q?: [number, number];
  /** Its shoes, 0..100 (fourth cut): under 15 the household goes barefoot. */
  shoes?: number;
  /** Woodworm in its timber (fourth cut), and the day it was last tarred against it. */
  worm?: boolean;
  tarred?: number;
}

/** Things a place owns and works with, beyond its homes (second cut): its pier, its boats and its carts. */
export type ThingKind = "pier" | "boat" | "cart";

/** A thing's parts like a home's: what each is made of, how much of it, and how sound it is (0..100); broken when a part gives way. */
export interface Thing {
  kind: ThingKind;
  mat: Material[];
  n: number[];
  c: number[];
  /** The day a part gave way (a pier's deck, a boat's hull, a cart's wheel), and which; it is out of use until put back. */
  broken?: number;
  brokenPart?: number;
  mended?: { day: number; part: number };
}

export interface PlaceNeeds {
  week: number;
  /** Stores: loads of firewood, sacks of charcoal, jars of oil, blocks of tallow, bundles of hay (oats counted in it). */
  wood: number;
  charcoal: number;
  oil: number;
  tallow: number;
  hay: number;
  /** Last week, 0..1: households warm, lamps lit, beasts fed; the forge hot. */
  warm: number;
  lit: number;
  fed: number;
  forge: boolean;
  /** Homes by lot. */
  homes: Record<string, Home>;
  /** The pier ("pier"), boats ("boat0", ...) and carts ("cart0", ...). */
  things?: Record<string, Thing>;
  /** The watch's arms (blades, mail), 0..100 (third cut). */
  arms?: number;
  /** Empty houses stripped for their beams and stone (lots), drawn as shells until someone moves in. */
  stripped?: number[];
  /** The player's house here (its building), which the player's own week keeps (game/supply/player.ts). */
  player?: number;
  /** Bundles of hay the beasts ate last week (what the place buys and keeps against). */
  hayWeek?: number;
  /** Fourth cut. Wood burned on the hearths and charcoal burned last week (for the ash and the tar they leave). */
  burned?: number;
  coaled?: number;
  /** Hides waiting, hides in the tan pits (laid in by day), leather; bushels of ash, cakes of soap, jars of tar. */
  hides?: number;
  pits?: Array<{ day: number; n: number }>;
  leather?: number;
  ash?: number;
  soap?: number;
  tar?: number;
  /** Last week, 0..1: households that could wash; households shod (fourth cut). */
  washed?: number;
  shod?: number;
  /** Mice in the stores, 0..1 (fourth cut). */
  mice?: number;
  /** Sellers giving short weight or watered ale (by person id), and the cheats caught here lately (their shop, for the view). */
  cheats?: Record<string, { name: string; since: number; how: Fraud; took: number; shop: number | null }>;
  /** Shops (buildings) of masters of their trade (skill 4 and up), for the gilt signs (fourth cut). */
  masters?: number[];
  caught?: Array<{ id: string; name: string; day: number; how: Fraud; shop: number | null }>;
  /** Why the week went short (for news once, not every week): the season's first cold, dark, hungry week. */
  short?: { cold?: number; dark?: number; hungry?: number; forge?: number; dirty?: number };
}

/** The cheats of the market (fourth cut). */
export type Fraud = "short weight" | "watered ale" | "chalked flour" | "poor goods sold as good";

export interface NeedsState {
  places: Record<string, PlaceNeeds>;
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "supply";

export function needsPart(realm: Realm): NeedsState {
  const d = societyPart<Partial<NeedsState>>(realm, KEY, () => ({}));
  d.places ??= {};
  d.counts ??= {};
  d.last ??= [];
  return d as NeedsState;
}

export const peekNeeds = (realm: Realm | null | undefined): NeedsState | undefined => (realm ? peekPart<NeedsState>(realm, KEY) : undefined);

export function placeNeeds(realm: Realm, site: string): PlaceNeeds {
  return (needsPart(realm).places[site] ??= { week: 0, wood: 0, charcoal: 0, oil: 0, tallow: 0, hay: 0, warm: 1, lit: 1, fed: 1, forge: true, homes: {} });
}

export function count(realm: Realm, key: string, n = 1): void {
  const c = needsPart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "supply", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = needsPart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

export const neUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "needs105", ...keys);

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const r1 = (x: number): number => Math.round(x * 10) / 10;
export const r2 = (x: number): number => Math.round(x * 100) / 100;

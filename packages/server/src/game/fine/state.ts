import type { Calling } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { knob } from "../../catalog/tuning.js";
import { heartbeat, registerHeartbeat } from "../chronicle/heartbeat.js";
import { unitFor } from "../dice.js";
import { peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/**
 * Fine shops (N135): the state, kept in `realm.society.fine`, by place.
 *
 * Where there is money there is somewhere to spend it. A fine shop is a household's own home in the good streets with its trade in the window,
 * as an eating place is (N127), so no building is added to a map people already live in. It is kept by its household, lives on what the
 * well-off of the place spend in it, and needs the place to have luxuries in its market to work with.
 */
export const FINE_KINDS = ["jeweller", "bookseller", "perfumer", "confectioner", "glass_seller", "clockmaker", "milliner", "enchanter"] as const;
export type FineKind = (typeof FINE_KINDS)[number];

export interface FineTrade {
  words: string;
  names: readonly string[];
  /** Callings of a place that ask for one first. */
  for: readonly Calling[];
  /** What a traveller can buy: names in ITEMS. */
  wares: readonly string[];
}
export const FINE: Record<FineKind, FineTrade> = {
  jeweller: { words: "jeweller", names: ["The Golden Ring", "The Seven Stones", "The Silver Hand", "The Swan and Garnet"], for: ["court", "trade", "fortress"], wares: ["silver ring", "garnet brooch"] },
  bookseller: { words: "bookseller", names: ["The Open Page", "The Quill and Lamp", "The Chained Book", "The Red Ribbon"], for: ["academy", "arcane", "court"], wares: ["bound book"] },
  perfumer: { words: "perfumer", names: ["The Rose Jar", "The Amber Drop", "The Civet Cat", "The Lavender Press"], for: ["baths", "court", "port"], wares: ["rose scent"] },
  confectioner: { words: "confectioner", names: ["The Sugar Swan", "The Honey Pot", "The Marchpane Rose", "The Candied Pear"], for: ["pilgrim", "court", "academy", "baths"], wares: ["box of sweetmeats"] },
  glass_seller: { words: "glass seller", names: ["The Blue Bottle", "The Clear Pane", "The Green Goblet", "The Bright Bead"], for: ["craft", "port"], wares: ["glass goblet"] },
  clockmaker: { words: "clockmaker", names: ["The Brass Wheel", "The Quarter Bell", "The Patient Hand", "The Sun and Hour"], for: ["academy", "craft"], wares: ["pocket sundial"] },
  milliner: { words: "hatter and glover", names: ["The Tall Plume", "The Kid Glove", "The Velvet Cap", "The Beaver"], for: ["trade", "court", "fortress"], wares: ["plumed hat"] },
  enchanter: { words: "enchanter", names: ["The Floating Lamp", "The Quiet Spark", "The Bottled Star", "The Seventh Knot"], for: ["arcane"], wares: ["lantern of mage light"] },
};

export interface FineShop {
  /** The home it is (its building on the place's map). */
  lot: number;
  kind: FineKind;
  name: string;
  /** The head of the household that keeps it. */
  keeper: string;
  since: number;
  /** Coin taken last week, and weeks running with next to none. */
  took: number;
  thin?: number;
}
export interface PlaceFine {
  week: number;
  shops: FineShop[];
}
export interface FineState {
  places: Record<string, PlaceFine>;
}

export const FI = {
  town: knob("fine.town", 2, [0, 12], "N135 fine shops: How many a town keeps.", { int: true }),
  city: knob("fine.city", 5, [0, 20], "N135 fine shops: How many a city keeps.", { int: true }),
  capital: knob("fine.capital", 8, [0, 30], "N135 fine shops: How many a capital keeps.", { int: true }),
  poor: knob("fine.poor", 30, [0, 100], "N135 fine shops: Below this prosperity a place opens none, and those it has begin to shut."),
  spend: knob("fine.spend", 6, [0, 60], "N135 fine shops: Copper a well-off household spends in one on a week it buys something.", { int: true }),
  buys: knob("fine.buys", 0.4, [0, 1], "N135 fine shops: Weekly chance a well-off household buys something in one."),
  thin: knob("fine.thin", 8, [1, 52], "N135 fine shops: Weeks without custom before one shuts.", { int: true }),
};

export const fineOn = (): boolean => config.society.fine;
export const finePart = (realm: Realm): FineState => societyPart<FineState>(realm, "fine", () => ({ places: {} }));
export const peekFine = (realm: Realm | null | undefined, site: string | null | undefined): PlaceFine | undefined => (realm && site && fineOn() ? peekPart<FineState>(realm, "fine")?.places[site] : undefined);
export const fiUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "fine", ...keys);
export const beat = (realm: Realm): void => heartbeat(realm, "fine", 1);
export const fineLine = (s: Pick<FineShop, "name" | "kind">): string => `${s.name}, ${FINE[s.kind].words}`;

registerHeartbeat({ key: "fine", label: "Fine shops opened and shut (N135)", phase: "N135", events: ["fine-opened", "fine-shut"], perYear: [0, 300], perPeople: true, quietDays: 2920, on: fineOn });

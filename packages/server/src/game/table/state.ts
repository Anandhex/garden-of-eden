import { config } from "../../config.js";
import { knob } from "../../catalog/tuning.js";
import { heartbeat, registerHeartbeat } from "../chronicle/heartbeat.js";
import { unitFor } from "../dice.js";
import { peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/**
 * Where people eat and drink (N127): the state, kept in `realm.society.table`, by place.
 *
 * An eating place is a household's own home with a sign over the door (an alewife's front room, a cook's hatch on the street), so no
 * building is added to a map people already live in, and it belongs to people who are really there. The inns are the map's own buildings;
 * they are not listed here.
 */
export const EATERY_KINDS = ["alehouse", "cookshop", "tavern", "eating_house", "coffee_house"] as const;
export type EateryKind = (typeof EATERY_KINDS)[number];
export const EATERY_WORDS: Record<EateryKind, string> = { alehouse: "alehouse", cookshop: "cookshop", tavern: "tavern", eating_house: "eating house", coffee_house: "coffee house" };

export interface Eatery {
  /** The home it is (its building on the place's map). */
  lot: number;
  kind: EateryKind;
  name: string;
  /** The head of the household that keeps it. */
  keeper: string;
  since: number;
  /** Coin taken last week. */
  took: number;
  /** Shut since this day, for want of anything to cook. */
  shut?: number;
}

export interface PlaceTable {
  week: number;
  /** How well the place eats and is known for it, 0..100; and what that makes it: 0 like anywhere, 1 fond of its food, 2 famous for it. */
  renown: number;
  love: 0 | 1 | 2;
  /** The dish and the drink of the place. */
  dish: string;
  drink: string;
  houses: Eatery[];
}

export interface TableState {
  places: Record<string, PlaceTable>;
}

export const TABLE = {
  fond: knob("table.fond", 50, [0, 100], "N127 food: How well a place must eat to be fond of its food (more eating places, more people eating out)."),
  famous: knob("table.famous", 68, [0, 100], "N127 food: How well a place must eat to be famous for its food."),
  more: knob("table.more", 0.8, [0, 4], "N127 food: How many more eating places each step of that brings, as a share of the usual number."),
  most: knob("table.most", 24, [1, 80], "N127 food: The most eating places one place keeps besides its inns.", { int: true }),
  hungry: knob("table.hungry", 12, [0, 100], "N127 food: A place whose stores are below this shuts its eating places."),
  spend: knob("table.spend", 2, [0, 20], "N127 food: Copper a household that eats out leaves at the table in a week.", { int: true }),
};

export const tableOn = (): boolean => config.society.table;
export const tablePart = (realm: Realm): TableState => societyPart<TableState>(realm, "table", () => ({ places: {} }));
export const peekTable = (realm: Realm | null | undefined, site: string | null | undefined): PlaceTable | undefined => (realm && site && tableOn() ? peekPart<TableState>(realm, "table")?.places[site] : undefined);
export const openHouses = (t: PlaceTable | undefined): Eatery[] => t?.houses.filter((h) => h.shut === undefined) ?? [];
export const eateryAt = (realm: Realm | null | undefined, site: string, lot: number): Eatery | undefined => peekTable(realm, site)?.houses.find((h) => h.lot === lot);

export const tbUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "table", ...keys);
export const beat = (realm: Realm): void => heartbeat(realm, "table", 1);

registerHeartbeat({ key: "table", label: "Eating places opened and shut (N127)", phase: "N127", events: ["eatery-opened", "eatery-shut"], perYear: [0, 400], perPeople: true, quietDays: 2920, on: tableOn, optional: true });

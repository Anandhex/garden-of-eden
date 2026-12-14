import type { Realm } from "../realm/types.js";
import type { Cell } from "./cells.js";
import type { WaterKind } from "./roster.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The wild's records (N79), kept in `realm.society.wild`: the land cells, and what lives, grows and lies in them. Made on the
 * first day the wild runs (a new world's, or an old save's), from the seed, so the same seed makes the same wild.
 */
export interface WildState {
  /** The day the cells were made. */
  made: number;
  cells: Record<string, Cell>;
  /** The next number for a record's id. */
  next: number;
  /** The day herds and waters were first counted out of the N60 stocks. */
  herdsMade?: number;
  /** Herds of game (named counts), by id. */
  herds: Record<string, Herd>;
  /** Waters (rivers, brooks, lakes, marsh pools, coast) with their fish by kind, by id. */
  waters: Record<string, Water>;
  /**
   * What people, packs and the player have taken from each region's stock that no herd has yet been counted down for, by region,
   * group and `why|by` (a few at most): a herd's next loss goes to the biggest of them.
   */
  owed: Record<string, Record<string, Record<string, number>>>;
  /** The wild's last few hundred happenings, newest last: who took what from which herd or water, herds formed, split and gone. */
  events: WildEvent[];
}

/** A herd of game: a kind, the cell it ranges in, how many head. Its id is how it is named in every take. */
export interface Herd {
  id: string;
  kind: string;
  cell: string;
  n: number;
}

/** A water in a cell, and its fish by kind (roster ids). */
export interface Water {
  id: string;
  kind: WaterKind;
  cell: string;
  fish: Record<string, number>;
}

export interface WildEvent {
  day: number;
  /** The herd, water or band it happened to. */
  ref: string;
  kind: string;
  /** How many (lost when below 0, gained when above). */
  n: number;
  how: string;
  /** Who did it: a place (its people), a figure, a pack or band, a herd (foxes), or "player". */
  by?: string;
}

export const EVENTS_KEPT = knob("wild.events_kept", 400, [0, 1600], "EVENTS_KEPT in game/wild/state.ts", { int: true });

export const peekWild = (realm: Realm): WildState | undefined => realm.society?.wild as WildState | undefined;

/** A new id for a record of a kind: `h12` for a herd, `w3` for a water. */
export function nextId(st: WildState, prefix: string): string {
  return `${prefix}${++st.next}`;
}

export function note(st: WildState, e: WildEvent): void {
  st.events.push(e);
  if (st.events.length > EVENTS_KEPT()) st.events.splice(0, st.events.length - EVENTS_KEPT());
}

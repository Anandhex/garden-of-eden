import type { Realm } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * New kingdoms (N64), kept in `realm.society.kingdoms`: how each free place came to be free (so a kingdom born of it takes laws from its
 * birth), the kingdoms born in play, and each other kingdom's answer to them. The day's step is game/kingdoms/day.ts.
 */
export type Birth = "revolt" | "liberation" | "rebels" | "breakaway" | "settlers";

export interface Answer {
  /** The kingdom answering, the day it will, and what it did once it has. */
  k: string;
  due: number;
  did?: "recognised" | "attacked" | "ignored";
  day?: number;
}

export interface NewKingdom {
  id: string;
  /** Its seat, the kingdom it broke from, and how. */
  seat: string;
  from: string | null;
  how: Birth;
  day: number;
  answers: Answer[];
  /** How it ended: taken in war, merged back by treaty. */
  ended?: { day: number; how: "conquered" | "merged"; by: string };
}

/** Free places banded in a league (N64): sworn to each other's defence while they hold out, and one may rise to be the seat of a kingdom. */
export interface League {
  id: string;
  name: string;
  /** Settlement ids. */
  members: string[];
  since: number;
  ended?: { day: number; how: "dissolved" | "kingdom"; kingdom?: string };
}

/** A new kingdom's own culture growing (N64): the day it was made, the years it has grown, and what changed in it year by year. */
export interface CultureGrowth {
  born: number;
  grown: number;
  changes: string[];
}

/** Two crowns joined by a royal marriage (N64): `kept` holds on, `joined` has been folded into it. */
export interface Union {
  day: number;
  kept: string;
  joined: string;
  marriage: string;
}

export interface KingdomsState {
  births: Record<string, Birth>;
  born: NewKingdom[];
  /** Free places that met every rule but the cap (free cities), and since when. */
  waiting: Record<string, number>;
  /**
   * The crown offered to the player (N64 step 6): a free place that meets the rules where the player's own band (N57) has its seat, the
   * day it was offered, and whether they declined. An offer not taken in `OFFER_DAYS` lapses, and the place's head is crowned instead.
   */
  offers?: Record<string, { day: number; faction: string; declined?: number }>;
  /** The player's own kingdom: its id, the day they took the crown, and the steward (a figure) who holds the seat in their name. */
  player?: { k: string; day: number; steward: string; decrees: number };
  /** Leagues of allied free places, and the count for their ids. */
  leagues?: League[];
  leagueSeq?: number;
  /** Kingdoms born in play with a culture of their own, and how it has grown. */
  cultures?: Record<string, CultureGrowth>;
  /** Unions by royal marriage. */
  unions?: Union[];
  /** The player's war and peace from the court: wars declared, peaces made, the day peace was last asked (by war id) and the day a war with a kingdom last ended. */
  court?: { declared: number; peaces: number; asked: Record<string, number> };
}

/** Days the crown waits on the player's answer. */
export const OFFER_DAYS = knob("kingdoms.offer_days", 14, [0, 56], "Days the crown waits on the player's answer.", { int: true });
/** The player's renown to take a crown (the same as a head's). */
export const PLAYER_RENOWN = knob("kingdoms.player_renown", 30, [0, 120], "The player's renown to take a crown (the same as a head's).", { int: true });

export function kingdomsOf(realm: Realm): KingdomsState {
  const soc = (realm.society ??= {});
  return (soc.kingdoms ??= { births: {}, born: [], waiting: {} }) as KingdomsState;
}
export const peekKingdoms = (realm: Realm): KingdomsState | undefined => realm.society?.kingdoms as KingdomsState | undefined;

/** Remember how a place came to be free (called where it breaks away or rebels win it). */
export function noteBirth(realm: Realm, site: string, how: Birth): void {
  kingdomsOf(realm).births[site] = how;
}

/** Kingdoms standing (not fallen). */
export const standing = (realm: Realm): number => Object.values(realm.kingdoms).filter((k) => !k.fallen).length;

/** Words for a birth, for news and the admin. */
export const BIRTH_WORDS: Record<Birth, string> = {
  revolt: "a rising of its common folk",
  liberation: "slaves who freed themselves",
  rebels: "rebels who won their war",
  breakaway: "a lord who would pay no more taxes",
  settlers: "settlers who would answer to the place that sent them no longer",
};

import type { Realm } from "../realm/types.js";

/**
 * New kingdoms (N64), kept in `realm.society.kingdoms`: how each free place came to be free (so a kingdom born of it takes laws from its
 * birth), the kingdoms born in play, and each other kingdom's answer to them. The day's step is game/kingdoms/day.ts.
 */
export type Birth = "revolt" | "liberation" | "rebels" | "breakaway";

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

export interface KingdomsState {
  births: Record<string, Birth>;
  born: NewKingdom[];
  /** Free places that met every rule but the cap (free cities), and since when. */
  waiting: Record<string, number>;
}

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
};

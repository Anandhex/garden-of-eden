import type { Realm } from "../realm/types.js";

/**
 * Exploration, roads and new settlements (N63), kept in `realm.society.explore`: trips out from a place into the country within a day's
 * walk, what they found, who claimed it, the road being built to it, and the hamlet founded there. The day's step is game/explore/day.ts.
 */
export const FIND_KINDS = ["ore", "timber", "peat", "salt", "ruin", "herb", "fish", "dungeon"] as const;
export type FindKind = (typeof FIND_KINDS)[number];

export interface Expedition {
  id: string;
  /**
   * The place it set out from, and why (`prospectors`: its mine is running low, N60; `hunters`: a season's look round; `venturers`: a
   * merchant company out for new goods to trade, 2026-12-10).
   */
  site: string;
  why: "prospectors" | "hunters" | "adventurers" | "venturers";
  /** Adventurers and venturers: the guild (faction id); and the figures who went (N63 step 3; hunters too, where the place has named ones). */
  guild?: string;
  by?: string[];
  set: number;
  back: number;
  /** What it found (a find id), once back. */
  found?: string;
  done?: boolean;
}

export interface Find {
  id: string;
  kind: FindKind;
  /** Where it is on the realm map (units, like a place's `pos`), and the place nearest it that found it. */
  pos: { x: number; y: number };
  near: string;
  /** How much there is (ore: a deposit's start; timber: a stand). */
  size: number;
  /** Who found it, in words, and when. */
  foundBy: string;
  day: number;
  /** The place that claimed it, and when. */
  claimedBy?: string;
  claimed?: number;
  /** Worked before a road reaches it (at half yield, carried out by hand). */
  worked?: number;
  /** The road being built to it from the claiming place: cost paid, days of work, done when. */
  road?: { from: string; start: number; days: number; cost: number; done?: number };
  /** The hamlet founded there (a settlement id). */
  hamlet?: string;
  /** Found and reported by the player (N63 step 6): the place on their map it came from. */
  player?: { poi: string; reportedTo: string };
  /** A dungeon mouth: the dungeon it made (realm.dungeons). */
  dungeon?: string;
  /** The deposit of the land it is (N79): ore, peat and salt finds. */
  deposit?: string;
}

export interface ExploreState {
  expeditions: Expedition[];
  finds: Record<string, Find>;
  next: number;
  /** Hamlets founded in play that broke away from the place that founded them (N63 → N64), and when, and why. */
  /** What a piece of news tells of a new place or find (news id), so the player hears of the place only by hearing the news. */
  told?: Record<string, { kind: "hamlet" | "dungeon" | "find"; id: string }>;
  breakaways?: Array<{ site: string; from: string; day: number; why: string; head: string }>;
}

export function exploreOf(realm: Realm): ExploreState {
  const soc = (realm.society ??= {});
  return (soc.explore ??= { expeditions: [], finds: {}, next: 0 }) as ExploreState;
}
export const peekExplore = (realm: Realm): ExploreState | undefined => realm.society?.explore as ExploreState | undefined;

/** Words for a find. */
export const FIND_WORDS: Record<FindKind, string> = { ore: "iron ore", timber: "a stand of old timber", peat: "a peat bog", salt: "a salt spring", ruin: "an old ruin", herb: "a patch of herbs", fish: "good fishing water", dungeon: "the mouth of a dungeon" };
/** The land of a find, for the hamlet founded there. */
export const FIND_TERRAIN: Record<FindKind, "hills" | "forest" | "marsh" | "coast" | "plains"> = { ore: "hills", timber: "forest", peat: "marsh", salt: "coast", ruin: "plains", herb: "marsh", fish: "coast", dungeon: "hills" };

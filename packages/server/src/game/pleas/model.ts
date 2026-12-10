import type { ItemTier } from "../items.js";
import type { Rec } from "../../store/recordStore.js";

/**
 * Asking for help, up the chain of authority (N81, the user's ask of 2026-12-10; plan: roadmap/living-world/plans/n81-asking-for-help.md).
 *
 * A trouble belongs to a person: a farmer whose fields a boar keeps rooting, a mother whose child lies sick, a head whose place was raided.
 * They *ask*: their guild, their priest, the head of their place, or over the head's head. The one asked *decides*: help from their own
 * means, post a job on the board (paid by whoever was asked, if they can), pass it up to their liege as a petition, or refuse. Every step
 * is kept on the plea, with why. A trouble climbs only as far as it has to.
 *
 * The user's rulings (2026-12-10): whoever is asked pays if they can, and a poor asker pays nothing; a head may refuse (greed, or too many
 * asks at once), which costs them their people's regard; those who answer a call to arms leave their work for their term.
 *
 * Determinism: a place's own day (pleas/troubles.ts) only notices troubles and writes who asks whom; the answers are given in the realm's
 * next morning (pleas/answer.ts), in id order, so a place worked out later asks and is answered the same.
 */

/** What the trouble is. */
export type Trouble = "beasts" | "sick" | "raided" | "lair" | "dungeon";

/** The doors a person may knock on, nearest first. `liege` goes over the head's head. */
export type Door = "guild" | "faith" | "head" | "liege";

/** Where a plea stands. */
export type PleaStatus =
  | "open" // noticed, not asked yet
  | "asked" // asked; answered in the realm's next morning
  | "posted" // a job is on the board for it
  | "refused" // turned away; the asker may go around
  | "done" // helped
  | "over" // the trouble ended by itself (the sick got well or died, the beasts moved on)
  | "lapsed"; // nobody could or would

/** One step on a plea's way: who was asked, what they did, and why. */
export interface PleaStep {
  day: number;
  door: Door;
  /** Who decided: a figure id, a faction ref `f:<id>`, or a row id. */
  who: string;
  whoName: string;
  /** 0: the place; 1, 2...: that many lieges up. */
  level: number;
  answer: "helped" | "posted" | "passed-up" | "refused" | "can't";
  why: string;
}

export interface PleaData {
  trouble: Trouble;
  /** What it is about: a pack id, a sick record id, "deer". */
  about: string;
  /** In words, for the board and the admin ("the boar rooting the east fields"). */
  words: string;
  /** How hard it is to put right, as the guild's grade. */
  tier: ItemTier;
  /** The asker's name (they may die before it ends). */
  askerName: string;
  /** Doors tried, in order. */
  tried: Door[];
  /** The door asked now, and how many lieges up it is. */
  door?: Door;
  level: number;
  /** The day it may be asked again (after a refusal). */
  next?: number;
  asked?: number;
  /** The job posted for it, who pays and how much. */
  job?: string;
  payer?: string;
  reward?: number;
  chain: PleaStep[];
  /** How it ended, in words. */
  end?: string;
}

export type Plea = Rec<PleaData>;

/** A townsperson's serious illness (N81): kin ask for help; tended, they are much more likely to live. */
export interface SickData {
  /** Grave: a small child, the old. */
  grave: boolean;
  /** The day it turns, one way or the other. */
  until: number;
  /** Tended by a healer, a priest or a job done, from this day. */
  tended?: number;
  by?: string;
  name: string;
}

export const PLEAS = {
  /** Serious illnesses a year for each person (a fever, a wound gone bad): a few of a town's people at any time. */
  sickYearly: 0.06,
  /** Days an illness lasts before it turns. */
  sickDays: [6, 12] as const,
  /** Untended, a grave illness kills this share; tended, this. */
  graveDeath: 0.12,
  tendedDeath: 0.05,
  /** Beast damage to a household's plots in these days before they ask: this many times. */
  beastDays: 10,
  beastHits: 2,
  /** Chance a day someone with a trouble goes to ask (less for the proud, more when it's grave). */
  askChance: 0.3,
  /** Days a refused asker waits before going around. */
  aroundAfter: 2,
  /** A plea not answered in this many days lapses. */
  lapseDays: 24,
  /** A job for a plea is up this long. */
  jobDays: 12,
  /** What a plea job pays, over its grade's least. */
  payOver: 1.25,
  /** The one asked pays if they hold this many times the pay. */
  canPay: 3,
  /** A head with this many pleas answered in a season is stretched: it may turn the next away. */
  stretched: 4,
  /** A head this greedy may sit on a plea. */
  greedy: 0.65,
  /** The hardest grade a place of each kind deals with itself; past it, it is passed up. */
  handles: { hamlet: "F", village: "E", town: "D", city: "B", capital: "S" } as Record<string, ItemTier>,
} as const;

/** Rows of these classes have the means to pay for their own help. */
export const WELL_OFF: ReadonlySet<string> = new Set(["merchant", "gentry", "noble", "royal", "clergy"]);

export const PLEA_KIND = "plea";
export const SICK_KIND = "sick";
/** The board job for a plea (its target is the plea's id). */
export const PLEA_JOB = "plea";

export const isOpenPlea = (p: Pick<Plea, "status">): boolean => p.status === "open" || p.status === "asked" || p.status === "posted" || p.status === "refused";

/** A plea's id: one per trouble per asker. */
export const pleaId = (trouble: Trouble, about: string, asker: string): string => `plea:${trouble}:${about}:${asker}`;

export function doorWords(d: Door, level: number): string {
  if (d === "guild") return "their guild";
  if (d === "faith") return "their priest";
  if (d === "head") return "the head of their place";
  return level <= 1 ? "the lord above" : "the crown";
}

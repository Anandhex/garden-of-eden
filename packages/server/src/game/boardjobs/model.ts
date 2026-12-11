import type { JobRow } from "../../store/jobStore.js";
import type { WorldStore } from "../db.js";
import { ILLNESSES } from "../health.js";
import type { Realm } from "../realm/types.js";

/**
 * Board jobs for what was half-wired (the N70 audit's item 7 and the stage files' "not built" lines): the rest of the realm's troubles
 * as jobs on N42's boards, open to the player and every NPC alike, taken first come, paid by the place that posted them.
 *
 * - **Cure** (N61 with N42): a place sick with an outbreak posts for the herb that eases it (kingsroot for the plague, feverfew for the
 *   pox, willow for the flux). Brought, the sick are nursed with it for days and fewer die. A party (its scouts forage) or the player
 *   (from their pack) can bring it.
 * - **Rescue** (N62 with N42): a fallen mine posts for diggers while miners are trapped; a flood for hands to get the stranded out of
 *   the low streets and save what stores can be saved; a fire that burned homes for hands to clear the burned-out houses so they are
 *   rebuilt sooner. A party or the player does it.
 * - **Champion** (N41 with N42): a town posts for a champion before its festival (win one game: archery, wrestling, the foot race). It
 *   goes to whoever wins it: the player, if they hold it and win; else the townsperson who won, by id.
 * - **A faction's job** (N57): the player's own band, house or company takes a cull, rescue or cure off the board, its members do it,
 *   and the pay goes to its purse (boardjobs/faction.ts).
 * - **Expulsion** (N42 with N48): the guild puts out a member convicted of a serious crime, for a year, a grade down
 *   (boardjobs/expel.ts); they take no jobs and go in no party until it's over.
 */

export const CURE_JOB = "cure";
export const RESCUE_JOB = "rescue";
export const CHAMPION_JOB = "champion";
/** Small, low-grade work every place has (boardjobs/errand.ts): rats, hauling, a patrol. */
export const ERRAND_JOB = "errand";

/** A plea's job (N81, game/pleas/): a healer fetched, the deer kept off the crops. */
export const PLEA_JOB = "plea";

/** Board jobs NPC parties take besides culls and delves. */
export const PARTY_KINDS: ReadonlySet<string> = new Set([CURE_JOB, RESCUE_JOB, ERRAND_JOB, PLEA_JOB]);
/** Board jobs the player's faction can take. */
export const FACTION_KINDS: ReadonlySet<string> = new Set(["cull", CURE_JOB, RESCUE_JOB]);
/** All the kinds made here. */
export const BOARD_KINDS: ReadonlySet<string> = new Set([CURE_JOB, RESCUE_JOB, CHAMPION_JOB, ERRAND_JOB, PLEA_JOB]);

export const BOARD = {
  /** Herbs a cure job wants. */
  cureQty: 3,
  /** Days the sick are nursed with the herbs brought. */
  cureDays: 6,
  /** A place posts for a cure once this share of it is sick. */
  cureShare: 0.03,
  /** A fire posts a rescue once it has burned this many homes. */
  fireHouses: 2,
  /** Days a rescue after a fire stays up. */
  fireDays: 6,
  /** Days before a festival a town posts for a champion. */
  championLead: 4,
  /** What a champion is paid, as a share of the game's prize on top (and never above a share of the treasury). */
  championTimes: 2,
} as const;

/** What a rescue is for. */
export type RescueWhat = "collapse" | "flood" | "fire";

/** The cure for an epidemic disease: the illness's own remedy (N8.1), else kingsroot. */
export function cureHerb(disease: string): string {
  return ILLNESSES[disease as keyof typeof ILLNESSES]?.remedy?.item ?? "kingsroot";
}

/** The festival day a champion's job is for (its id is `champion:<place>:<day>`). */
export const championDay = (id: string): number => Number(id.split(":").at(-1) ?? 0);

export const jobResult = (j: Pick<JobRow, "result">): Record<string, unknown> => (j.result ? (JSON.parse(j.result) as Record<string, unknown>) : {});

/** Who holds or did a job, in words: the player, a party (its leader's), a faction, a townsperson, or someone else. */
export function holderWords(realm: Realm, store: Pick<WorldStore, "jobs" | "people">, holder: string | null): string {
  if (!holder) return "nobody";
  if (holder === "player") return "you";
  if (holder === "others") return "someone else";
  if (holder.startsWith("f:")) return realm.factions[holder.slice(2)]?.name ?? "a band";
  const p = store.jobs.party(holder);
  if (p) {
    const lead = realm.figures[p.leader];
    return lead ? `${lead.name}'s party` : holder;
  }
  return store.people.get(holder)?.name ?? realm.figures[holder]?.name ?? holder;
}

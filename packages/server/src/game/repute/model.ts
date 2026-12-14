import type { PlayerState } from "../../npc/types.js";
import type { Realm } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Reputation by place, and the people who come looking for the player (N67), kept on the player (`player.repute`).
 *
 * - **By place:** each deed of the player's moves how *the place it happened in* sees them, a share for each person there who learns of it
 *   (the same rule as N7's town view, which stays as the start town's and the old saves' view). Elsewhere a deed is known only as word of
 *   it travels: half as strongly a road away, and only once the days a traveller takes have passed; never more than the place it happened
 *   in (`reputation-local`). `view` is each place's view worked out, kept for first impressions and the gate.
 * - **Seekers:** a real person who has a reason to find the player (a father whose son the player freed; a gang member whose leader the
 *   player killed) sets out for where they believe the player is, asks around when they arrive, follows the trail a few times, and gives up.
 * - **The trail:** where the player has been, and when: what people in a place can tell a seeker who asks.
 */
export type Axes = { trust: number; fear: number; respect: number; affection: number };

export interface Deed {
  /** The event's id (once each), its kind, where and when, and whom it was done to. */
  id: string;
  kind: string;
  site: string | null;
  day: number;
  target?: string;
}

/**
 * Why someone comes looking: thanks and coin (`reward`), revenge (`threaten`), a warning of someone coming for the player (`warn`), an
 * invitation to a band (`offer`), a loan overdue (`collect`), a job only the player can do (`request`), or a bounty on the player's head
 * (`bounty`).
 */
export type SeekWhy = "reward" | "threaten" | "warn" | "offer" | "collect" | "request" | "bounty";

export interface Seeker {
  id: string;
  /** A person row or a figure: who they are. */
  who: string;
  name: string;
  why: SeekWhy;
  /** The deed that sent them, and where they set out from. */
  deed: string;
  from: string;
  /** Where they believe the player is, and the day they will get there. */
  to: string;
  due: number;
  tries: number;
  status: "travelling" | "found" | "gave_up" | "dead";
  /** The day they set out, and the day it ended. */
  day: number;
  ended?: number;
  /** For a reward: the coin they bring. */
  reward?: number;
  /** What it is about: the pack a request is for, the band an offer is from, the commitment a debt is, the seeker a warning is of. */
  about?: string;
  /** The road they walk (N26's roads, place by place), where they are on it now, and the day they reach the next place. */
  route?: string[];
  at?: string;
  legDue?: number;
}

export interface ReputeState {
  /** Each place's own view, from deeds done there and learned by its people. */
  at: Record<string, Axes>;
  /** Each place's view, worked out with word from elsewhere (refreshed each day and on arrival). */
  view: Record<string, Axes & { day: number }>;
  deeds: Deed[];
  seekers: Seeker[];
  trail: Array<{ site: string; day: number }>;
  next: number;
  /** How each faction and crown sees the player, from deeds done to their people and in their lands (N67 decision 3). */
  factions?: Record<string, Axes>;
  kingdoms?: Record<string, Axes>;
  /** Deeds already counted to factions and crowns (by deed id). */
  counted?: string[];
  /** Bounties on the player: the place that set one, the day, the reward, and the boards (job ids) word of it has reached. */
  bounties?: Record<string, { day: number; reward: number; jobs: string[]; cleared?: number }>;
}

/** Deeds and trail kept (the oldest go). */
export const DEEDS_MAX = knob("repute.deeds_max", 120, [0, 480], "Deeds and trail kept (the oldest go).", { int: true });
export const TRAIL_MAX = knob("repute.trail_max", 40, [0, 160], "TRAIL_MAX in game/repute/model.ts", { int: true });
/** Word of a deed: this much weaker each road away (a third or so of a place hears what a neighbour saw), out to `REACH` roads, arriving after `DAYS_PER_ROAD` days a road. */
export const ECHO = knob("repute.echo", 0.35, [0, 1], "Word of a deed: this much weaker each road away (a third or so of a place hears what a neighbour saw), out to `REACH` roads, arriving after `DAYS_PER_ROAD` days a road.");
export const REACH = knob("repute.reach", 3, [0, 12], "REACH in game/repute/model.ts", { int: true });
export const DAYS_PER_ROAD = 2;

export const ZERO: Axes = { trust: 0, fear: 0, respect: 0, affection: 0 };

export function reputeOf(p: PlayerState): ReputeState {
  return (p.repute ??= { at: {}, view: {}, deeds: [], seekers: [], trail: [], next: 1 });
}

/** Keep a deed of the player's (once by id) that moved no town view by itself but can send someone looking for them: a jailbreak. */
export function noteDeed(p: PlayerState, d: Deed): void {
  const r = reputeOf(p);
  if (r.deeds.some((x) => x.id === d.id)) return;
  r.deeds.push(d);
  if (r.deeds.length > DEEDS_MAX()) r.deeds.splice(0, r.deeds.length - DEEDS_MAX());
}

/** How the people of a place see the player now (their worked-out view), or null if word of them hasn't reached it. */
export const viewAt = (p: Pick<PlayerState, "repute">, site: string): (Axes & { day: number }) | null => p.repute?.view[site] ?? null;

/** Roads between two places (breadth first), up to a limit; Infinity past it. */
export function roadsBetween(realm: Realm, a: string, b: string, limit = REACH()): number {
  if (a === b) return 0;
  let frontier = [a];
  const seen = new Set([a]);
  for (let d = 1; d <= limit; d++) {
    const next: string[] = [];
    for (const x of frontier)
      for (const y of realm.settlements[x]?.roads ?? []) {
        if (seen.has(y)) continue;
        if (y === b) return d;
        seen.add(y);
        next.push(y);
      }
    frontier = next;
  }
  return Infinity;
}

/** A view in words, like N7's (`describeReputation`), or null if unremarkable. */
export function axesWords(a: Axes | null | undefined): string | null {
  if (!a) return null;
  const parts: string[] = [];
  if (a.fear >= 20) parts.push("feared");
  if (a.trust <= -15) parts.push("not to be trusted");
  else if (a.trust >= 15) parts.push("trustworthy");
  if (a.respect >= 15) parts.push("capable");
  if (a.affection >= 15) parts.push("well liked");
  else if (a.affection <= -15) parts.push("disliked");
  return parts.length > 0 ? parts.join(", ") : null;
}

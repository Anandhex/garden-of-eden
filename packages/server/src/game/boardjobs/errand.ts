import type { JobRow } from "../../store/jobStore.js";
import type { WorldStore } from "../db.js";
import { unitFor, type Rng } from "../dice.js";
import type { ItemTier } from "../items.js";
import { post } from "../market/jobs.js";
import { tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { ERRAND_JOB } from "./model.js";
import { PAY_FLOOR } from "./rank.js";
import { packsNear } from "../realm/packIndex.js";
import { supplyErrandDone, supplyWants } from "../supply/errands.js";

/**
 * Errands: the small, low-grade work every place has, so a board is never only beasts, dungeons and disasters. A young adventurer
 * starts here, and a place with work on its board is where the guild takes on new hands (roles/adventurers.ts `musterDay`).
 *
 * - **Vermin** (G): rats in the stores. Cleared, the place keeps a little more of its food.
 * - **Haul** (G): hands to carry stone and timber for the place's works.
 * - **Patrol** (F, E with beasts close): a day walking the roads and fields round the place, seeing off thieves and wild things.
 * - **Firewood** (G, N105): posted only when the place's woodpiles are low in autumn or winter. Done, wood is added to its stores.
 * - **Mend** (G, N105): posted only when the place's pier, a boat or a cart is out of use. Done, the thing is put back.
 *
 * Each is posted now and then by a place that can pay its grade's least, stays up for a while, and comes down when nobody takes it.
 * A party does it with its strength; the player with a day's work and a check (boardjobs/player.ts `playerErrand`).
 */

export type ErrandWhat = "vermin" | "haul" | "patrol" | "firewood" | "mend";

export const ERRAND = {
  /** Chance a day a place posts each errand it hasn't got up. */
  chance: { vermin: 0.04, haul: 0.03, patrol: 0.03, firewood: 0.08, mend: 0.1 } as Record<ErrandWhat, number>,
  /** A patrol with beasts close is posted this much more often. */
  dangerChance: 0.03,
  /** Days an errand stays wanted. */
  lasts: 10,
  /** Days a taker has to do it. */
  deadline: 6,
  /** Share of the place's coffers it will pay for one. */
  purse: 0.02,
  /** A party's danger for each (against its strength, for its scoring and a patrol's outcome). */
  danger: { vermin: 2, haul: 3, patrol: 6, firewood: 2, mend: 3 } as Record<ErrandWhat, number>,
  /** A patrol with beasts close. */
  dangerPatrol: 12,
} as const;

export const ERRANDS: readonly ErrandWhat[] = ["vermin", "haul", "patrol", "firewood", "mend"];

/** Beasts close to the place (a pack of two or more near it). */
export const beastsNear = (realm: Realm, site: string): boolean => packsNear(realm, site).some((p) => p.count >= 2);

/** An errand's grade. */
export function errandTier(what: ErrandWhat, danger: boolean): ItemTier {
  return what === "patrol" ? (danger ? "E" : "F") : "G";
}

export function errandTitle(what: ErrandWhat, s: Pick<Settlement, "name">): string {
  if (what === "vermin") return `Clear the rats out of ${s.name}'s stores`;
  if (what === "haul") return `Carry stone and timber for ${s.name}'s works`;
  if (what === "firewood") return `Cut and carry firewood for ${s.name}'s cold hearths`;
  if (what === "mend") return `Help mend ${s.name}'s broken pier, boat or cart`;
  return `Walk the roads round ${s.name} and see off trouble`;
}

/** What an errand is (its target). */
export const errandWhat = (j: Pick<JobRow, "target">): ErrandWhat => (ERRANDS.includes(j.target as ErrandWhat) ? (j.target as ErrandWhat) : "haul");

/** A party's danger for an errand. */
export function errandDanger(realm: Realm, j: Pick<JobRow, "target" | "tier">): number {
  const what = errandWhat(j);
  return what === "patrol" && j.tier !== "F" ? ERRAND.dangerPatrol : ERRAND.danger[what];
}

/** Is an errand still wanted? */
export const errandWanted = (j: Pick<JobRow, "posted">, day: number): boolean => day <= j.posted + ERRAND.lasts;

/** Each place's errands for the day (the market's day). Returns the ids posted. */
export function postErrands(realm: Realm, store: WorldStore, day: number): string[] {
  const up = new Set(store.jobs.list((j) => j.kind === ERRAND_JOB && (j.status === "open" || j.status === "held")).map((j) => `${j.site}:${j.target}`));
  const out: string[] = [];
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    if (s.abandoned || s.fallen || s.way) continue;
    for (const what of ERRANDS) {
      if (up.has(`${s.id}:${what}`)) continue;
      if ((what === "firewood" || what === "mend") && !supplyWants(realm, s.id, what, day)) continue;
      const danger = what === "patrol" && beastsNear(realm, s.id);
      if (unitFor(realm.seed, "errand", s.id, what, day) >= ERRAND.chance[what] + (danger ? ERRAND.dangerChance : 0)) continue;
      const tier = errandTier(what, danger);
      const floor = PAY_FLOOR[tier];
      const reward = Math.min(Math.round(floor * 1.5), Math.floor(s.treasury * ERRAND.purse));
      if (reward < floor) continue;
      const id = `errand:${s.id}:${what}:${day}`;
      if (store.jobs.job(id)) continue;
      post(store, { id, site: s.id, kind: ERRAND_JOB, giver: `s:${s.id}`, title: errandTitle(what, s), target: what, tier, reward, day, deadline: ERRAND.deadline });
      out.push(id);
      tally(realm, "board_errands_posted");
    }
  }
  return out;
}

/** An errand done with this much strength (a party's power, the player's): what changes, and whether it came to anything. */
export function errandDone(realm: Realm, j: Pick<JobRow, "site" | "target" | "tier">, strength: number, rng: Rng): { ok: boolean; words: string } {
  const what = errandWhat(j);
  const s = realm.settlements[j.site];
  if (what === "patrol") {
    const danger = errandDanger(realm, j);
    if (rng() >= Math.max(0.5, strength / (strength + danger))) return { ok: false, words: "walked the roads and came back with nothing done" };
    tally(realm, "board_errands_done");
    return { ok: true, words: `walked the roads round ${s?.name ?? "the place"} and saw off what was there` };
  }
  if (what === "firewood" || what === "mend") {
    if (rng() >= 0.92) return { ok: false, words: what === "firewood" ? "came back from the woods with a few sticks" : "made a poor job of it, and it will have to be done again" };
    const done = supplyErrandDone(realm, j.site, what);
    tally(realm, "board_errands_done");
    return { ok: true, words: done ?? (what === "firewood" ? `cut and carried firewood for ${s?.name ?? "the place"}` : `helped mend what was broken at ${s?.name ?? "the place"}`) };
  }
  if (rng() >= 0.92) return { ok: false, words: what === "vermin" ? "chased rats all day and caught few" : "dropped half of it in the mud" };
  if (what === "vermin" && s) s.food = Math.min(100, s.food + 1);
  tally(realm, "board_errands_done");
  return { ok: true, words: what === "vermin" ? `cleared the rats out of ${s?.name ?? "the place"}'s stores` : `carried stone and timber for ${s?.name ?? "the place"}'s works` };
}

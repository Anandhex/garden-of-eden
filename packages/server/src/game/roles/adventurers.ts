import type { WorldStore } from "../db.js";
import { seededRng, unitFor } from "../dice.js";
import type { Tier } from "../life.js";
import { PARTY_KINDS } from "../boardjobs/model.js";
import { fromCrowd } from "../realm/crowd.js";
import { travelDays } from "../realm/generate.js";
import { tally } from "../realm/log.js";
import type { Realm, RealmFaction } from "../realm/types.js";
import { hallCap, rosterOf } from "./rosters.js";

/**
 * Adventurers by grade (N73 step 4). An adventurers' guild's warden watches its boards: a job that has sat unclaimed for days within a
 * party's reach of one of its halls is the sign the guild is short of hands, and the warden takes on one of the place's own people for
 * it (a sworn member first, then any adventurer, sellsword or hunter), who steps out of the crowd as a figure (`fromCrowd`: the same
 * person, with their row's grade) and forms parties with the rest (market/day.ts `formParties`). The guild's adventurers are held to its
 * halls' rosters (an adventurer and a tracker cap per hall by the place's size). A new guild fills up within its first season this way
 * instead of staying at its founders. A hall far below its roster (under a third full) takes on someone now and then even with no work
 * waiting, so a guild of a few founders grows into its halls; each hall takes on at most one a day.
 */
export const MUSTER = {
  /** Days a job must have waited unclaimed before it counts as work nobody takes. */
  waited: 2,
  /** Chance the warden finds someone on a day there is work waiting. */
  chance: 0.6,
  /** A hall under this share of its roster takes someone on with no work waiting, with this chance a day. */
  thin: 1 / 3,
  thinChance: 0.25,
} as const;

const PARTY_JOBS = (kind: string) => kind === "cull" || kind === "delve" || PARTY_KINDS.has(kind);

/** A guild's halls: its seat and branches, standing. */
export const hallsOf = (realm: Realm, f: RealmFaction): string[] => [f.seat, ...f.branches].filter((s): s is string => !!s && !!realm.settlements[s] && !realm.settlements[s]!.abandoned);

/** How many adventurers (and trackers) a guild's halls hold, together. */
export function guildCap(realm: Realm, f: RealmFaction): number {
  return hallsOf(realm, f).reduce((t, s) => t + rosterOf(f).reduce((a, r) => a + hallCap(realm, s, r), 0), 0);
}

/** Its adventurers and hunters who are figures, alive. */
export const guildHands = (realm: Realm, f: RealmFaction) => f.members.map((id) => realm.figures[id]).filter((x) => !!x && x.alive && (x.role === "adventurer" || x.role === "hunter"));

/** Jobs within two days of a hall that have waited unclaimed, by hall. */
export function waitingWork(realm: Realm, store: Pick<WorldStore, "jobs">, f: RealmFaction, day: number): Map<string, number> {
  const halls = hallsOf(realm, f);
  const out = new Map<string, number>();
  for (const j of store.jobs.list((x) => x.status === "open" && PARTY_JOBS(x.kind) && x.posted <= day - MUSTER.waited)) {
    const near = halls.map((h) => ({ h, d: travelDays(realm, h, j.site) })).filter((x) => x.d <= 2).sort((a, b) => a.d - b.d || a.h.localeCompare(b.h))[0];
    if (near) out.set(near.h, (out.get(near.h) ?? 0) + 1);
  }
  return out;
}

/**
 * The warden's day for every adventurers' guild: where work waits and the halls have room, take on one of the place's people. Returns
 * the new adventurers' ids.
 */
export function musterDay(realm: Realm, store: WorldStore, day: number): string[] {
  const out: string[] = [];
  for (const f of Object.values(realm.factions).sort((a, b) => a.id.localeCompare(b.id))) {
    if (f.dissolved !== undefined || f.kind !== "guild" || f.trade !== "adventurers" || f.charter) continue;
    const room = guildCap(realm, f) - guildHands(realm, f).length;
    if (room <= 0) continue;
    const work = waitingWork(realm, store, f, day);
    let took = 0;
    const hands = guildHands(realm, f);
    const halls = hallsOf(realm, f).map((h) => [h, work.get(h) ?? 0] as const);
    for (const [hall, n] of halls.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
      if (took >= room) break;
      // Short of hands: more work waiting than the hall's parties (four to a party) could take; or the hall is nearly empty.
      const here = hands.filter((h) => h!.home === hall).length;
      const parties = Math.ceil(here / 4);
      const cap = rosterOf(f).reduce((a, r) => a + hallCap(realm, hall, r), 0);
      const busy = n > parties && unitFor(realm.seed, "muster", f.id, hall, day) < MUSTER.chance;
      const thin = here < cap * MUSTER.thin && unitFor(realm.seed, "muster-thin", f.id, hall, day) < MUSTER.thinChance;
      if (!busy && !thin) continue;
      const rng = seededRng(Math.floor(unitFor(realm.seed, "muster-pick", f.id, hall, day) * 2 ** 31));
      const role = rng() < 0.25 ? "hunter" : "adventurer";
      const tier: Tier = (["G", "F", "F", "E"] as Tier[])[Math.floor(rng() * 4)]!;
      const a = fromCrowd(realm, rng, { role, home: hall, tier, age: 18 + Math.floor(rng() * 15), faction: f.id, superior: f.leader }, day, {
        site: hall,
        jobs: role === "hunter" ? ["hunter", "adventurer"] : ["adventurer", "sellsword", "hunter"],
        why: busy ? `was taken on by ${f.name}: there was work on the board nobody took` : `was taken on by ${f.name}, whose hall was short of hands`,
        ref: `muster:${f.id}:${hall}:${day}`,
        only: (r) => r.faction === f.id || r.faction === null,
      });
      if (!a) continue;
      took++;
      out.push(a.id);
    }
    if (took > 0) tally(realm, "adventurers_mustered", took);
  }
  return out;
}

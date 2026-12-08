import type { DistrictKind } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { peekEpidemics } from "../epidemic/model.js";
import { tally } from "../realm/log.js";
import type { Realm, RealmFaction } from "../realm/types.js";
import { needsBy, setPosts } from "./posts.js";
import { roleFor } from "./rosters.js";

/**
 * Healers' rounds (N73 step 6). A healers' guild's healers and nurses in a hall each keep a district (game/roles/posts.ts), the poor end,
 * the slums and the docks first, where the sick are most; when a sickness is in the place (N61), the rough quarters need them twice over
 * and the guild nurses the sick: the outbreak's deaths fall to the nursed share (epidemic/model.ts `NURSED.plain`) while any of them is on
 * their rounds.
 */
export const ROUNDS_NEED: Partial<Record<DistrictKind, number>> = { poor_end: 3, slums: 3, docks: 2, temple_close: 2, market: 1, street: 1, high_street: 1, green: 1, craft: 1, gate: 1, farmsteads: 1, foreign: 1 };
const ROUGH: ReadonlySet<DistrictKind> = new Set(["slums", "poor_end", "docks"]);

/** The guilds of a trade with a hall at this place. */
export const hallsHere = (realm: Realm, site: string, trade: string): RealmFaction[] =>
  Object.values(realm.factions)
    .filter((f) => f.dissolved === undefined && (f.kind === "guild" || f.kind === "association") && f.trade === trade && (f.seat === site || f.branches.includes(site)))
    .sort((a, b) => a.id.localeCompare(b.id));

/** A guild's sworn townsfolk at a place in one of these roles, at home and able. */
export const sworn = (fac: RealmFaction, rows: readonly PersonRow[], roles: readonly string[]): PersonRow[] =>
  rows.filter((r) => r.faction === fac.id && r.death === null && !r.away && !r.captive && r.persona === null && roles.includes(roleFor(fac, r.job)?.id ?? ""));

/** The healers' day at a place: rounds set, and the sick nursed. Returns how many had their district changed. */
export function roundsDay(realm: Realm, store: WorldStore, site: string, day: number, rows: readonly PersonRow[]): number {
  const halls = hallsHere(realm, site, "healers");
  if (halls.length === 0) return 0;
  const sick = (peekEpidemics(realm)?.outbreaks ?? []).filter((o) => o.site === site && o.ended === undefined);
  let changed = 0;
  for (const fac of halls) {
    const healers = sworn(fac, rows, ["healer", "nurse"]);
    if (healers.length === 0) continue;
    const needs = needsBy(realm, site, ROUNDS_NEED, (d) => (sick.length > 0 && ROUGH.has(d.kind) ? ROUNDS_NEED[d.kind]! : 0));
    changed += setPosts(realm, store, site, day, `rounds:${fac.id}`, healers, needs).length;
    for (const o of sick) {
      if (o.nursed && o.nursed.until > day) continue;
      o.nursed = { until: day + 1, herbs: false, by: `f:${fac.id}` };
      tally(realm, "outbreaks_nursed");
    }
  }
  if (changed > 0) tally(realm, "rounds_set", changed);
  return changed;
}

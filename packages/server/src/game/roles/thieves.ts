import type { DistrictKind } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { denOf } from "../thieves/guilds.js";
import { needsBy, setPosts } from "./posts.js";
import { roleFor } from "./rosters.js";
import { beatOf, placeDistricts } from "./watch.js";

/**
 * Thieves' beats (N73 step 6). A den's people work named streets as the watch keeps them: cutpurses and the master thief the crowds (the
 * market, the high street, the gate, the docks), footpads the dark lanes (the slums, the poor end, the docks, the back streets), each kept
 * a week (game/roles/posts.ts). The den's lookouts stand where its thieves work, watching the watch: a theft on a street with a lookout is
 * seen less (thieves/crime.ts `LOOKOUT_COVER`), and a lookout steals nothing. The fence and the guildmaster keep the cellar.
 */
export const CROWDS: Partial<Record<DistrictKind, number>> = { market: 3, high_street: 2, gate: 2, docks: 2, foreign: 1, street: 1, temple_close: 1, green: 1 };
export const DARK_LANES: Partial<Record<DistrictKind, number>> = { slums: 3, poor_end: 3, docks: 2, street: 2, craft: 1 };

/** Is this den member a lookout (the roster's lookout role)? */
export const isLookout = (realm: Realm, r: Pick<PersonRow, "faction" | "job">): boolean => {
  const fac = r.faction ? realm.factions[r.faction] : undefined;
  return !!fac && fac.trade === "thieves" && roleFor(fac, r.job)?.id === "lookout";
};

/** The den's day of posts at a place. Returns how many had their street changed. */
export function thievesDay(realm: Realm, store: WorldStore, site: string, day: number, rows: readonly PersonRow[]): number {
  const den = denOf(store, site);
  if (!den || den.ended !== null) return 0;
  const guild = realm.factions[den.data.guild];
  if (!guild || guild.dissolved !== undefined) return 0;
  const members = rows.filter((r) => r.faction === guild.id && r.death === null && !r.away && !r.captive && r.persona === null);
  const rank = (r: PersonRow) => den.data.ranks[r.id] ?? "footpad";
  const lookouts = members.filter((r) => isLookout(realm, r) && rank(r) !== "fence" && rank(r) !== "guildmaster");
  const working = members.filter((r) => !lookouts.includes(r) && rank(r) !== "fence" && rank(r) !== "guildmaster");
  const crowd = working.filter((r) => rank(r) === "cutpurse" || rank(r) === "master thief");
  const lanes = working.filter((r) => !crowd.includes(r));
  let changed = setPosts(realm, store, site, day, `cutpurses:${guild.id}`, crowd, needsBy(realm, site, CROWDS)).length;
  changed += setPosts(realm, store, site, day, `footpads:${guild.id}`, lanes, needsBy(realm, site, DARK_LANES)).length;
  // Lookouts go where the den's thieves are, the busiest street first.
  const where = new Map<string, number>();
  for (const r of working) {
    const b = beatOf(r);
    if (b) where.set(b, (where.get(b) ?? 0) + 1);
  }
  const districts = placeDistricts(realm, site);
  const spots = [...where]
    .map(([id, n]) => ({ d: districts.find((x) => x.id === id)!, need: n }))
    .filter((x) => !!x.d)
    .sort((a, b) => b.need - a.need || a.d.id.localeCompare(b.d.id));
  changed += setPosts(realm, store, site, day, `lookouts:${guild.id}`, lookouts, spots).length;
  if (changed > 0) tally(realm, "thieves_posted", changed);
  return changed;
}

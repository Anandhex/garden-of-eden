import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { hallsHere } from "./rounds.js";
import { hallCap, roleFor } from "./rosters.js";

/**
 * Smiths and their apprentices (N73 step 6). A smiths' guild does not recruit apprentices: an apprentice (ambition/day.ts, a youngster
 * bound to a master, `master_id`) is sworn to the guild with their master, while the hall has room for apprentices, the masters with the
 * most renown placing theirs first. An apprentice whose master is not of the guild (or who has none now) is not of it either. When their
 * years are served they become smiths themselves (ambition/day.ts), and sit in the guild as a master if the hall has room.
 */
export function apprenticesDay(realm: Realm, store: WorldStore, site: string, rows: readonly PersonRow[]): number {
  let moved = 0;
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const fac of hallsHere(realm, site, "smiths")) {
    const role = roleFor(fac, "apprentice");
    if (!role) continue;
    const cap = hallCap(realm, site, role, rows.filter((r) => r.death === null).length);
    const masterOf = (r: PersonRow) => (r.master_id ? byId.get(r.master_id) : undefined);
    const ofGuild = (m: PersonRow | undefined) => !!m && m.faction === fac.id && m.death === null && roleFor(fac, m.job)?.id === "master";
    const apprentices = rows.filter((r) => r.job === "apprentice" && r.death === null && r.persona === null && ofGuild(masterOf(r)));
    const order = apprentices.sort((a, b) => (masterOf(b)!.renown ?? 0) - (masterOf(a)!.renown ?? 0) || (a.id < b.id ? -1 : 1));
    const keep = new Set(order.slice(0, cap).map((r) => r.id));
    for (const r of rows) {
      if (r.job !== "apprentice" || r.death !== null) continue;
      if (keep.has(r.id) && r.faction !== fac.id && !r.faction) {
        store.people.update(r.id, { faction: fac.id });
        r.faction = fac.id;
        moved++;
      } else if (!keep.has(r.id) && r.faction === fac.id) {
        store.people.update(r.id, { faction: null });
        r.faction = null;
        moved++;
      }
    }
  }
  if (moved > 0) tally(realm, "apprentices_sworn", moved);
  return moved;
}

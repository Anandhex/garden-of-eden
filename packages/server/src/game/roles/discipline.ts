import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { postDay } from "./posts.js";
import { hasRoster } from "./rosters.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Guild discipline (N73 step 7). Once a week a guild with a roster looks over the townsfolk it has sworn at a hall in this place: a member
 * whose name has gone bad (renown at `WARN_AT` or below: crimes and scandals are what make it) is warned; one at `PUT_OUT_AT` or below is
 * put out, back to the streets, their name a little lower for it. A thieves' guild keeps no such rule. Rows hold no purse, so there is no
 * fine: the warning is the first step and the expulsion the second (adventurers sentenced for crimes are put out by game/boardjobs/expel.ts).
 */
export const WARN_AT = knob("roles.warn_at", -15, [-60, 0], "Guild discipline (N73 step 7). Once a week a guild with a roster looks over the townsfolk it has sworn at a hall in this place: a member whose name has gone bad (renown at `WARN_AT` or below: crimes and scandals are what make it) is...", { int: true });
export const PUT_OUT_AT = knob("roles.put_out_at", -30, [-120, 0], "PUT_OUT_AT in game/roles/discipline.ts", { int: true });

export function disciplineDay(realm: Realm, store: WorldStore, site: string, day: number, rows: readonly PersonRow[]): void {
  if (!postDay(realm, site, "discipline", day)) return;
  for (const r of rows) {
    if (!r.faction || r.death !== null || (r.renown ?? 0) > WARN_AT()) continue;
    const fac = realm.factions[r.faction];
    if (!fac || fac.dissolved !== undefined || fac.trade === "thieves" || !hasRoster(fac)) continue;
    const out = (r.renown ?? 0) <= PUT_OUT_AT();
    if (out) {
      store.people.update(r.id, { faction: null, renown: Math.max(-100, (r.renown ?? 0) - 3) });
      r.faction = null;
    }
    recordLifeEvent(realm, store, { kind: out ? "guild-expelled" : "guild-warned", actor: r.id, site, day, key: `discipline:${r.id}`, details: out ? `${r.name} was put out of ${fac.name} for their bad name` : `${r.name} was warned by ${fac.name} to mend their name`, importance: out ? 3 : 2, why: "a member's name had gone bad" });
    tally(realm, out ? "guild_expelled" : "guild_warned");
  }
}

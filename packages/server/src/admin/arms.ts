import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { madeWeapons } from "../catalog/weapons.js";
import { FINISH_WORDS } from "../game/arms/design.js";
import { armsOf } from "../game/arms/state.js";

/** Weapon types smiths have invented (N130) on the admin page's Society card: each with its maker, what it is, who can make it and how many are about. */
type Row = [string, string, string?];

export function armsSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Weapon types smiths invented (N130)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  const kinds = madeWeapons().sort((a, b) => b.born - a.born || (a.id < b.id ? -1 : 1));
  if (kinds.length === 0) return [{ title, unavailable: config.society.arms ? "no smith has invented one yet" : "ARMS=off, and the player has invented none" }];
  const known = Object.entries(armsOf(realm).known);
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const stats = realm.stats;
  const rows: Row[] = [["Counts", `${kinds.length} types; townsfolk invented ${stats.arms_invented ?? 0}, copied ${stats.arms_copied ?? 0}, bought ${stats.arms_sold ?? 0}`]];
  for (const w of kinds.slice(0, 20)) {
    const at = known.filter(([, k]) => k[w.id] !== undefined).map(([s]) => place(s));
    const about = ctx.store?.notables.list((r) => r.base === w.name && r.lost === null).length ?? 0;
    rows.push([w.name, `a ${w.base} of ${w.material} by ${w.by.name}, day ${w.born}: ${FINISH_WORDS[w.finish]}, 1d${w.die}, usually ${w.tier}, ${w.durability} blows, ${w.value} copper; made in ${at.join(", ") || "no place"}; townsfolk hold ${about}`, w.from.place ? `place:${w.from.place}` : undefined]);
  }
  return [{ title, rows }];
}

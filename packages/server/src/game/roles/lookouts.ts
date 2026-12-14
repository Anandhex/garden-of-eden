import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { streamFor } from "../dice.js";
import { tally } from "../realm/log.js";
import { ageOn } from "../realm/who.js";
import type { Realm } from "../realm/types.js";
import { hire, type HireData } from "./hire.js";
import { postDay } from "./posts.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Gangs' lookouts (N73 step 6). A gang camped by a place pays a few of its people (beggars, porters, labourers sworn to nobody) to
 * watch the gate and the road for a week at a time and run word to the camp: who sets out, how many, how armed. A hire (game/roles/
 * hire.ts, role `lookout`), paid from the gang's purse while it has one; while they watch, the gang springs on travellers near the place
 * more often (realm/travel.ts `LOOKOUT_SPRING`). The gang's `lookouts` keep the last day they watch, for the road, which has no store.
 */
export const LOOKOUT_DAYS = knob("roles.lookout_days", 7, [0, 28], "Gangs' lookouts (N73 step 6). A gang camped by a place pays a few of its people (beggars, porters, labourers sworn to nobody) to watch the gate and the road for a week at a time and run word to the camp: who sets out, how many, how...", { int: true });
const LOOKOUT_JOBS: ReadonlySet<string> = new Set(["beggar", "porter", "labourer"]);

/** The gangs' day at a place: lookouts taken on, weekly. Returns those taken on. */
export function lookoutsDay(realm: Realm, store: WorldStore, site: string, day: number, rows: readonly PersonRow[]): PersonRow[] {
  const out: PersonRow[] = [];
  const gangs = Object.values(realm.factions)
    .filter((f) => f.kind === "gang" && f.dissolved === undefined && f.seat === site && f.members.some((m) => realm.figures[m]?.alive))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (gangs.length === 0) return out;
  const open = store.records.openAt<HireData>("hire", site, (h) => h.data.until >= day);
  const busy = new Set(open.map((h) => h.a));
  for (const g of gangs) {
    // Lookouts still on: the road knows.
    const on = open.filter((h) => h.data.role === "lookout" && h.data.inst === `f:${g.id}`);
    if (on.length > 0) {
      (g.lookouts ??= {})[site] = Math.max(...on.map((h) => h.data.until));
      continue;
    }
    if (!postDay(realm, site, `lookouts:${g.id}`, day)) continue;
    const chief = realm.figures[g.leader ?? ""] ?? realm.figures[g.members.find((m) => realm.figures[m]?.alive) ?? ""];
    if (!chief) continue;
    const n = ["town", "city", "capital"].includes(realm.settlements[site]?.kind ?? "") ? 2 : 1;
    if ((g.wealth ?? 0) < 2 * LOOKOUT_DAYS() * n) continue;
    const pool = rows.filter((r) => LOOKOUT_JOBS.has(r.job) && r.death === null && !r.away && !r.captive && r.persona === null && !r.faction && !busy.has(r.id) && ageOn(r, day) >= 12 && ageOn(r, day) <= 60);
    const taken = hire(realm, store, { employer: { id: chief.id, name: chief.name } as PersonRow, inst: `f:${g.id}`, role: "lookout", pool, n, days: LOOKOUT_DAYS(), day, why: `watching the road for ${g.name}`, rng: streamFor(realm.seed, "gang-lookouts", g.id, day), site });
    if (taken.length === 0) continue;
    for (const t of taken) busy.add(t.id);
    (g.lookouts ??= {})[site] = day + LOOKOUT_DAYS();
    out.push(...taken);
  }
  if (out.length > 0) tally(realm, "lookouts_hired", out.length);
  return out;
}

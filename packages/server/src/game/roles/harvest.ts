import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor } from "../dice.js";
import { ageOn } from "../realm/who.js";
import type { Realm } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { HAND_WAGE, hire, type HireData } from "./hire.js";
import { hallsHere, sworn } from "./rounds.js";

/**
 * Harvest hands (N73 step 6). In autumn each farmer of a farmers' association takes on a hand or two for the reaping (a labourer, a
 * porter, a washer, a beggar of the place who is sworn to nobody and not hired already), for a few days at a time, the association
 * paying their wages from its coffer while it can. A hand works in the fields with their employer's household (farm/day.ts: they join
 * its crew), so the ripe plots are reaped sooner and less rots where it stands. Hands are employees, not members (game/roles/hire.ts).
 */
export const HARVEST = {
  /** Days a hand is taken on for. */
  days: 6,
  /** Chance a farmer with no hand takes one on, on an autumn day. */
  chance: 0.3,
} as const;

const HAND_JOBS: ReadonlySet<string> = new Set(["labourer", "porter", "washer", "beggar"]);

/** Hands hired for the harvest now by any of these employers: the rows. */
export function harvestHands(store: Pick<WorldStore, "records" | "people">, site: string, day: number, employers: ReadonlySet<string>): PersonRow[] {
  if (employers.size === 0) return [];
  return store.records
    .openAt<HireData>("hire", site, (h) => h.data.role === "harvest hand" && h.data.until >= day && employers.has(h.b ?? ""))
    .map((h) => store.people.get(h.a!) as PersonRow | undefined)
    .filter((r): r is PersonRow => !!r && r.death === null && !r.away);
}

/** The farmers' day of hiring at a place, in autumn. Returns the hands taken on. */
export function harvestDay(realm: Realm, store: WorldStore, site: string, day: number, rows: readonly PersonRow[]): PersonRow[] {
  if (seasonOf(day) !== "autumn") return [];
  const halls = hallsHere(realm, site, "farmers");
  if (halls.length === 0) return [];
  const open = store.records.openAt<HireData>("hire", site, (h) => h.data.until >= day);
  const busy = new Set(open.map((h) => h.a));
  const hiring = new Set(open.filter((h) => h.data.role === "harvest hand").map((h) => h.b));
  const big = ["town", "city", "capital"].includes(realm.settlements[site]?.kind ?? "");
  const out: PersonRow[] = [];
  for (const fac of halls) {
    // The wages are paid in the realm's next morning (hire.ts `payHires`): what this place's farmers have taken on today is counted here.
    let left = fac.wealth ?? 0;
    for (const farmer of sworn(fac, rows, ["farmer"]).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (hiring.has(farmer.id) || unitFor(realm.seed, "harvest-hire", farmer.id, day) >= HARVEST.chance) continue;
      const n = big ? 2 : 1;
      if (left < HAND_WAGE() * HARVEST.days * n) break;
      const pool = rows.filter((r) => HAND_JOBS.has(r.job) && r.death === null && !r.away && !r.captive && r.persona === null && !r.faction && !busy.has(r.id) && ageOn(r, day) >= 14 && ageOn(r, day) <= 60);
      const taken = hire(realm, store, { employer: farmer, inst: `f:${fac.id}`, role: "harvest hand", pool, n, days: HARVEST.days, day, why: `the harvest, for ${fac.name}`, rng: streamFor(realm.seed, "harvest-hands", farmer.id, day), site });
      for (const t of taken) busy.add(t.id);
      left -= HAND_WAGE() * HARVEST.days * taken.length;
      out.push(...taken);
    }
  }
  return out;
}

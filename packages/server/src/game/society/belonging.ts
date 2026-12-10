import type { WorldStore } from "../db.js";
import { ageFrom } from "../people/rules.js";
import type { Realm } from "../realm/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { speciesOf } from "../../world/species.js";
import { peekExplore } from "../explore/model.js";

/**
 * Who belongs (the user's ask of 2026-12-10: most working townsfolk should be sworn to a trade body, and expeditions should go out
 * regularly): the share of working adults in a trade body (a guild or association), by size of place, and expeditions a year. Read by
 * the balance script (scripts/sim-belong.ts), the bounds and tests.
 */

/** The jobs a trade body takes: working hands, crafts, trade, the land and the road (not the court, the clergy, the watch or servants). */
export const TRADE_BODY_JOBS: ReadonlySet<string> = new Set([
  "farmer", "labourer", "porter", "washer", "weaver", "carpenter", "cobbler", "tailor", "potter", "smith", "apprentice", "baker", "stallholder",
  "merchant", "innkeeper", "server", "courier", "miner", "hunter", "herbalist", "fisher", "adventurer", "sellsword", "beggar",
]);

export interface BelongingShare {
  /** Working adults in towns, cities and capitals, and the share sworn to a guild or association. */
  towns: { working: number; share: number };
  villages: { working: number; share: number };
  /** Share by job, in towns (jobs with 5 or more). */
  byJob: Record<string, number>;
}

/** `sites`: only these places (a slice run, where only the slice lives). */
export function belongingShare(realm: Realm, store: WorldStore, day = realm.day, sites?: ReadonlySet<string>): BelongingShare {
  const tally = { towns: [0, 0], villages: [0, 0] };
  const jobs: Record<string, [number, number]> = {};
  for (const s of Object.values(realm.settlements)) {
    if (s.abandoned || s.fallen || (sites && !sites.has(s.id)) || store.people.count(s.id) === 0) continue;
    const big = s.kind === "town" || s.kind === "city" || s.kind === "capital";
    for (const r of store.people.loadSite(s.id, "full") as PersonRow[]) {
      if (r.death !== null || !TRADE_BODY_JOBS.has(r.job) || ageFrom(r.born_day, day) < speciesOf(r.species).adultAge) continue;
      const fac = r.faction ? realm.factions[r.faction] : undefined;
      const sworn = !!fac && fac.dissolved === undefined && (fac.kind === "guild" || fac.kind === "association") ? 1 : 0;
      const t = big ? tally.towns : tally.villages;
      t[0]! += 1;
      t[1]! += sworn;
      if (big) {
        const j = (jobs[r.job] ??= [0, 0]);
        j[0] += 1;
        j[1] += sworn;
      }
    }
  }
  const share = (t: number[]) => ({ working: t[0]!, share: t[0] ? Math.round((t[1]! / t[0]!) * 1000) / 1000 : 0 });
  return { towns: share(tally.towns), villages: share(tally.villages), byJob: Object.fromEntries(Object.entries(jobs).filter(([, v]) => v[0] >= 5).map(([k, v]) => [k, Math.round((v[1] / v[0]) * 100) / 100])) };
}

/** Expeditions set out a year, by who went (from the realm's tallies, which outlive the pruned list). */
export function expeditionsPerYear(realm: Realm, years: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const why of ["prospectors", "hunters", "adventurers", "venturers"]) out[why] = Math.round(((realm.stats[`expeditions_${why}`] ?? 0) / years) * 10) / 10;
  out.all = Math.round(((realm.stats.expeditions ?? 0) / years) * 10) / 10;
  out.finds = Math.round(((realm.stats.finds ?? 0) / years) * 10) / 10;
  out.listed = peekExplore(realm)?.expeditions.length ?? 0;
  return out;
}

import { parseAway } from "../../store/peopleStore.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm } from "../realm/types.js";
import { peekArmies, type SoldierData } from "../war/armies.js";
import { seasonDays, seasonOf } from "../weather.js";
import { count, LIFE, lifePart, note } from "./state.js";

/**
 * The campaigning season (W2), N93. In autumn the levies go home to bring the harvest in: each serving levy of a place is discharged for
 * the harvest on the place's weekday, unless their army sits in a siege, which keeps them. No new levy is raised in autumn (war/armies.ts
 * asks `harvestHold`), and in spring those who went home are owed again, so the muster calls them back. A levy kept in the field through
 * the harvest costs the home place food (the hands missing at the reaping) and turns their families against the crown that kept them.
 */
export { harvestHold } from "./state.js";

export function seasonWeek(realm: Realm, store: WorldStore, site: string, rows: readonly PersonRow[], day: number): void {
  if (!config.society.campaignSeason || !config.society.armies) return;
  const season = seasonOf(day);
  const l = lifePart(realm) as ReturnType<typeof lifePart> & { harvestHome?: Record<string, Record<string, number>> };
  const owed = (l.harvestHome ??= {});
  const armies = peekArmies(realm);
  if (season === "spring") {
    // The muster calls back those who went home for the harvest.
    for (const a of armies) {
      const n = owed[a.id]?.[site];
      if (!n) continue;
      if (a.status !== "disbanded") a.raised[site] = Math.max(0, (a.raised[site] ?? 0) - n);
      delete owed[a.id]![site];
      if (Object.keys(owed[a.id]!).length === 0) delete owed[a.id];
    }
    return;
  }
  if (season !== "autumn") return;
  const s = realm.settlements[site];
  if (!s) return;
  let kept = 0;
  let levied = 0;
  for (const sol of store.records.openAt<SoldierData>("soldier", site, (x) => x.data.status === "serving" && x.data.how === "levy")) {
    const army = armies.find((a) => a.id === sol.data.army);
    // Only those who have served a season go home for it (a levy raised this autumn stays).
    if (!army || army.status === "disbanded" || !sol.a || day - sol.data.joined < seasonDays()) continue;
    levied++;
    const r = store.people.get(sol.a);
    if (!r || r.death !== null) continue;
    if (army.camp?.siege) {
      kept++;
      // Their family blames the crown that kept them from the reaping.
      const k = army.party.startsWith("k:") ? realm.kingdoms[army.party.slice(2)] : undefined;
      const fam = r.spouse ?? r.mother ?? r.father;
      if (k?.ruler && fam) addGrievance(store, { who: fam, against: k.ruler, cause: `kept-past-harvest:${r.id}:${army.war}`, weight: 0.15, day });
      continue;
    }
    store.records.end(sol.id, day, "discharged", { status: "discharged", harvest: true });
    store.careers.endJob(r.id, `soldier:${sol.data.rank}`, day);
    // Away with the army comes to an end; one already on the road (a journey of their own) is left to arrive.
    if (parseAway(r.away)?.purpose === "war") store.people.update(r.id, { away: null });
    ((owed[army.id] ??= {})[site] = (owed[army.id]![site] ?? 0) + 1);
    recordLifeEvent(realm, store, { kind: "home-for-harvest", actor: r.id, site, day, key: `harvest:${r.id}:${army.war}:${day}`, details: `${r.name} walked home from the levy to bring the harvest in`, importance: 2 });
    count(realm, "levies-home-for-harvest");
  }
  if (kept > 0) {
    const tenths = Math.min(10, Math.ceil((10 * kept) / Math.max(1, levied + rows.length / 20)));
    const loss = Math.min(8, LIFE.harvestFoodPerTenth * 7 * tenths);
    s.food = Math.max(0, s.food - loss);
    count(realm, "levies-kept-past-harvest", kept);
    note(realm, day, site, `${kept} of ${s.name}'s levies kept in the field through the harvest (food -${loss.toFixed(1)})`);
  }
}

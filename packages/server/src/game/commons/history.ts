import { config } from "../../config.js";
import { sickPlaces } from "../epidemic/model.js";
import type { Realm } from "../realm/types.js";
import { COM, commonsPart, type MapYear } from "./state.js";

/**
 * A6 the realm over time (N104), the realm's week: on the first week of each year the realm map as it stands is kept (every place's
 * crown and people, whether it was lost or overrun, the wars between crowns, the places sick, the roads), at most `commons.history` years.
 * The admin realm map replays them with a time slider. Cheap: one pass over the settlements a year.
 */
export function historyRealmWeek(realm: Realm, day: number): void {
  const year = Math.floor((day - 1) / config.daysPerYear) + 1;
  const st = commonsPart(realm);
  if (st.history.length > 0 && st.history[st.history.length - 1]!.year >= year) return;
  const wars: Array<[string, string]> = [];
  for (const w of realm.wars) {
    if (w.end !== undefined) continue;
    const a = w.attackers.find((x) => x.startsWith("k:"));
    const b = w.defenders.find((x) => x.startsWith("k:"));
    if (a && b) wars.push([a.slice(2), b.slice(2)]);
  }
  const roads = new Set<string>();
  for (const s of Object.values(realm.settlements)) for (const r of s.roads) roads.add(s.id < r ? `${s.id}|${r}` : `${r}|${s.id}`);
  const y: MapYear = {
    day,
    year,
    places: Object.values(realm.settlements)
      .filter((s) => !s.way)
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((s) => ({ id: s.id, k: s.kingdom ?? null, pop: s.population, ...(s.abandoned ? { lost: 1 as const } : {}), ...(s.fallen ? { fallen: 1 as const } : {}) })),
    wars,
    plagues: sickPlaces(realm),
    roads: roads.size,
  };
  st.history.push(y);
  const max = COM.history();
  if (st.history.length > max) st.history.splice(0, st.history.length - max);
}

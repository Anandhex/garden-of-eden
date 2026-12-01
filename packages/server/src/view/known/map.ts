import type { RealmView } from "@garden-of-eden/shared";
import type { PlayerState } from "../../npc/types.js";
import { placeKnown } from "../../game/known/model.js";

/**
 * The player's realm map (N65 decision 5): only the places they have been to (as they saw them on their last visit) or heard of (a dot
 * and a name, numbers blank), the roads between them, and the dungeons by them. Built over the realm's view, which it filters; the admin's
 * map is the whole realm.
 */
export function knownRealmView(view: RealmView, p: Pick<PlayerState, "places" | "site">): RealmView {
  const known = new Map<string, "visited" | "heard">();
  // Anyone where the player stands can name the places a road away, even on their first morning.
  const near = new Set(view.settlements.find((s) => s.here)?.roads ?? []);
  for (const s of view.settlements) {
    const k = s.here ? "visited" : (placeKnown(p, s.id) ?? (near.has(s.id) ? "heard" : null));
    if (k) known.set(s.id, k);
  }
  const settlements = view.settlements
    .filter((s) => known.has(s.id))
    .map((s) => {
      const k = known.get(s.id)!;
      const roads = s.roads.filter((r) => known.has(r));
      if (s.here) return { ...s, roads, known: "visited" as const };
      if (k === "heard") return { ...s, roads, known: k, population: 0, prosperity: 0, food: 0, treasury: 0, leader: null, buildings: {}, project: null, atWar: false, raided: false, arrears: 0, taxRate: 0, liege: null };
      // Been there: as they saw it last.
      const seen = p.places?.[s.id]?.seen;
      return { ...s, roads, known: k, ...(seen ? { population: seen.population, leader: seen.head, prosperity: seen.prosperity ?? s.prosperity, food: seen.stores ?? s.food, treasury: seen.treasury ?? s.treasury } : {}) };
    });
  return { ...view, settlements, dungeons: view.dungeons.filter((d) => [...known.keys()].some((id) => view.settlements.find((s) => s.id === id)?.name === d.near)) };
}

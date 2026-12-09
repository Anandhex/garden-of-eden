import type { RealmView } from "@garden-of-eden/shared";
import type { PlayerState } from "../../npc/types.js";
import { placeKnown } from "../../game/known/model.js";

/**
 * The player's realm map (N65 decision 5): only the places they have been to (as they saw them on their last visit) or heard of (a dot
 * and a name, numbers blank), the roads between them, and the dungeons by them. Borders and wars are **as last heard**: a place's crown
 * and whether it is at war are what the player saw there or was last told (`asOf` dates it), and the wars listed are the ones word of
 * has reached them, still running until word of the peace arrives. News is only what they heard; beasts and notables only near or
 * named in what they know. Built over the realm's view, which it filters; the admin's map is the whole realm.
 */
export function knownRealmView(view: RealmView, p: Pick<PlayerState, "places" | "site" | "people" | "warsHeard">): RealmView {
  const known = new Map<string, "visited" | "heard">();
  // Anyone where the player stands can name the places a road away, even on their first morning.
  const near = new Set(view.settlements.find((s) => s.here)?.roads ?? []);
  for (const s of view.settlements) {
    // A place founded in play is on the map only once heard of or visited, however near (N63).
    const k = s.here ? "visited" : (placeKnown(p, s.id) ?? (near.has(s.id) && !s.founded ? "heard" : null));
    if (k) known.set(s.id, k);
  }
  const settlements = view.settlements
    .filter((s) => known.has(s.id))
    .map((s) => {
      const k = known.get(s.id)!;
      const roads = s.roads.filter((r) => known.has(r));
      if (s.here) return { ...s, roads, known: "visited" as const, asOf: view.day };
      const note = p.places?.[s.id];
      const seen = note?.seen;
      const told = note?.told;
      // The newer of what they saw and what they were told decides the crown and the war.
      const fromTold = !!told && (!seen || told.day >= seen.day);
      const kingdom = fromTold && told!.kingdom !== undefined ? told!.kingdom : seen && seen.kingdomId !== undefined ? seen.kingdomId : (told?.kingdom ?? null);
      const war = fromTold && told!.war !== undefined ? told!.war : (seen?.atWar ?? told?.war ?? false);
      const asOf = Math.max(seen?.day ?? -Infinity, told?.day ?? -Infinity);
      const border = { kingdom, atWar: war, ...(Number.isFinite(asOf) ? { asOf } : {}) };
      if (k === "heard") return { ...s, roads, known: k, population: 0, prosperity: 0, food: 0, treasury: 0, leader: null, buildings: {}, project: null, raided: false, arrears: 0, taxRate: 0, liege: null, ...border };
      // Been there: as they saw it last.
      return { ...s, roads, known: k, ...(seen ? { population: seen.population, leader: seen.head, prosperity: seen.prosperity ?? s.prosperity, food: seen.stores ?? s.food, treasury: seen.treasury ?? s.treasury } : {}), ...border };
    });
  const knownNames = new Set(settlements.map((s) => s.name));
  const heardWars = p.warsHeard ?? {};
  const wars = view.wars
    .filter((w) => w.id !== undefined && heardWars[w.id])
    .map((w) => {
      const h = heardWars[w.id!]!;
      // Over only once word of the peace has come; the score and battles are not theirs to know.
      return { ...w, score: 0, battles: 0, end: h.ended ?? null, outcome: h.ended !== undefined ? w.outcome : null };
    });
  const people = Object.values(p.people ?? {}).map((x) => x.name);
  return {
    ...view,
    settlements,
    wars,
    news: view.news.filter((n) => n.heard),
    packs: view.packs.filter((pk) => knownNames.has(pk.near)),
    notables: view.notables.filter((f) => people.some((n) => f.name === n || f.name.endsWith(` ${n}`))),
    // Dungeon mouths found in play are shown once the player has heard of them (N63).
    dungeons: view.dungeons.filter((d) => knownNames.has(d.near) && (d.found === undefined || heardMouth(p, view, d))),
  };
}

function heardMouth(p: Pick<PlayerState, "places">, view: RealmView, d: RealmView["dungeons"][number]): boolean {
  const near = view.settlements.find((s) => s.name === d.near);
  return !!near && !!p.places?.[near.id]?.dungeons?.includes(d.id);
}

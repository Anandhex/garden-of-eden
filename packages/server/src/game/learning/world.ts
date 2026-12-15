import type { PlayerState } from "../../npc/types.js";
import { playerLearns } from "../playerKnowledge.js";
import { peekEstates } from "../estates/state.js";
import { journeysOf } from "../road/journeys.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, hhOf, neighbours, type LeCtx } from "./ctx.js";
import { count, LEARN, leUnit, note, peekLearning } from "./state.js";

/** The ref a place has in what the player knows (R8: a map read). */
export const placeRef = (site: string): string => `place:${site}`;

/** Does a place's people know of another place (R8)? Their own, and those they have been to or heard of. */
export const knowsOf = (realm: Realm, site: string, other: string): boolean => site === other || !!peekLearning(realm)?.places[site]?.known.includes(other);

/** A far place a place's people have never heard of (for the talk), by id order. */
export function unheardOf(realm: Realm, site: string): string | undefined {
  const known = new Set(peekLearning(realm)?.places[site]?.known ?? []);
  if (known.size === 0) return undefined;
  return Object.keys(realm.settlements)
    .sort()
    .filter((id) => id !== site && !known.has(id) && !realm.settlements[id]!.abandoned && !realm.settlements[id]!.way)
    .sort((a, b) => leUnit(realm, "unheard", site, a) - leUnit(realm, "unheard", site, b))[0];
}

/**
 * R8 what people know of the world (N103). Each place knows only the places its people have been to or heard of: its neighbours along the
 * roads, the places its news came from (N26 Part E: `realm.heard`), and the places on the journeys that passed through it; the oldest are
 * forgotten past a cap. A town's mapmaker (a clerk or scholar) draws maps of what the place knows, sold to travellers: a map can be wrong
 * (a place drawn where it is not). Shown: a mapmaker's stall with a map on the table, and NPCs who have never heard of a far town.
 */
export function worldWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const known = new Set(pl.known);
  for (const n of neighbours(realm, s)) known.add(n.id);
  const news = new Map(realm.news.map((n) => [n.id, n.at] as const));
  for (const id of Object.keys(realm.heard[s.id] ?? {})) {
    const at = news.get(id);
    if (at && at !== s.id && realm.settlements[at]) known.add(at);
  }
  for (const j of journeysOf(realm)) {
    if (j.depart >= (day - 1) * 1440 || !j.path.includes(s.id)) continue;
    for (const p of j.path) if (p !== s.id && realm.settlements[p] && !realm.settlements[p]!.way) known.add(p);
  }
  // Newest kept: what was known before stays first in line to be forgotten.
  const list = [...known].filter((id) => realm.settlements[id] && !realm.settlements[id]!.way);
  pl.known = list.slice(Math.max(0, list.length - LEARN.knownMax())).sort();
  // ---- The mapmaker ----
  if (s.kind === "town" || s.kind === "city" || s.kind === "capital") {
    const maker = c.adults.filter((r) => r.job === "scholar" || r.job === "clerk").sort(byIdOrder)[0];
    if (maker) {
      const wrong = leUnit(realm, "wrongmap", maker.id, Math.floor(day / 28)) < LEARN.wrong() ? pl.known[Math.floor(leUnit(realm, "wrongwhich", maker.id, Math.floor(day / 28)) * pl.known.length)] : undefined;
      const fresh = !pl.mapmaker || pl.mapmaker.id !== maker.id;
      const hh = hhOf(maker);
      pl.mapmaker = { id: maker.id, name: maker.name, places: pl.known.length + 1, ...(hh ? { hh } : {}), ...(wrong ? { wrong } : {}) };
      if (fresh) {
        count(realm, "mapmakers");
        c.evt("map-drawn", maker.id, `map:${maker.id}`, `${maker.name} of ${s.name} has set up as a mapmaker: ${pl.known.length + 1} places on the map, as far as anyone here knows`, 1);
        note(realm, day, s.id, `${maker.name} draws maps (${pl.known.length + 1} places)`);
      }
    } else delete pl.mapmaker;
  } else delete pl.mapmaker;
}

/**
 * The player buys a map from a place's mapmaker (R8): they pay its price (to the mapmaker's household purse) and learn the places on it, as
 * read ("read" in what they know). A wrong map puts a place where it is not: the player learns it with a low accuracy. Returns lines.
 */
export function buyMap(realm: Realm, player: Pick<PlayerState, "known" | "money">, site: string, day: number): string[] {
  const pl = peekLearning(realm)?.places[site];
  const mm = pl?.mapmaker;
  if (!pl || !mm) return ["There is no mapmaker here."];
  const price = LEARN.mapPrice();
  if (player.money < price) return [`The map costs ${price} copper. You haven't enough.`];
  player.money -= price;
  const purse = mm.hh ? peekEstates(realm)?.purses[mm.hh] : undefined;
  if (purse) purse.coin += price;
  let n = 0;
  for (const id of [site, ...pl.known]) if (playerLearns(player, placeRef(id), "read", day, { from: mm.id, accuracy: id === mm.wrong ? 0.3 : 1 })) n++;
  return [`You buy ${mm.name}'s map for ${price} copper: ${pl.known.length + 1} places, as far as ${realm.settlements[site]?.name ?? "this place"} knows.${mm.wrong ? " One of them looks oddly placed." : ""}`, `${n} of them are new to you.`];
}

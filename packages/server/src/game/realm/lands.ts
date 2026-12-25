import { landOfKind, isNewLand, type NewLand } from "@garden-of-eden/shared";
import { unitFor } from "../dice.js";
import { REALM_H } from "./generate.js";
import type { Realm, Settlement, Terrain } from "./types.js";

/**
 * Which places of a new world lie in the lands that came later (N131). `generateRealm` rolls every place an old land first, as it always has;
 * then this gives some of them over to deserts, snow, high mountains and two or three more, a stretch of neighbouring places each, so
 * a land is a country to cross and not one odd village. It rolls on a stream of its own, so everything else about the world comes out the same.
 *
 * Only a world being made goes through here: a saved one keeps the lands it was made with.
 */

/** In every world. */
const ALWAYS: readonly NewLand[] = ["snow", "desert", "mountain"];
const SOMETIMES: readonly NewLand[] = ["steppe", "moor", "jungle", "volcanic", "badlands", "lakeland"];
/** Places in a stretch of each. */
const SPREAD: Record<NewLand, number> = { snow: 4, desert: 4, mountain: 4, steppe: 3, moor: 2, jungle: 2, volcanic: 2, badlands: 2, lakeland: 2 };
/** How far from its heart a land reaches (map units). */
const REACH = 160;

/** How ill a land would lie at a place, least first: by north and south, and by the old land there. */
function misfit(land: NewLand, s: Settlement): number {
  const south = (s.pos.y / REALM_H) * 300;
  const north = 300 - south;
  const on = (...old: Terrain[]) => (old.includes(s.terrain) ? 0 : 120);
  switch (land) {
    case "snow": return south;
    case "desert": return north + on("plains", "valley") / 2;
    case "mountain": return on("hills") + south / 4;
    case "steppe": return on("plains");
    case "moor": return on("hills", "marsh") + south / 2;
    case "jungle": return north + on("forest", "marsh") / 2;
    case "volcanic": return on("hills");
    case "badlands": return on("hills", "plains") + north / 2;
    case "lakeland": return on("valley", "marsh");
  }
}

const far = (a: Settlement, b: Settlement) => Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);

/** A place's land becomes another: its mine goes or comes with the ore. */
function turnTo(s: Settlement, land: Terrain): void {
  s.terrain = land;
  if (landOfKind(land).ore) s.buildings.mine = Math.max(1, s.buildings.mine ?? 0);
  else delete s.buildings.mine;
}

export function settleLands(realm: Realm): void {
  const u = (...what: Array<string | number>) => unitFor(realm.seed, "lands", ...what);
  const all = Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id));
  // The shore stays the shore, and the crowns' own seats are where they were built.
  const free = new Set(all.filter((s) => s.terrain !== "coast" && s.kind !== "capital"));
  const extra = SOMETIMES.map((land) => ({ land, k: u("which", land) })).sort((a, b) => a.k - b.k).slice(0, u("how-many") < 0.5 ? 2 : 3).map((e) => e.land);
  const hearts: Array<{ land: NewLand; at: Settlement }> = [];
  for (const land of [...ALWAYS, ...extra]) {
    // Away from the hearts already set, so two lands don't share one valley.
    const crowd = (s: Settlement) => hearts.reduce((n, h) => n + Math.max(0, REACH - far(h.at, s)), 0);
    const heart = [...free].map((s) => ({ s, k: misfit(land, s) + crowd(s) + u("heart", land, s.id) * 70 })).sort((a, b) => a.k - b.k || a.s.id.localeCompare(b.s.id))[0]?.s;
    if (!heart) break;
    hearts.push({ land, at: heart });
    const stretch = [...free].filter((s) => far(s, heart) <= REACH).sort((a, b) => far(a, heart) - far(b, heart) || a.id.localeCompare(b.id)).slice(0, SPREAD[land]);
    for (const s of stretch) {
      free.delete(s);
      turnTo(s, land);
    }
  }
  // Now and then a crown sits in such a country itself.
  if (u("seat") < 0.5) {
    const seats = hearts
      .filter((h) => ["desert", "snow", "steppe"].includes(h.land))
      .flatMap((h) => all.filter((s) => s.kind === "capital" && s.terrain !== "coast" && far(s, h.at) <= REACH * 1.5).map((s) => ({ s, land: h.land, d: far(s, h.at) })))
      .sort((a, b) => a.d - b.d || a.s.id.localeCompare(b.s.id));
    if (seats[0]) turnTo(seats[0].s, seats[0].land);
  }
}

/** Was this world made with the later lands in it? */
export const hasNewLands = (realm: Realm): boolean => Object.values(realm.settlements).some((s) => isNewLand(s.terrain));

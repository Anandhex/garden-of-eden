import { madeWeapons, type MadeWeapon } from "../../catalog/weapons.js";
import { peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/** Which places' smiths know which invented weapon types (N130), since when. */
export interface ArmsState {
  known: Record<string, Record<string, number>>;
}

export const armsOf = (realm: Realm): ArmsState => societyPart<ArmsState>(realm, "arms", () => ({ known: {} }));

/** The smiths of a place have the making of it from now on. */
export function learnDesign(realm: Realm, site: string, id: string, day: number): void {
  (armsOf(realm).known[site] ??= {})[id] ??= day;
}

/** The invented types a place's smiths can make, newest to them first. */
export function designsAt(realm: Realm | null | undefined, site: string | null | undefined): Array<{ kind: MadeWeapon; since: number }> {
  const known = realm && site ? peekPart<ArmsState>(realm, "arms")?.known[site] : undefined;
  if (!known) return [];
  return madeWeapons()
    .filter((w) => known[w.id] !== undefined)
    .map((kind) => ({ kind, since: known[kind.id]! }))
    .sort((a, b) => b.since - a.since || (a.kind.id < b.kind.id ? -1 : 1));
}

/** The invented types the player can make at a place's forge: their own anywhere, and those its smiths know. */
export function playerDesigns(realm: Realm | null | undefined, site: string | null | undefined): MadeWeapon[] {
  const here = new Set(designsAt(realm, site).map((d) => d.kind.id));
  return madeWeapons().filter((w) => w.by.id === "player" || here.has(w.id));
}

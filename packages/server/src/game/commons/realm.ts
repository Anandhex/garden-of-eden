import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { ruinsRealmWeek } from "./ruins.js";
import { fashionRealmWeek } from "./fashion.js";

/**
 * Neighbours, streets and daily life (N104), the realm's week (day % 7 === 0): reads only the realm and this phase's state from before
 * today. The ruins (B8); fashions at court and down the roads (E15).
 */
export function commonsRealmWeek(realm: Realm, store: WorldStore, day: number): void {
  ruinsRealmWeek(realm, store, day);
  fashionRealmWeek(realm, day);
}

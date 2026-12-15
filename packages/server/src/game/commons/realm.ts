import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";

/**
 * Neighbours, streets and daily life (N104), the realm's week (day % 7 === 0): reads only the realm and this phase's state from before
 * today.
 */
export function commonsRealmWeek(realm: Realm, store: WorldStore, day: number): void {
  void realm;
  void store;
  void day;
}

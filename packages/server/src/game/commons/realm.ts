import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { ruinsRealmWeek } from "./ruins.js";
import { fashionRealmWeek } from "./fashion.js";
import { neighboursRealmWeek } from "./neighbours.js";
import { embargoesRealmWeek } from "./embargoes.js";
import { historyRealmWeek } from "./history.js";

/**
 * Neighbours, streets and daily life (N104), the realm's week (day % 7 === 0): reads only the realm and this phase's state from before
 * today. The neighbours' standing (V1); the ruins (B8); fashions at court and down the roads (E15); embargoes and smugglers (V5); the year's realm map (A6).
 */
export function commonsRealmWeek(realm: Realm, store: WorldStore, day: number): void {
  neighboursRealmWeek(realm, day);
  ruinsRealmWeek(realm, store, day);
  fashionRealmWeek(realm, day);
  embargoesRealmWeek(realm, day);
  historyRealmWeek(realm, day);
}

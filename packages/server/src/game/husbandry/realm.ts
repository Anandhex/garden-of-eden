import type { Realm } from "../realm/types.js";
import { plaguesRealmWeek } from "./plagues.js";
import { climateRealmWeek } from "./climate.js";

/**
 * Land and animals (N102), the realm's week (day % 7 === 0): reads only the realm and this phase's state from before today. The decade's
 * lean (X6), and a plague or pest carried along the roads to a neighbour (X1), which that place takes up on its own week.
 */
export function husbandryRealmWeek(realm: Realm, day: number): void {
  climateRealmWeek(realm, day);
  plaguesRealmWeek(realm, day);
}

import type { Realm } from "../realm/types.js";
import { waysRealmWeek } from "./ways.js";
import { crazesRealmWeek } from "./crazes.js";

/**
 * Knowledge and the wider world (N103), the realm's week (day % 7 === 0): reads only the realm and this phase's state from before today.
 * Know-how (K3) and crazes (K9) carried along the roads to a neighbour, which takes it up on its own week.
 */
export function learningRealmWeek(realm: Realm, day: number): void {
  waysRealmWeek(realm, day);
  crazesRealmWeek(realm, day);
}

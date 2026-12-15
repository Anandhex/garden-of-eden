import type { Realm } from "../realm/types.js";

/**
 * Knowledge and the wider world (N103), the realm's week (day % 7 === 0): reads only the realm and this phase's state from before today.
 */
export function learningRealmWeek(realm: Realm, day: number): void {
  void realm;
  void day;
}

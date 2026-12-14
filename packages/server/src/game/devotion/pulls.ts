import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { beliefOf } from "../faith/model.js";
import type { Realm } from "../realm/types.js";
import { strictFaith } from "./state.js";

/**
 * H6 fear of the afterlife on the choice menu (N99): the devout of a strict faith (purity, want of nothing, holy order) fear for their
 * souls, so they steal, strike, blackmail and take revenge less. Reads only the person's own faith cell and its creed (set at the world's
 * making or by the faith's own day), so a place's own day stays its own.
 */
export function devotionPulls(realm: Realm, row: Pick<PersonRow, "faith">): Array<{ label: string; amount: number; parts: Record<string, number> }> {
  if (!config.society.devotion) return [];
  const b = beliefOf(row);
  if (!b || b.devotion < 0.5 || !strictFaith(realm, b.faith)) return [];
  return [{ label: "fear for the soul", amount: b.devotion, parts: { steal: -0.3, attack: -0.15, blackmail: -0.25, revenge: -0.2, burn: -0.3 } }];
}

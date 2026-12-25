import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { mageGuildAt } from "./guild.js";
import { lawOfSchool } from "./model.js";

/**
 * Magic in the streets (N135): where a mages' guild works and the law lets it, its novices light the lamps, which burn no oil. 0 none, 1 the
 * street lamps, 2 a place whose guild is what it is known for. When the guild goes, or fire magic is banned, the lamps are oil again.
 */
export function mageLight(realm: Realm | null | undefined, site: string | null | undefined): 0 | 1 | 2 {
  const s = realm && site ? realm.settlements[site] : undefined;
  if (!realm || !s || !config.society.magic || !mageGuildAt(realm, s.id) || ["banned", "burned"].includes(lawOfSchool(realm, s.id, "fire", realm.day))) return 0;
  return s.calling === "arcane" ? 2 : 1;
}

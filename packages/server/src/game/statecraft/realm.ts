import type { Realm } from "../realm/types.js";
import { TIE_SOURCES } from "../realm/ties.js";
import { config } from "../../config.js";
import { peekStatecraft } from "./state.js";
import { feudsRealmWeek } from "./feuds.js";
import { progressRealmWeek } from "./progress.js";
import { companiesRealmWeek } from "./war/companies.js";
import { errantRealmWeek } from "./war/errant.js";
import { peaceRealmWeek } from "./war/peace.js";

/**
 * Politics and war (N101), the realm's week (day % 7 === 0): reads only the realm (kingdoms, figures, wars, armies, treaties) and moves the
 * phase's travellers on. What they do at a place waits for that place's own week.
 */
export function statecraftRealmWeek(realm: Realm, day: number): void {
  const away = progressRealmWeek(realm, day);
  feudsRealmWeek(realm, day, away);
  companiesRealmWeek(realm, day);
  errantRealmWeek(realm, day);
  peaceRealmWeek(realm, day);
}

// N78 ties: the wards, envoys and sealed peaces of this phase warm or cool a pair of crowns (small parts, and they lapse).
TIE_SOURCES.push((realm, a, b, day) => {
  if (!config.society.statecraft) return [];
  const st = peekStatecraft(realm);
  if (!st) return [];
  return st.ties.filter((t) => t.a === a && t.b === b && t.until > day).map((t) => ({ words: t.words, n: t.n }));
});

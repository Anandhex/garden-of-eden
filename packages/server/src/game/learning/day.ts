import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import type { Realm, Settlement } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { capMap } from "../estates/state.js";
import { leCtx } from "./ctx.js";
import { learningRealmWeek } from "./realm.js";
import { LEARN, learningPart } from "./state.js";
import { schoolsWeek } from "./schools.js";
import { booksWeek } from "./books.js";
import { waysWeek } from "./ways.js";
import { secretsWeek } from "./secrets.js";
import { customsWeek } from "./customs.js";
import { remembranceWeek } from "./remembrance.js";
import { patronsWeek } from "./patrons.js";
import { healersWeek } from "./healers.js";
import { crazesWeek } from "./crazes.js";
import { tonguesWeek } from "./tongues.js";
import { childhoodWeek } from "./childhood.js";
import { apprenticesWeek } from "./apprentices.js";
import { lettersWeek } from "./letters.js";
import { worldWeek } from "./world.js";
import { noticesWeek } from "./notices.js";
import { boatsWeek } from "./boats.js";
import "./heartbeats.js";

/**
 * Knowledge and the wider world (N103), the realm's day: once a week (day % 7 === 0) the realm's part (realm.ts: know-how and crazes
 * carried along the roads); then each place on its own weekday, once it has been worked out to yesterday (liveness/common.ts), so a lived
 * and a caught-up place come out the same. The books are kept to their caps once a week.
 */
export function learningDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.learning) return;
  const st = learningPart(realm);
  if (day % 7 === 0) timed("learning.realm", () => learningRealmWeek(realm, day));
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("learning.week", () => learningWeek(realm, store, s, rows, day));
  }
  if (day % 7 === 0) capMap(st.apprentices, LEARN.maxKept(), (a) => a.judged?.day ?? a.since + 1000000);
}

/** One place's week of knowledge and the wider world (exported for the tests). */
export function learningWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const c = leCtx(realm, store, s, rows, day);
  c.pl.week = day;
  schoolsWeek(c);
  booksWeek(c);
  waysWeek(c);
  secretsWeek(c);
  customsWeek(c);
  remembranceWeek(c);
  patronsWeek(c);
  healersWeek(c);
  crazesWeek(c);
  tonguesWeek(c);
  childhoodWeek(c);
  apprenticesWeek(c);
  lettersWeek(c);
  worldWeek(c);
  noticesWeek(c);
  boatsWeek(c);
}

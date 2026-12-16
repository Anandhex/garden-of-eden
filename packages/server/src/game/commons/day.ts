import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import type { Realm, Settlement } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { capMap } from "../estates/state.js";
import { coCtx } from "./ctx.js";
import { commonsRealmWeek } from "./realm.js";
import { COM, commonsPart } from "./state.js";
import { quartersWeek } from "./quarters.js";
import { characterWeek } from "./character.js";
import { fashionWeek } from "./fashion.js";
import { inKindWeek } from "./inkind.js";
import { fairWeek } from "./neighbours.js";
import { boundariesWeek } from "./boundaries.js";
import { gamesWeek } from "./games.js";
import { gateWeek } from "./refugees.js";
import { pileWeek } from "./embargoes.js";
import { occasionsWeek } from "./visits.js";
import { streetsWeek } from "./streets.js";
import { servantsWeek } from "./servants.js";
import { immunityWeek } from "./immunity.js";
import { dietWeek } from "./diet.js";
import "./heartbeats.js";

/**
 * Neighbours, streets and daily life (N104), the realm's day: once a week (day % 7 === 0) the realm's part (realm.ts: the pairs' standing,
 * fashions carried down the roads, embargoes, ruins, the year's map); then each place on its own weekday, once it has been worked out to
 * yesterday (liveness/common.ts), so a lived and a caught-up place come out the same. The books are kept to their caps once a week.
 */
export function commonsDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.commons) return;
  const st = commonsPart(realm);
  if (day % 7 === 0) timed("commons.realm", () => commonsRealmWeek(realm, store, day));
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("commons.week", () => commonsWeek(realm, store, s, rows, day));
  }
  if (day % 7 === 0) capMap(st.servants, COM.maxServants(), (x) => x.left ?? x.since + 1000000);
}

/** One place's week of neighbours, streets and daily life (exported for the tests). */
export function commonsWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const c = coCtx(realm, store, s, rows, day);
  quartersWeek(c);
  characterWeek(c);
  fashionWeek(c);
  inKindWeek(c);
  fairWeek(c);
  boundariesWeek(c);
  gamesWeek(c);
  gateWeek(c);
  pileWeek(c);
  occasionsWeek(c);
  streetsWeek(c);
  servantsWeek(c);
  immunityWeek(c);
  dietWeek(c);
  c.pl.week = day;
}

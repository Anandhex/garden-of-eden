import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import type { Realm, Settlement } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { capMap } from "../estates/state.js";
import { blackWeek } from "./black.js";
import { bloodWeek } from "./blood.js";
import { circuitsDay, courtsWeek } from "./courts.js";
import { weekCtx } from "./ctx.js";
import { gaolWeek } from "./gaol.js";
import { informersWeek } from "./informers.js";
import { kidnapWeek } from "./kidnap.js";
import { makeOutlaw, outlawsWeek } from "./outlaws.js";
import { punishWeek } from "./punish.js";
import { racketsWeek } from "./rackets.js";
import { roadsWeek } from "./roads.js";
import { stolenWeek } from "./stolen.js";
import { strikesWeek } from "./strikes.js";
import { swindlersWeek } from "./swindlers.js";
import { watchWeek } from "./watch.js";
import { JUS, justicePart } from "./state.js";
import "./heartbeats.js";

/**
 * Crime and justice (N100), the realm's day: the judges ride their circuits (once a week), then each place on its own weekday, once it
 * has been worked out to yesterday (liveness/common.ts), so a lived and a caught-up place come out the same. The books are kept to their
 * caps once a week.
 */
export function crimeJusticeDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.justice) return;
  const st = justicePart(realm);
  circuitsDay(realm, day);
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("justice.week", () => crimeJusticeWeek(realm, store, s, rows, day));
  }
  if (day % 7 === 0) {
    const ended = (x: { ended?: number; since: number }) => x.ended ?? x.since + 100000;
    capMap(st.captives, JUS.maxPeople(), ended);
    capMap(st.swindlers, JUS.maxPeople(), ended);
    capMap(st.outlaws, JUS.maxPeople(), ended);
    capMap(st.informers, JUS.maxPeople(), (x) => x.since);
    capMap(st.stalls, 400, (x) => x.seen ?? x.sold ?? x.since + 100000);
  }
}

/**
 * One place's week of crime and justice (exported for the tests): the judge's court and the cases held for it (G3), the gaol (C3, a
 * break-out runs to the woods: G8), the watch bought (C5) and the informers (C10), the gang's racket (C2), stolen goods (C4), swindlers
 * (C6), captives (C7), the punished in the square (C8), blood money (C9), a black market (C11), the guilds (E11), the outlaws (G8) and the
 * roads (R7).
 */
export function crimeJusticeWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const c = weekCtx(realm, store, s, rows, day);
  c.pl.week = day;
  courtsWeek(c);
  gaolWeek(c, (row, why) => void makeOutlaw(c, row, why));
  watchWeek(c);
  informersWeek(c);
  racketsWeek(c);
  stolenWeek(c);
  swindlersWeek(c);
  kidnapWeek(c);
  punishWeek(c);
  bloodWeek(c);
  blackWeek(c);
  strikesWeek(c);
  outlawsWeek(c);
  roadsWeek(c);
}

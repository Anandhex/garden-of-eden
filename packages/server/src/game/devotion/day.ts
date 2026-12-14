import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import type { Realm, Settlement } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { capMap } from "../estates/state.js";
import { afterlifeWeek, fastsWeek } from "./afterlife.js";
import { clergyWeek } from "./clergy.js";
import { weekCtx } from "./ctx.js";
import { housesWeek } from "./houses.js";
import { huntsWeek } from "./hunts.js";
import { minoritiesWeek } from "./minorities.js";
import { ordersWeek } from "./orders.js";
import { preachersWeek } from "./preachers.js";
import { sacredWeek } from "./sacred.js";
import { saintsWeekStep } from "./saints.js";
import { DEV, devotionPart } from "./state.js";
import "./heartbeats.js";

/**
 * Faith lived (N99), the realm's day: each place on its own weekday (liveness/common.ts), once it has been worked out to yesterday, so a
 * lived and a caught-up place come out the same. A place's week: the deathbeds and confessions (H6), the holy dead (H1), its holy place
 * (H8), its run of bad luck and a hunt (H3), preachers (H4), its religious house (H2), a fast (H7), its clergy (H9), its minority (H10) and
 * an order of knights seated there (H11). The dead are struck off the clergy; the books are kept to their caps once a week.
 */
export function devotionDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.devotion) return;
  const d = devotionPart(realm);
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("devotion.week", () => devotionWeek(realm, store, s, rows, day));
    const ids = new Set(rows.map((r) => r.id));
    for (const [id, cl] of Object.entries(d.clergy)) if (cl.site === s.id && !ids.has(id) && store.people.get(id)?.death) delete d.clergy[id];
  }
  if (day % 7 === 0) {
    capMap(d.saints, DEV.maxSaints(), (x) => x.died);
    capMap(d.clergy, DEV.maxPeople(), (x) => x.since);
    capMap(d.preachers, 200, (x) => x.ended ?? x.since + 100000);
  }
}

/** One place's week of faith (exported for the tests). */
export function devotionWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const c = weekCtx(realm, store, s, rows, day);
  c.pl.week = day;
  delete c.pl.saintDay;
  delete c.pl.cured;
  afterlifeWeek(c);
  saintsWeekStep(c);
  sacredWeek(c);
  huntsWeek(c);
  preachersWeek(c);
  housesWeek(c);
  fastsWeek(c);
  clergyWeek(c);
  minoritiesWeek(c);
  ordersWeek(c);
}

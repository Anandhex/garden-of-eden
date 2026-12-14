import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import type { Realm, Settlement } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { capMap } from "../estates/state.js";
import { scCtx } from "./ctx.js";
import { statecraftRealmWeek } from "./realm.js";
import { SC, statecraftPart } from "./state.js";
import { wardsWeek } from "./wards.js";
import { plotsWeek } from "./plots.js";
import { customWeek } from "./custom.js";
import { envoysWeek } from "./envoys.js";
import { electionsWeek } from "./elections.js";
import { feudsWeek } from "./feuds.js";
import { progressWeek } from "./progress.js";
import { edictsWeek } from "./edicts.js";
import { mootsWeek } from "./moots.js";
import { bastardsWeek } from "./bastards.js";
import { siegesWeek } from "./war/sieges.js";
import { companiesWeek } from "./war/companies.js";
import { footprintWeek } from "./war/footprint.js";
import { errantWeek } from "./war/errant.js";
import { peaceWeek } from "./war/peace.js";
import { desertersWeek } from "./war/deserters.js";
import { gangsWeek } from "./war/gangs.js";
import "./heartbeats.js";

/**
 * Politics and war (N101), the realm's day: once a week (day % 7 === 0) the realm's part (realm.ts: envoys, progresses, plots, feuds,
 * companies and knights on the move); then each place on its own weekday, once it has been worked out to yesterday (liveness/common.ts),
 * so a lived and a caught-up place come out the same. The books are kept to their caps once a week.
 */
export function statecraftDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.statecraft) return;
  const st = statecraftPart(realm);
  if (day % 7 === 0) timed("statecraft.realm", () => statecraftRealmWeek(realm, day));
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("statecraft.week", () => statecraftWeek(realm, store, s, rows, day));
  }
  if (day % 7 === 0) {
    const ended = (x: { ended?: number; since: number }) => x.ended ?? x.since + 100000;
    const n = SC.maxKept();
    capMap(st.wards, n, ended);
    capMap(st.plots, n, (x) => x.end?.day ?? x.since + 100000);
    capMap(st.envoys, n, (x) => x.day ?? x.since + 100000);
    capMap(st.feuds, n, ended);
    capMap(st.companies, n, ended);
    capMap(st.knights, n, ended);
    capMap(st.sieges, 200, (x) => x.terms?.day ?? x.since + 100000);
    st.ties = st.ties.filter((t) => t.until > day);
    const lines = Object.keys(st.lines);
    if (lines.length > SC.maxKept() * 2) for (const id of lines.sort().slice(0, lines.length - SC.maxKept() * 2)) delete st.lines[id];
  }
}

/** One place's week of politics and war (exported for the tests). */
export function statecraftWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const c = scCtx(realm, store, s, rows, day);
  c.pl.week = day;
  // This week's sights start afresh (what lasts longer carries its own day: burned barns, a law cried, rebuilding).
  delete c.pl.speech;
  c.pl.colours = [];
  delete c.pl.retainers;
  delete c.pl.court;
  delete c.pl.moot;
  delete c.pl.likeness;
  delete c.pl.deserters;
  delete c.pl.gang;
  delete c.pl.returned;
  wardsWeek(c);
  plotsWeek(c);
  customWeek(c);
  envoysWeek(c);
  electionsWeek(c);
  feudsWeek(c);
  progressWeek(c);
  edictsWeek(c);
  mootsWeek(c);
  bastardsWeek(c);
  siegesWeek(c);
  companiesWeek(c);
  footprintWeek(c);
  errantWeek(c);
  peaceWeek(c);
  desertersWeek(c);
  gangsWeek(c);
}

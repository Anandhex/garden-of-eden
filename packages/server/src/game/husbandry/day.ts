import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import type { Realm, Settlement } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { capMap } from "../estates/state.js";
import { huCtx } from "./ctx.js";
import { husbandryRealmWeek } from "./realm.js";
import { HU, husbandryPart } from "./state.js";
import { plaguesWeek } from "./plagues.js";
import { animalsWeek } from "./animals.js";
import { clearingWeek } from "./clearing.js";
import { fallowWeek } from "./fallow.js";
import { climateWeek } from "./climate.js";
import { beastsWeek } from "./beasts.js";
import { minesWeek } from "./mines.js";
import { winterWeek } from "./winter.js";
import { weatherLifeWeek } from "./weatherlife.js";
import { nightWeek } from "./night.js";
import { orchardsWeek } from "./orchards.js";
import "./heartbeats.js";

/**
 * Land and animals (N102), the realm's day: once a week (day % 7 === 0) the realm's part (realm.ts: the decade's climate, a plague carried
 * along the roads); then each place on its own weekday, once it has been worked out to yesterday (liveness/common.ts), so a lived and a
 * caught-up place come out the same. The books are kept to their caps once a week.
 */
export function husbandryDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.husbandry) return;
  const st = husbandryPart(realm);
  if (day % 7 === 0) timed("husbandry.realm", () => husbandryRealmWeek(realm, day));
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("husbandry.week", () => husbandryWeek(realm, store, s, rows, day));
  }
  if (day % 7 === 0) {
    const n = HU.maxKept();
    capMap(st.animals, n, (a) => a.died ?? a.born + 1000000);
    capMap(st.plantings, n, (p) => p.burned ?? p.planted + 1000000);
    for (const [id, b] of Object.entries(st.beasts)) if (!realm.packs[id]) delete st.beasts[id];
  }
}

/** One place's week of land and animals (exported for the tests). */
export function husbandryWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const c = huCtx(realm, store, s, rows, day);
  c.pl.week = day;
  delete c.pl.door;
  delete c.pl.badAir;
  plaguesWeek(c);
  animalsWeek(c);
  clearingWeek(c);
  fallowWeek(c);
  climateWeek(c);
  beastsWeek(c);
  minesWeek(c);
  winterWeek(c);
  weatherLifeWeek(c);
  nightWeek(c);
  orchardsWeek(c);
}

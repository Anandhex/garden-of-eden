import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { charityWeek } from "./charity.js";
import { eldersWeek } from "./elders.js";
import { namesWeek } from "./names.js";
import { seasonWeek } from "./season.js";
import { capMap, count, LIFE, lifePart, lifeUnit } from "./state.js";
import { woundsWeek } from "./wounds.js";
import "./heartbeats.js";
import { griefTurned } from "../mind/state.js";
import { beliefCell } from "../faith/model.js";

/**
 * A whole life (N93), the realm's day: each place on its own weekday (liveness/common.ts), after it has been worked out to yesterday, so
 * what is read is the same lived or caught up. In order: mourning that has run its course ends (P2: some turn to the temple, some to
 * drink), the dead are struck from the realm's lists; wounds and veterans (P11, W3), names and family repute (P6, F6), the old (F10, F11,
 * F2), the poor (E16, F1), and the campaigning season (W2). The births, deaths and rites are the place's own day (site.ts).
 */
export function lifecourseDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.lifecourse) return;
  const l = lifePart(realm);
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    const ids = new Set(rows.map((r) => r.id));
    // ---- P2 the end of mourning, and what grief turned to ----
    for (const r of rows) {
      const m = l.mourn[r.id];
      if (!m || m.until > day) continue;
      const u = lifeUnit(realm, "grief-turn", r.id, m.forId);
      if (u < LIFE.turnFaith) {
        recordLifeEvent(realm, store, { kind: "mourning", actor: r.id, site: s.id, day, key: `grief-faith:${r.id}:${m.forId}`, details: `${r.name} came through the mourning for ${m.for} with the temple's help, and goes to every rite now`, importance: 1 });
        count(realm, "grief-to-faith");
        griefTurned(realm, store, r, "faith", day, beliefCell);
      } else if (u < LIFE.turnFaith + LIFE.turnDrink) {
        recordLifeEvent(realm, store, { kind: "mourning", actor: r.id, site: s.id, day, key: `grief-drink:${r.id}:${m.forId}`, details: `${r.name} took to drink after ${m.for} died`, importance: 2 });
        count(realm, "grief-to-drink");
        griefTurned(realm, store, r, "drink", day, beliefCell);
      }
      if ((m.widowUntil ?? 0) <= day) delete l.mourn[r.id];
    }
    // The dead and the gone are struck off this place's entries.
    for (const id of Object.keys(l.mourn)) if (id.startsWith(`t_${s.id}_`) && !ids.has(id) && store.people.get(id)?.death) delete l.mourn[id];
    for (const id of Object.keys(l.wounds)) if (id.startsWith(`t_${s.id}_`) && !ids.has(id) && store.people.get(id)?.death) delete l.wounds[id];
    for (const id of Object.keys(l.bynames)) if (id.startsWith(`t_${s.id}_`) && !ids.has(id) && store.people.get(id)?.death) delete l.bynames[id];
    for (const id of Object.keys(l.vets)) if (id.startsWith(`t_${s.id}_`) && !ids.has(id) && store.people.get(id)?.death) delete l.vets[id];
    const pl = l.places[s.id];
    if (pl) {
      pl.wreaths = pl.wreaths.filter((w) => w.until > day);
      pl.newborn = pl.newborn.filter((w) => w.until > day);
    }
    timed("lifecourse.wounds", () => woundsWeek(realm, store, s.id, rows, day));
    timed("lifecourse.names", () => namesWeek(realm, store, s.id, rows, day));
    timed("lifecourse.elders", () => eldersWeek(realm, store, s.id, rows, day));
    timed("lifecourse.charity", () => charityWeek(realm, store, s.id, rows, day));
    timed("lifecourse.season", () => seasonWeek(realm, store, s.id, rows, day));
  }
  if (day % 7 === 0) {
    // Only mourning that is over is struck off (the step reads it by its days, so a live one must never be dropped: N25.9).
    for (const [id, m] of Object.entries(l.mourn)) if (m.until <= day && (m.widowUntil ?? 0) <= day) delete l.mourn[id];
    capMap(l.wounds, LIFE.maxWounded, () => 0);
    capMap(l.fostered, 2000, (f) => f.day);
    capMap(l.vets, 2000, (v) => v.since);
  }
}

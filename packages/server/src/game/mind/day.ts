import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { capMap } from "../estates/state.js";
import { mindMoves } from "./moves.js";
import { MIND, mindPart } from "./state.js";
import { mindWeek } from "./week.js";
import "./heartbeats.js";

/**
 * Inner life (N98), the realm's day: each place on its own weekday (liveness/common.ts), once it has been worked out to yesterday, so a
 * lived and a caught-up place come out the same. The week (week.ts), then the moves (moves.ts). The dead are struck off this place's
 * entries; the books are kept to their caps once a week.
 */
export function mindDay(realm: Realm, store: WorldStore, day: number): void {
  if (!config.society.mind) return;
  const m = mindPart(realm);
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length === 0) continue;
    timed("mind.week", () => mindWeek(realm, store, s, rows, day));
    timed("mind.moves", () => mindMoves(realm, store, s, rows, day));
    const ids = new Set(rows.map((r) => r.id));
    for (const id of Object.keys(m.people)) if (id.startsWith(`t_${s.id}_`) && !ids.has(id) && store.people.get(id)?.death) delete m.people[id];
  }
  if (day % 7 === 0) {
    capMap(m.people, MIND.maxPeople, (i) => i.w);
    capMap(m.friends, MIND.maxPairs, (f) => f.since);
    capMap(m.quarrels, MIND.maxPairs, (q) => q.day);
    capMap(m.oaths, MIND.maxPairs, (o) => o.day);
    capMap(m.lovers, 2000, (l) => l.since);
  }
}

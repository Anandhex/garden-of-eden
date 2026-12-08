import type { Realm } from "./types.js";

/**
 * One day's log for all three directors (N72 decision 8). The order in a day is fixed: in the morning the code director pushes places and
 * factions (`directorDay`), in the day the master reads those pushes and nudges the people they touch (game/master.ts), at night the
 * chronicles word what came of both (director/chronicle.ts for the player's town, director/regionChronicle.ts for each kingdom). The
 * log is replaced each morning; the admin shows it as one "Directors" table.
 */
export type DirectorDayLog = NonNullable<Realm["directorDay"]>;

/** The log for `day`: today's, or a fresh one (yesterday's is dropped) . A chronicle running for the day that ended writes to that day's. */
export function dayLog(realm: Realm, day: number): DirectorDayLog {
  const cur = realm.directorDay;
  if (cur && cur.day === day) return cur;
  // A chronicle for yesterday runs after today's morning: it keeps its own day's lines with today's log rather than wiping it.
  if (cur && cur.day > day) return cur;
  realm.directorDay = { day, pushes: [], nudges: [], chronicled: [] };
  return realm.directorDay;
}

/** Targets the code director pushed today (places and factions), for the master: not nudged again today except to follow up. */
export function pushedToday(realm: Realm, day: number): Set<string> {
  const log = realm.directorDay;
  if (!log || log.day !== day) return new Set();
  return new Set(log.pushes.filter((p) => p.ok).flatMap((p) => [p.target, ...(p.place ? [p.place] : [])]));
}

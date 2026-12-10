import type { Realm } from "../realm/types.js";

/**
 * Reports that can be wrong (N84): what each place believes of the bands of the wild near it, kept in `realm.society.reports`. The truth is
 * the band itself (`realm.packs`); a report is what reached the place, from whom, and how many it said. The day's step is reports/day.ts.
 */
export interface Report {
  /** The band (pack id). */
  band: string;
  /** What the place believes it is ("goblins") and how many. */
  kind: string;
  count: number;
  /** 0..1: how sure the place is. */
  sure: number;
  /** Where it came from: `seen` (its own people), `raid` (it was raided), `told:<site>` (word from another place), `scare` (nothing). */
  source: string;
  /** Hops from the first sighting. */
  hops: number;
  day: number;
  /** Set when the place found out the truth (a fight, a hunt), and what it was. */
  corrected?: { day: number; truth: number; how: string };
}

export interface ReportsState {
  /** By place, then band (or `scare:<n>` for a false alarm with no band behind it). */
  at: Record<string, Record<string, Report>>;
  /** False alarms and great errors found out, newest last. */
  wrong: Array<{ day: number; site: string; band: string; believed: number; truth: number; how: string }>;
  /** Places in a panic, until a day. */
  panic: Record<string, { until: number; band: string; believed: number }>;
  /** Hunts sent on a belief, newest last. */
  hunts: Array<{ day: number; site: string; band: string; believed: number; truth: number; men: number; won: boolean; cost: number }>;
  next: number;
}

export const peekReports = (realm: Realm): ReportsState | undefined => realm.society?.reports as ReportsState | undefined;

export function reportsOf(realm: Realm): ReportsState {
  const soc = (realm.society ??= {}) as Record<string, unknown>;
  return (soc.reports ??= { at: {}, wrong: [], panic: {}, hunts: [], next: 0 }) as ReportsState;
}

/** How many a place believes a band is, or undefined when it has heard nothing of it. */
export function believedCount(realm: Realm, site: string, band: string): number | undefined {
  return peekReports(realm)?.at[site]?.[band]?.count;
}

/** Is a place in a panic today? */
export const inPanic = (realm: Realm, site: string, day: number): boolean => (peekReports(realm)?.panic[site]?.until ?? -1) >= day;

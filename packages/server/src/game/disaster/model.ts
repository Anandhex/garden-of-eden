import type { Realm } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Disasters (N62): fires, floods, droughts and mine collapses, kept in `realm.society.disasters`. The day's step is game/disaster/day.ts;
 * a fire's spreading on the place's real map is fire.ts.
 */
export type DisasterKind = "fire" | "flood" | "drought" | "collapse";

export interface Disaster {
  id: string;
  kind: DisasterKind;
  site: string;
  day: number;
  /** What started it, in words ("a spark from the smithy", "the spring melt and the storms", "a dry spring and summer", "an old shaft"). */
  cause: string;
  /** Over (a fire the same day; a flood after its days; a collapse when the last are out). */
  ended?: number;
  /** The toll: buildings burned (indexes on the place's map, and how many were houses), stores lost, the dead. */
  burned?: number[];
  houses?: number;
  /** Buildings on the place's map (for the share burned). */
  of?: number;
  food?: number;
  dead: number;
  /** A collapse: the miners trapped (row ids, or a count where the people are a number), and who got out or died. */
  trapped?: string[];
  trappedCount?: number;
  rescued?: string[];
  lost?: string[];
  /** Days the mine is shut for repair after a collapse (until this day). */
  shutUntil?: number;
  /** A fire: the bucket line who fought it (row ids), where the place's people are rows. */
  fought?: string[];
  /** A fire set on purpose (N62 arson): who lit it (a row or figure id, or "player"), their name, and against whom. */
  arson?: { by: string; name: string; against?: string };
  /** A flood: the roads it closed (fords and ferries under water), open again on `ended`. */
  roads?: string[];
  /** Help taken off the board (boardjobs/): who saw to it, when, and what it did (stores saved, homes cleared, miners brought out). */
  helped?: Array<{ by: string; day: number; what: string }>;
  /** A fire (N62 migration): households whose home burned and who left for kin or a nearby place, by the day it was decided (`migrated`). */
  moved?: Array<{ to: string; kin: boolean; ids: string[] }>;
  migrated?: number;
  /** The liege's answer: relief sent (coin) or none. */
  relief?: { from: string; coin: number } | { from: string; none: true };
}

export interface DisasterState {
  list: Disaster[];
  next: number;
  /** Droughts by place: the year they struck (decided on the first day of autumn from the spring and summer's rain). */
  droughts: Record<string, number>;
}

export function disastersOf(realm: Realm): DisasterState {
  const soc = (realm.society ??= {});
  return (soc.disasters ??= { list: [], next: 0, droughts: {} }) as DisasterState;
}
export const peekDisasters = (realm: Realm): DisasterState | undefined => realm.society?.disasters as DisasterState | undefined;

/** A drought year's harvest, as a share of an ordinary one. */
export const DROUGHT_YIELD = knob("disaster.drought_yield", 0.6, [0, 1], "A drought year's harvest, as a share of an ordinary one.");

/** A place in drought this year (its harvest cut, its land carrying less, fires likelier). */
export function inDrought(realm: Realm, site: string, year: number): boolean {
  return peekDisasters(realm)?.droughts[site] === year;
}

/** A mine shut after a collapse, until repaired. */
export function mineShut(realm: Realm, site: string, day: number): boolean {
  return (peekDisasters(realm)?.list ?? []).some((d) => d.kind === "collapse" && d.site === site && (d.shutUntil ?? 0) > day);
}

/** The open collapse at a place (miners still trapped). */
export function openCollapse(realm: Realm, site: string): Disaster | undefined {
  return (peekDisasters(realm)?.list ?? []).find((d) => d.kind === "collapse" && d.site === site && d.ended === undefined);
}

/** Roads shut by floods on a day (fords and ferries under water): road ids, for the road's own closures (road/snow.ts). */
export function floodedRoads(realm: Realm, day: number): string[] {
  const out: string[] = [];
  for (const d of peekDisasters(realm)?.list ?? []) if (d.kind === "flood" && d.roads && d.day <= day && (d.ended ?? day + 1) > day) out.push(...d.roads);
  return [...new Set(out)].sort();
}

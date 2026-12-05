import type { Realm } from "../realm/types.js";

/**
 * Legends, songs and the realm's history (N68), kept in `realm.society.legends`. A **legend** is facts, picked by code from the biggest
 * news: who did what to whom, where, when, how many died, how it ended. A **song** (or a tale) is a bard's telling of a legend, made from a
 * copy of its facts; songs are sung in inns, spread along the roads, and drift as they are retold (a new variant song with changed facts).
 * The legend keeps the truth. The biggest legends name **eras**; a legend with many dead at a place can **name** the place's feature.
 *
 * Ids come from this state's own counter, never `realm.next`, so keeping legends never renumbers anything else in the realm.
 */
export type LegendKind = "revolt" | "dragon" | "war" | "crown" | "fall" | "hero" | "plague" | "disaster" | "deed";

export interface Facts {
  /** Who did it (a name), and what. */
  actor: string | null;
  deed: string;
  /** Whom it was done to (a name or a place). */
  target: string | null;
  /** Where (a settlement id and its name). */
  place: string | null;
  placeName: string | null;
  /** How many died. */
  dead: number;
  /** How it ended, in a few words. */
  outcome: string | null;
}

export interface Legend {
  id: string;
  kind: LegendKind;
  title: string;
  facts: Facts;
  /** The news it was made from (`n:<id>`), oldest first. */
  refs: string[];
  /** Figure ids in it. */
  people: string[];
  day: number;
  /** The last day it grew (more news of the same deed at the same place). */
  last: number;
  /** The weight of its news alone: the first item's importance, and half of each one that grew it. */
  base: number;
  /** How big it is: its news, and a point for each place its songs are sung (up to a few). */
  weight: number;
  /** The era it named, if it did. */
  era?: string;
  /** Made from an N20 story (`st:<id>`) rather than realm news. */
  story?: string;
  /** The day it faded from memory (unsung, and its weight worn down): kept in the truth, gone from lore. */
  faded?: number;
}

export interface Song {
  id: string;
  legend: string;
  form: "song" | "tale";
  /** Who made it: a person row or figure id, and their name. */
  by: string;
  byName: string;
  /** Where it was made, and when. */
  site: string;
  made: number;
  /** 0 for the first telling; a variant song counts up from its parent's. */
  variant: number;
  parent?: string;
  /** The facts as this song tells them (drifted from the legend's for a variant). */
  facts: Facts;
  /** What drifted from the parent's telling, in a few words, for the admin. */
  drift?: string;
  /** The words: a few lines from the facts. */
  text: string;
  /** Where it is sung, and since when. */
  sung: Record<string, number>;
  /** The model wrote the words (`song` call kind), through the invented-name check; else the template's. */
  worded?: "model" | "template";
}

export interface Era {
  id: string;
  name: string;
  start: number;
  /** The day it was named (its `start` is its legend's day, which can be long before). Missing in older saves. */
  named?: number;
  end?: number;
  legends: string[];
  kind: LegendKind;
}

export interface LegendsState {
  next: number;
  /** Realm news looked at up to (a day): news of later days is looked at next time. */
  scanned: number;
  legends: Legend[];
  songs: Song[];
  eras: Era[];
  /** Names a place's feature took from a legend: `site:<id>` → name. Derived road and map data stay as they are; this is an override. */
  names: Record<string, { name: string; day: number; legend: string }>;
  /** Monuments raised to legends (legend id → where, when, by whom and at what cost), N68 decision 6. */
  monuments?: Record<string, { site: string; day: number; by: string; cost: number }>;
  /** Bards on the road: who went from where to where, with which songs (the last few). */
  tours?: Array<{ who: string; name: string; from: string; to: string; day: number; songs: string[] }>;
  /** Stories looked at up to (score), so a story is made a legend once. */
  stories?: string[];
}

export function legendsOf(realm: Realm): LegendsState {
  const soc = (realm.society ??= {});
  return (soc.legends ??= { next: 1, scanned: 0, legends: [], songs: [], eras: [], names: {} }) as LegendsState;
}
export const peekLegends = (realm: Realm): LegendsState | undefined => realm.society?.legends as LegendsState | undefined;

/** A fresh id from this state's counter. */
export function legendId(st: LegendsState, prefix: "lg" | "sg" | "er"): string {
  return `${prefix}${st.next++}`;
}

/** The legend a song tells. */
export const legendOfSong = (st: LegendsState, s: Song): Legend | undefined => st.legends.find((l) => l.id === s.legend);

/** Songs sung at a place now. */
export const songsAt = (realm: Realm, site: string): Song[] => (peekLegends(realm)?.songs ?? []).filter((s) => s.sung[site] !== undefined);

/** The era of a day: the one open then (the latest to start if two overlap). */
export function eraOn(realm: Realm, day: number): Era | undefined {
  return [...(peekLegends(realm)?.eras ?? [])].filter((e) => e.start <= day && (e.end === undefined || e.end >= day)).sort((a, b) => b.start - a.start)[0];
}

/** The name a place's feature took from a legend, if any. */
export const placeName = (realm: Realm, site: string): string | undefined => peekLegends(realm)?.names[`site:${site}`]?.name;

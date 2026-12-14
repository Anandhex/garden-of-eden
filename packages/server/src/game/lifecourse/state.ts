import type { PersonRow } from "../../store/peopleStore.js";
import { speciesOf } from "../../world/species.js";
import { config } from "../../config.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { ageFrom } from "../people/rules.js";
import type { Realm } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { heartbeat } from "../chronicle/heartbeat.js";

/**
 * A whole life (N93): the state the life-course systems share, kept in `realm.society.lifecourse` (an optional part, so no save bump).
 * Person-level states are keyed by the townsperson's row id and kept small: a mourning ends by its day, a wound or a byname is dropped when
 * its bearer is buried, and every map has a cap. The view (the person's look, the place's wreaths and soup line), the talk sheet and the
 * admin page all read it from the realm (the place's part goes out as `locale.lifecourse`), so nothing here needs the database to be shown.
 *
 * Determinism (N25.9): a place's own day (site.ts) writes only its own people's entries; the realm's weekly pass (day.ts) writes a place's
 * entries only after the place has been worked out to yesterday (liveness `homeRows`). The step (people/step.ts) reads only mourning, which
 * only a place's own day writes, by its `until` day (never by whether it has been swept yet).
 */

/** The numbers, stated over a year or a life, in one place. */
export const LIFE = {
  // ---- P2 grief and mourning ----
  /** Days of mourning by closeness, in days of a 360-day year (scaled to config.daysPerYear): a spouse, a child, a parent, a brother or sister, a close friend. */
  mournDays: { spouse: 120, child: 100, parent: 80, sibling: 60, friend: 30 } as Record<string, number>,
  /** A widow or widower may not remarry for a year by custom (in days, a year). */
  widowYears: 1,
  /** Share of mourners whose grief turns, at its end: to the faith, to drink, to blame (whoever caused a violent death). */
  turnFaith: 0.15,
  turnDrink: 0.08,
  /** Friends who mourn: those with affection at least this. */
  friendAffection: 45,
  /** Most mourning entries kept realm-wide (the oldest end first). */
  maxMourning: 4000,
  // ---- P11 lasting wounds ----
  /** Chance an injury (a fight, a beast, a fall at work) leaves a lasting mark. */
  injuryLasting: 0.12,
  /** Chance a soldier home from war carries a lasting wound, plus this for each battle (capped at 0.6). */
  veteranWound: 0.12,
  veteranWoundPerBattle: 0.05,
  maxWounded: 3000,
  // ---- P6 bynames ----
  /** A place names at most one in this many of its people. */
  bynamePer: 12,
  maxBynames: 3000,
  // ---- F1 orphans ----
  /** A street child: the thieves' guild recruits them with this chance a season. */
  streetRecruit: 0.25,
  // ---- F9 period child deaths (people/step.ts) ----
  /** Background illness under two is multiplied by this (0.035 a year -> about 0.07), two to four by `toddler` (0.006 -> 0.02). */
  infantK: 2,
  toddlerK: 3.3,
  /** Births rise to balance: conception 0.2 -> 0.23 a year. */
  conceptionK: 1.15,
  // ---- M2 childbirth ----
  twins: 0.015,
  stillbirth: 0.03,
  /** A mother's death in childbed, times these: with a midwife at hand, without one; hunger and filth make it worse. */
  midwife: 0.7,
  noMidwife: 1.35,
  // ---- E16 charity ----
  almsPerGiver: 1,
  maxPoorShown: 12,
  // ---- F10 / F11 ----
  /** Yearly chance an old master with a shop hands it on while alive. */
  handOn: 0.35,
  councilSize: 5,
  // ---- W2 campaigning season ----
  /** Food a home place loses a day of harvest for each tenth of its levies kept in the field. */
  harvestFoodPerTenth: 0.4,
  // ---- B11 graves ----
  /** Graves to a block of the yard; a full yard is extended by a new block beside it, up to `blocks`, then old faded graves are dug over. */
  yardBlock: 48,
  blocks: 3,
} as const;

/** Poverty weights on a small child's illness (F9): the poor lose more. */
export const CHILD_POVERTY: Record<string, number> = { slave: 1.3, serf: 1.25, commoner: 1.1, artisan: 1, merchant: 0.75, clergy: 0.8, gentry: 0.6, noble: 0.5, royal: 0.5 };

export type MournKind = "spouse" | "child" | "parent" | "sibling" | "friend";
export interface Mourning {
  /** Who is mourned, by name, and their row id. */
  for: string;
  forId: string;
  kind: MournKind;
  since: number;
  until: number;
  /** A widow or widower: may not remarry before this day. */
  widowUntil?: number;
  /** The one held to blame for a violent death (their id), if any. */
  blame?: string;
}

export type WoundKind = "limp" | "lost_hand" | "lost_eye" | "blind" | "scar" | "lost_leg";
export const WOUND_WORDS: Record<WoundKind, string> = { limp: "a limp", lost_hand: "a lost hand", lost_eye: "a lost eye", blind: "blindness", scar: "a scar across the face", lost_leg: "a lost leg, on a crutch" };
/** What a wound looks like on the body (the view's `look.life` tags). */
export const WOUND_LOOK: Record<WoundKind, string> = { limp: "crutch", lost_hand: "one_hand", lost_eye: "eye_patch", blind: "blind", scar: "scar", lost_leg: "crutch" };

export interface Veteran {
  war: string;
  rank: string;
  battles: number;
  path: "watch" | "teller" | "drunk" | "outlaw" | "quiet";
  since: number;
}

export interface Yard {
  /** Graves dug, all told (the yard's own count, beside the marks). */
  dug: number;
  /** Blocks the yard has been extended to. */
  blocks: number;
  pits: number;
  /** Fresh graves (newest last), for mourners standing at them. */
  fresh: Array<{ id: string; name: string; day: number }>;
}

export interface PlaceLife {
  /** Houses (map building index) with a wreath on the door: a death within the mourning. */
  wreaths: Array<{ home: number; until: number }>;
  /** Houses with a newborn shown (within a week). */
  newborn: Array<{ home: number; until: number }>;
  /** The poor of the place: names and why (E16), the newest week's. */
  poor: Array<{ id: string; name: string; why: string }>;
  /** Alms given last week, and whether there is an almshouse (a temple, or an order's house). */
  alms: number;
  almshouse: boolean;
  /** The greybeards' council (F10), village elders by id. */
  council: string[];
  /** Street children (F1), by id. */
  street: string[];
  /** Old masters retired by their work (F11), by id, with what they watch. */
  watching: Array<{ id: string; home: number | null; trade: string }>;
  /** The family repute by surname (F6), -1..1, and the word for it. */
  repute: Record<string, { score: number; word: string }>;
}

export interface LifeState {
  mourn: Record<string, Mourning>;
  wounds: Record<string, WoundKind[]>;
  bynames: Record<string, string>;
  vets: Record<string, Veteran>;
  /** A fostered child: who took them in (F1). */
  fostered: Record<string, { by: string; byName: string; how: string; day: number }>;
  yards: Record<string, Yard>;
  places: Record<string, PlaceLife>;
  /** Running counts for the admin page. */
  counts: Record<string, number>;
  /** The last lines of what happened, for the admin page (newest last). */
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "lifecourse";

export function lifePart(realm: Realm): LifeState {
  const soc = (realm.society ??= {}) as Record<string, unknown>;
  const s = (soc[KEY] ??= {}) as Partial<LifeState>;
  s.mourn ??= {};
  s.wounds ??= {};
  s.bynames ??= {};
  s.vets ??= {};
  s.fostered ??= {};
  s.yards ??= {};
  s.places ??= {};
  s.counts ??= {};
  s.last ??= [];
  return s as LifeState;
}

export const peekLife = (realm: Realm | null | undefined): LifeState | undefined => (realm?.society as Record<string, unknown> | undefined)?.[KEY] as LifeState | undefined;

export function placeLife(realm: Realm, site: string): PlaceLife {
  const l = lifePart(realm);
  return (l.places[site] ??= { wreaths: [], newborn: [], poor: [], alms: 0, almshouse: false, council: [], street: [], watching: [], repute: {} });
}

export function count(realm: Realm, key: string, n = 1): void {
  const c = lifePart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "lifecourse", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = lifePart(realm).last;
  l.push({ day, site, text });
  if (l.length > 60) l.splice(0, l.length - 60);
}

/** Is this person in mourning on this day (by its `until`, so a sweep that is late changes nothing)? */
export function mourningOf(realm: Realm | null | undefined, id: string, day: number): Mourning | null {
  const m = peekLife(realm)?.mourn[id];
  return m && m.until > day ? m : null;
}

/** May this person court on this day (P2): not in mourning, and a widow or widower not before the year is out. */
export function mayCourt(realm: Realm, id: string, day: number): boolean {
  if (!config.society.lifecourse) return true;
  const m = peekLife(realm)?.mourn[id];
  if (!m) return true;
  return m.until <= day && (m.widowUntil ?? 0) <= day;
}

export const woundsOf = (realm: Realm | null | undefined, id: string): WoundKind[] => peekLife(realm)?.wounds[id] ?? [];
export const bynameOf = (realm: Realm | null | undefined, id: string): string | undefined => peekLife(realm)?.bynames[id];

export const surnameOf = (name: string): string => name.split(" ")[1] ?? "";
export const givenOf = (name: string): string => name.split(" ")[0] ?? name;

export const ageOf = (r: Pick<PersonRow, "born_day">, day: number): number => ageFrom(r.born_day, day);
export const isElder = (r: Pick<PersonRow, "born_day" | "species">, day: number): boolean => ageOf(r, day) >= speciesOf(r.species).elderAge;
export const isChild = (r: Pick<PersonRow, "born_day" | "species">, day: number): boolean => ageOf(r, day) < speciesOf(r.species).adultAge;

/** The realm's dice for one life-course thing. */
export const lifeDice = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "lifecourse", ...keys);
export const lifeUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "lifecourse", ...keys);

/** Keep a record map within a cap: drop the entries with the smallest `key` first. */
export function capMap<T>(m: Record<string, T>, n: number, key: (v: T) => number): void {
  const ids = Object.keys(m);
  if (ids.length <= n) return;
  ids.sort((a, b) => key(m[a]!) - key(m[b]!) || (a < b ? -1 : 1));
  for (const id of ids.slice(0, ids.length - n)) delete m[id];
}

/** W2: no levy is raised while the harvest is in (autumn); war/armies.ts asks. */
export const harvestHold = (day: number): boolean => config.society.lifecourse && config.society.campaignSeason && seasonOf(day) === "autumn";

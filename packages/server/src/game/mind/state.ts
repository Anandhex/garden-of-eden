import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/**
 * Inner life (N98): the state, kept in `realm.society.mind` (an optional part, so no save bump). Person-level entries are keyed by the
 * townsperson's row id; pairs (friends, lovers, quarrels) by the two ids joined with "+", the smaller first.
 *
 * Determinism (N25.9): only the realm's weekly pass (day.ts) writes a place's entries, each place on its own weekday and only once it has
 * been worked out to yesterday (liveness `homeRows`). The realm's day runs before the places step, so a place lived daily and one caught up
 * later both step today with the same entries. What the place's own day reads (the choice menu's pulls, the review's mood) is only its own
 * people's entries. The weekly pass reads memories made before today (`book.wronged`, `book.shockedOn` of past days) and kin in the same place.
 */

export const MIND = {
  // ---- P1 strain ----
  /** Share of last week's strain kept (the rest is this week's causes). */
  keep: 0.7,
  /** Weights of what strains a person in a week, before the keep: hunger, debt, a missed payment, grief, overwork, fear, humiliation, envy. */
  hunger: 0.35,
  debt: 0.12,
  missed: 0.08,
  grief: 0.25,
  overwork: 0.06,
  fear: 0.25,
  shamed: 0.15,
  envy: 0.05,
  /** And what eases it: rest (the old and the idle), friends, faith (times devotion), a feast in the place, a circle. */
  friends: 0.06,
  faith: 0.08,
  feast: 0.1,
  circle: 0.03,
  /** Above this a person copes by their temperament. */
  cope: 0.7,
  // ---- P3 habits ----
  /** A week's growth of a habit under strain (times the strain), and its fading without it. */
  grow: 0.12,
  fade: 0.025,
  /** Coin a week a habit costs at full strength (drink, dice, herbs), moved from the household's purse to the innkeeper's (or a winner's). */
  cost: { drink: 3, dice: 5, herbs: 2 } as Record<string, number>,
  /** A strong habit: at this it costs work and starts fights. */
  strong: 0.6,
  /** Weekly chance a strong habit is beaten by faith (devotion >= 0.7), by family (a spouse), by a shock. */
  beatFaith: 0.04,
  beatFamily: 0.02,
  // ---- P4 madness ----
  /** Chance a shock of importance 9+ turns the mind (plus the strain). */
  madness: 0.05,
  /** Weekly chance the mad do something odd in the open. */
  odd: 0.35,
  /** Weekly chance a madness lifts. */
  heal: 0.01,
  // ---- P5 friends ----
  /** Affection for a named friend; for sworn companions too, after this many weeks as friends. */
  friendAffection: 55,
  swornWeeks: 26,
  /** Most friends made a week in a place. */
  friendsPerWeek: 3,
  // ---- P7 moving ----
  /** Most households a place loses a week to people acting on a reason to move. */
  movesPerWeek: 1,
  /** Weekly chance a household that has a reason acts on it. */
  moveChance: 0.12,
  /** Weeks of missed payments before a debtor may flee. */
  fleeMissed: 3,
  /** A labourer goes for pay this much better. */
  wageGap: 1.35,
  // ---- P9 oaths ----
  /** Weeks a vow of revenge or of marriage runs before it is broken if not kept. */
  oathWeeks: 26,
  // ---- P10 faith ----
  /** What a week's life does to devotion: a child's death after prayers, a cure, a priest's scandal, coping by prayer, a spouse's faith. */
  childLost: -0.25,
  prayed: 0.05,
  convert: 0.08,
  // ---- D1 trouble ----
  /** Quarrels a week per hundred people (at least one in a place of 20). */
  quarrelsPer100: 1.2,
  /** Quarrels between the same two before it is a grudge. */
  grudgeAt: 3,
  // ---- D3 love against the family ----
  /** Weekly chance forbidden lovers elope, the families give in, or the family disowns them, once they have met in secret this many weeks. */
  secretWeeks: 6,
  elope: 0.15,
  giveIn: 0.08,
  disown: 0.05,
  // ---- caps ----
  maxPeople: 20000,
  maxPairs: 8000,
} as const;

export type HabitKind = "drink" | "dice" | "herbs";
export type Cope = "drink" | "pray" | "fight" | "work" | "run" | "break";
export type Madness = "withdrawn" | "raving" | "holy";

/** One person's inner life. All optional: most people carry only `s`. */
export interface Inner {
  /** Strain 0..1 as of the last week, and the week before (for the review). */
  s: number;
  /** The day it was last weighed. */
  w: number;
  /** What strains them most this week, in words. */
  why?: string;
  /** How they cope, once strain passed `cope`, and since when. */
  cope?: Cope;
  /** Habits and their strength 0..1. */
  habits?: Partial<Record<HabitKind, number>>;
  /** Weeks a habit has been strong (for broken marriages). */
  strongWeeks?: number;
  mad?: { kind: Madness; since: number; seen?: "fear" | "pity" | "worship" };
  /** Envy of a neighbour of their class (D2): whom and of what. */
  envy?: { of: string; ofName: string; thing: string };
  /** Honour (P9), -1..1, from oaths kept and broken. */
  honour?: number;
  /** Their faith moved (P10): the last way and why. */
  faith?: { way: "up" | "down" | "converted"; why: string; day: number };
  /** Gifts that run in the blood (M1). */
  gifts?: string[];
  /** Disowned by their family (D3), the day. */
  disowned?: number;
}

export interface Friendship {
  a: string;
  b: string;
  names: [string, string];
  since: number;
  sworn?: boolean;
  /** Coin lent between them, all told. */
  lent?: number;
}

export interface Oath {
  id: string;
  who: string;
  kind: "revenge" | "marry" | "shrine" | "fealty";
  /** To or against whom, in words; and their id, if a person. */
  to: string;
  toId?: string;
  day: number;
  due: number;
  site: string;
}

export interface Lovers {
  a: string;
  b: string;
  names: [string, string];
  since: number;
  /** Why the families forbid it. */
  why: string;
}

/** A place's inner life as it shows this week (the locale's `mind`). */
export interface PlaceMind {
  /** Circles (D5): the same faces at the same place. */
  circles: Array<{ kind: "regulars" | "well" | "bench" | "youths"; ids: string[] }>;
  /** This week's quarrel between neighbours (D1): the two homes and what about. */
  quarrel?: { homes: [number, number]; what: string; day: number };
  /** Houses left empty by a family that moved away (P7), shown with shutters closed for a few weeks. */
  shut: Array<{ home: number; until: number }>;
  /** An oath sworn in public this week (P9): at the temple or the hall. */
  oath?: { at: "temple" | "hall"; day: number };
  /** How the place takes its mad (P4). */
  madSeen?: "fear" | "pity" | "worship";
  week: number;
}

export interface MindState {
  people: Record<string, Inner>;
  friends: Record<string, Friendship>;
  oaths: Record<string, Oath>;
  lovers: Record<string, Lovers>;
  /** Quarrels between two households (D1): pair key → how many, the last day. */
  quarrels: Record<string, { n: number; day: number }>;
  places: Record<string, PlaceMind>;
  /** Couples out on the road eloping (D3): the journey's purpose shows it; kept for the admin page. */
  eloped: Array<{ names: [string, string]; from: string; to: string; day: number }>;
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "mind";

export function mindPart(realm: Realm): MindState {
  const m = societyPart<Partial<MindState>>(realm, KEY, () => ({}));
  m.people ??= {};
  m.friends ??= {};
  m.oaths ??= {};
  m.lovers ??= {};
  m.quarrels ??= {};
  m.places ??= {};
  m.eloped ??= [];
  m.counts ??= {};
  m.last ??= [];
  return m as MindState;
}

export const peekMind = (realm: Realm | null | undefined): MindState | undefined => (realm ? peekPart<MindState>(realm, KEY) : undefined);

export function placeMind(realm: Realm, site: string): PlaceMind {
  return (mindPart(realm).places[site] ??= { circles: [], shut: [], week: 0 });
}

export const innerOf = (realm: Realm | null | undefined, id: string): Inner | undefined => peekMind(realm)?.people[id];

export function inner(realm: Realm, id: string): Inner {
  return (mindPart(realm).people[id] ??= { s: 0, w: 0 });
}

export const pairKey = (a: string, b: string): string => (a < b ? `${a}+${b}` : `${b}+${a}`);

export function count(realm: Realm, key: string, n = 1): void {
  const c = mindPart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "mind", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = mindPart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

export const mindDice = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "mind", ...keys);
export const mindUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "mind", ...keys);

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const r2 = (x: number): number => Math.round(x * 100) / 100;

/** A person's strongest habit, if any is above `at`. */
export function strongestHabit(i: Inner | undefined, at = 0.2): { kind: HabitKind; v: number } | null {
  let best: { kind: HabitKind; v: number } | null = null;
  for (const [k, v] of Object.entries(i?.habits ?? {}) as Array<[HabitKind, number]>) if (v >= at && (!best || v > best.v)) best = { kind: k, v };
  return best;
}

/** Friends of a person, by id (for the view and the talk sheet: an index of the realm's friendships, made once a day). */
let friendIndex: { of: Record<string, Friendship>; day: number; by: Map<string, Friendship[]> } | null = null;
export function friendsOf(realm: Realm | null | undefined, id: string): Friendship[] {
  const m = peekMind(realm);
  if (!m || !realm) return [];
  if (!friendIndex || friendIndex.of !== m.friends || friendIndex.day !== realm.day) {
    const by = new Map<string, Friendship[]>();
    for (const f of Object.values(m.friends)) for (const x of [f.a, f.b]) by.set(x, [...(by.get(x) ?? []), f]);
    friendIndex = { of: m.friends, day: realm.day, by };
  }
  return friendIndex.by.get(id) ?? [];
}

/**
 * The choice menu's pulls from a person's inner life (N38 + P1, P3, D2): strain draws them to rest, to drink and dice at the inn and, by
 * temperament, to fights or to harder work; a habit draws them to the inn and from work; envy to harder work or to theft and slander.
 * Only entries weighed before today (`w < day`), so a place's day reads nothing written today.
 */
export function mindPulls(realm: Realm, row: Pick<PersonRow, "id">, day: number): Array<{ label: string; amount: number; parts: Record<string, number> }> {
  if (!config.society.mind) return [];
  const i = peekMind(realm)?.people[row.id];
  if (!i || i.w >= day) return [];
  const out: Array<{ label: string; amount: number; parts: Record<string, number> }> = [];
  if (i.s >= 0.4) {
    const parts: Record<string, number> = { rest: 0.25, gossip: 0.1 };
    if (i.cope === "fight") Object.assign(parts, { insult: 0.3, confront: 0.25, attack: 0.1 });
    if (i.cope === "work") Object.assign(parts, { work: 0.3, rest: -0.1 });
    if (i.cope === "drink") Object.assign(parts, { play: 0.2, eat: 0.1 });
    if (i.cope === "run") Object.assign(parts, { travel: 0.3 });
    if (i.cope === "break") Object.assign(parts, { work: -0.4, rest: 0.4 });
    out.push({ label: "strain", amount: i.s, parts });
  }
  const h = strongestHabit(i);
  if (h) out.push({ label: `habit: ${h.kind}`, amount: h.v, parts: h.kind === "dice" ? { play: 0.4, work: -0.1 } : h.kind === "drink" ? { play: 0.2, eat: 0.2, work: -0.2, insult: h.v >= MIND.strong ? 0.15 : 0 } : { rest: 0.3, work: -0.2 } });
  if (i.envy) out.push({ label: `envy of ${i.envy.ofName}`, amount: 0.5, parts: { work: 0.15, steal: 0.12, spreadRumour: 0.12 } });
  if (i.mad) out.push({ label: `madness: ${i.mad.kind}`, amount: 1, parts: { work: -0.3, gossip: i.mad.kind === "withdrawn" ? -0.3 : 0.2 } });
  return out;
}

/** What strain does to a review's mood (people/outlook.ts): at most a point lower, and nothing below 0.4. Only a strain weighed before today. */
export function strainMood(realm: Realm, id: string, day: number): number {
  if (!config.society.mind) return 0;
  const i = peekMind(realm)?.people[id];
  if (!i || i.w >= day) return 0;
  return -Math.max(0, (i.s - 0.4) / 0.6);
}

/**
 * N93's grief that turns (lifecourse/day.ts, at the end of a mourning) made real: to drink starts the habit (P3) and weighs on them (P1);
 * to the faith raises their devotion (P10). Called from the place's week, for its own people only.
 */
export function griefTurned(realm: Realm, store: { people: { update(id: string, p: Partial<PersonRow>): void } }, r: Pick<PersonRow, "id" | "faith">, way: "drink" | "faith", day: number, beliefCell: (f: string, d: number) => string): void {
  if (!config.society.mind) return;
  const i = inner(realm, r.id);
  if (way === "drink") {
    const h = (i.habits ??= {});
    h.drink = Math.max(h.drink ?? 0, 0.35);
    i.s = r2(clamp(i.s + 0.15));
    i.cope ??= "drink";
    count(realm, "grief-drink");
  } else {
    let b: { faith: string; devotion: number } | null = null;
    try {
      b = r.faith ? (JSON.parse(r.faith) as { faith: string; devotion: number }) : null;
    } catch {
      b = null;
    }
    if (b) store.people.update(r.id, { faith: beliefCell(b.faith, b.devotion + 0.2) });
    i.faith = { way: "up", why: "the temple carried them through their grief", day };
    i.s = r2(clamp(i.s - 0.1));
    count(realm, "grief-faith");
  }
}

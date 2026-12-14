import { stanceOf } from "../../world/species.js";
import { cultureOfKingdom } from "../culture/model.js";
import { seasonDays } from "../weather.js";
import { policyOf, rulerLean } from "./policy.js";
import type { Realm } from "./types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Ties between crowns (N78 step 1): why a kingdom feels as it does about another. Standing ties are the lasting reasons (a shared or rival
 * faith, a persecution, a tongue family, the peoples, a town taken within a generation, the form of rule, a proud ruler), each a part with
 * words and a number. Opinion (`Kingdom.opinion`) drifts toward the sum of the parts instead of toward nothing (game/realm/diplomacy.ts), so
 * what the admin reads as "why" is what the daily drift pulls on. Recomputed each season per pair (cached in `realm.society.ties`); a
 * shock (a raid, a broken treaty, a war) still moves opinion at once and fades back to the ties. Marriages and claims (steps 2-3) add
 * parts through `TIE_SOURCES`.
 */
export interface TiePart {
  /** In words, for the admin: "the same faith". */
  words: string;
  /** How much it moves the opinion's resting place. */
  n: number;
}

export interface Ties {
  sum: number;
  parts: TiePart[];
}

/** Weights tuned against the realm-only war count (N78: seeds 1-5, 10 years; persecution -25 and grudge -15 raised wars by 70%). */
export const PERSECUTION = knob("realm.persecution", 15, [0, 60], "Weights tuned against the realm-only war count (N78: seeds 1-5, 10 years; persecution -25 and grudge -15 raised wars by 70%).", { int: true });
export const GRUDGE = knob("realm.grudge", 10, [0, 40], "GRUDGE in game/realm/ties.ts", { int: true });
/** A town taken from the other within this many days weighs on the pair (a generation). */
export const GRUDGE_DAYS = knob("realm.grudge_days", 960, [0, 3840], "A town taken from the other within this many days weighs on the pair (a generation).", { int: true });
/** Later steps (marriages, claims) add their own parts for a pair. */
export const TIE_SOURCES: Array<(realm: Realm, a: string, b: string, day: number) => TiePart[]> = [];

interface TieData {
  /** The day each pair's ties were last worked out. */
  day: number;
  /** "a>b": a's view of b. */
  of: Record<string, Ties>;
  /** "taker>loser": the day the taker last took a town from the loser. */
  captures: Record<string, number>;
  /** The towns taken in war lately (N78 step 3): who took which from whom, and when (the newest 24), for a war to take one back. */
  lost?: Array<{ town: string; from: string; to: string; day: number }>;
}

const tieData = (realm: Realm): TieData => {
  const soc = (realm.society ??= {});
  return (soc.ties ??= { day: -1, of: {}, captures: {} }) as TieData;
};
export const peekTies = (realm: Realm): TieData | undefined => realm.society?.ties as TieData | undefined;

/** A town taken in war (called by `capture`). */
export function noteCapture(realm: Realm, taker: string, loser: string | null, day: number, town?: string): void {
  if (!loser) return;
  const d = tieData(realm);
  d.captures[`${taker}>${loser}`] = day;
  if (town) {
    const lost = (d.lost ??= []);
    lost.push({ town, from: loser, to: taker, day });
    if (lost.length > 24) lost.splice(0, lost.length - 24);
  }
}

/** Towns `kingdom` lost within a generation that are still held by who took them (a border war's aim). */
export function townsToRetake(realm: Realm, kingdom: string, day: number): Array<{ town: string; from: string; to: string; day: number }> {
  return (peekTies(realm)?.lost ?? []).filter((l) => l.from === kingdom && day - l.day <= GRUDGE_DAYS() && realm.settlements[l.town]?.kingdom === l.to && realm.settlements[l.town]?.kind !== "capital" && !realm.kingdoms[l.to]?.fallen);
}

/** The state faith of a kingdom, or null ("none" is no faith). */
function faithOf(realm: Realm, k: string, day: number): string | null {
  const f = policyOf(realm, k, "state_faith", day);
  return f && f !== "none" ? f : null;
}

/** How kingdom `a` feels about `b`, as parts with words and numbers (the sum is where its opinion comes to rest). */
export function standingTies(realm: Realm, a: string, b: string, day: number): Ties {
  const ka = realm.kingdoms[a];
  const kb = realm.kingdoms[b];
  const parts: TiePart[] = [];
  if (!ka || !kb || a === b) return { sum: 0, parts };
  const fa = faithOf(realm, a, day);
  const fb = faithOf(realm, b, day);
  if (fa && fb) parts.push(fa === fb ? { words: "the same faith", n: 15 } : { words: "rival faiths", n: -10 });
  // Either crown hunting the other's faith is a wound on both sides.
  const hunts = (x: string, fx: string | null, fy: string | null) => fx !== null && fy !== null && fx !== fy && policyOf(realm, x, "heresy", day) === "persecute";
  if (hunts(a, fa, fb)) parts.push({ words: `${ka.name} hunts the faith of ${kb.name}`, n: -PERSECUTION() });
  else if (hunts(b, fb, fa)) parts.push({ words: `${kb.name} hunts the faith of ${ka.name}`, n: -PERSECUTION() });
  const fam = (id: string) => cultureOfKingdom(realm, id)?.tongue.family;
  if (fam(a) && fam(a) === fam(b)) parts.push({ words: "kin in tongue and custom", n: 5 });
  const sa = ka.species ?? "human";
  const sb = kb.species ?? "human";
  if (sa !== sb) {
    const n = Math.round((0.2 * (stanceOf(sa, sb) + stanceOf(sb, sa))) / 2);
    if (n !== 0) parts.push({ words: n < 0 ? "peoples that distrust each other" : "peoples that get on", n });
  }
  const caps = peekTies(realm)?.captures;
  const taken = Math.max(caps?.[`${a}>${b}`] ?? -Infinity, caps?.[`${b}>${a}`] ?? -Infinity);
  if (day - taken <= GRUDGE_DAYS()) parts.push({ words: "a town taken within a generation", n: -GRUDGE() });
  const form = (id: string) => (realm.kingdoms[id] as { rule?: { form?: string } } | undefined)?.rule?.form;
  if (form(a) === "council" && form(b) === "council") parts.push({ words: "both ruled by councils", n: 10 });
  if (ka.ruler && rulerLean(realm, ka).proud > 0.65) parts.push({ words: "a proud ruler", n: -5 });
  for (const src of TIE_SOURCES) parts.push(...src(realm, a, b, day));
  return { sum: parts.reduce((s, p) => s + p.n, 0), parts };
}

/** Where `a`'s opinion of `b` comes to rest: the cached ties (worked out when missing). */
export function restingOpinion(realm: Realm, a: string, b: string, day: number): number {
  const d = tieData(realm);
  return (d.of[`${a}>${b}`] ??= standingTies(realm, a, b, day)).sum;
}

/** Each season, work out every pair's ties again. */
export function tiesSeason(realm: Realm, day: number): void {
  const d = tieData(realm);
  if (d.day >= 0 && day - d.day < seasonDays()) return;
  d.day = day;
  d.of = {};
  const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen);
  for (const x of ks) for (const y of ks) if (x !== y) d.of[`${x.id}>${y.id}`] = standingTies(realm, x.id, y.id, day);
}

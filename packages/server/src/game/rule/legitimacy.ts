import { config } from "../../config.js";
import { streamFor, unitFor } from "../dice.js";
import { foundFaction, join } from "../realm/factions.js";
import { residents } from "../realm/figures.js";
import { tally } from "../realm/log.js";
import type { Figure, Kingdom, Realm } from "../realm/types.js";
import { seasonDays } from "../weather.js";

import { claimsOn, ruleOf } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Legitimacy (N75 decision 5, step 3): how firmly a ruler holds the throne, 0..100, `Figure.legit`, recomputed each season for the head of every
 * standing kingdom (a dozen figures, never the realm). It comes from how they came to rule (an heir by law 70, one elected 70, one a council
 * or a church chose 60, a regent 40, a usurper or conqueror 20, the first of a new house 35), the years on the throne (+2 a year to +20), a
 * church's crowning or refusal (N76 sets `Rule.crowned`: ±15), the victories and defeats of their wars (N69 ventures), and law they broke
 * (a tax a charter did not allow: -10 for two years). What it changes:
 *
 * - **pretenders** rise only against a ruler under 50, likelier the lower it is (it replaced a fixed coin-toss);
 * - **nobles' regard** for a ruler under 30 drops (`support.ts figureRegard`);
 * - **a challenge at a capital** needs low support and legitimacy under 40 (`support.ts challenge`).
 *
 * Other phases add parts through `LEGIT_PARTS` (N76's church, N77's reforms) without this file knowing them.
 */
export const LEGIT_BASE: Record<string, number> = { heir: 70, elected: 70, council: 60, church: 60, chief: 55, appointed: 45, regent: 40, first: 35, usurper: 20, conqueror: 20 };

/** What a head's legitimacy rests on beside the above: a function each phase registers (a church's blessing, a charter's breach). */
export const LEGIT_PARTS: Array<(realm: Realm, k: Kingdom, f: Figure, day: number) => number> = [];

/** Under this, pretenders may rise. */
export const PRETENDER_BELOW = knob("rule.pretender_below", 50, [0, 200], "Under this, pretenders may rise.", { int: true });
/** Under this, the court's nobles think less of the ruler. */
export const NOBLES_BELOW = knob("rule.nobles_below", 30, [0, 120], "Under this, the court's nobles think less of the ruler.", { int: true });
/** A challenge at a capital needs legitimacy under this (and support at or under the challenge line). */
export const CHALLENGE_BELOW = knob("rule.challenge_below", 40, [0, 160], "A challenge at a capital needs legitimacy under this (and support at or under the challenge line).", { int: true });

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** The chance a pretender rises against a ruler of this legitimacy, for the season's roll: nothing at 50 or over, 10% just under, 90% at none. */
export function pretenderChance(legit: number): number {
  return legit >= PRETENDER_BELOW() ? 0 : Math.min(0.9, 0.1 + (PRETENDER_BELOW() - legit) / 62.5);
}

/** A head's legitimacy now, from how they came to the throne to what has happened since. */
export function legitOf(realm: Realm, k: Kingdom, f: Figure, day: number): number {
  const rule = ruleOf(realm, k);
  const how = rule.head === f.id ? (rule.how ?? "appointed") : "appointed";
  const since = rule.head === f.id ? (rule.headSince ?? 0) : day;
  const founding = rule.head === f.id && since === 0;
  // A ruler the story began with has reigned some years already (2 to 10, by the seed) and their birth right is a little firmer or weaker.
  const years = founding ? 2 + 8 * unitFor(realm.seed, "legit-years", f.id) : (day - since) / config.daysPerYear;
  let n = (LEGIT_BASE[how] ?? 45) + Math.min(20, 2 * years);
  if (founding) n += (unitFor(realm.seed, "legit-start", f.id) - 0.5) * 16;
  if (rule.crowned === "crowned") n += 15;
  else if (rule.crowned === "refused") n -= 15;
  // Wars: a victory in the last two years is +3 (at most +9), a defeat -4 (at most -12).
  const recent = (f.ventures ?? []).filter((v) => day - v.day <= 2 * config.daysPerYear && (v.kind === "war" || v.kind === "conquest" || v.kind === "raid"));
  n += Math.min(9, 3 * recent.filter((v) => v.won).length) - Math.min(12, 4 * recent.filter((v) => !v.won).length);
  n -= 10 * (rule.broken ?? []).filter((d) => day - d <= 2 * config.daysPerYear).length;
  for (const part of LEGIT_PARTS) n += part(realm, k, f, day);
  return clamp(n);
}

/** Note a break of the law of the land by the head (a tax a charter did not allow): it weighs on legitimacy for two years (N77 calls this). */
export function noteBrokenLaw(realm: Realm, k: Kingdom, day: number): void {
  const rule = (k.rule ??= ruleOf(realm, k));
  rule.broken = [...(rule.broken ?? []).filter((d) => day - d <= 2 * config.daysPerYear), day];
}

/** Each season: every standing kingdom's head has their legitimacy worked out again. */
export function legitDay(realm: Realm, day: number): void {
  if (day % seasonDays() !== 0) return;
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    const f = k.ruler ? realm.figures[k.ruler] : undefined;
    if (k.fallen || !f?.alive) continue;
    f.legit = legitOf(realm, k, f, day);
    // The seasons each kind of ruler has reigned, so the pretenders each faced can be told per season (the bounds and tests read both).
    tally(realm, `reign_seasons_${weakHold(ruleOf(realm, k).how)}`);
  }
}

/** A ruler whose hold is weak by how they came to it (a usurper, a conqueror, the first of a new house). */
export const weakHold = (how: string | undefined): "weak" | "firm" => (how === "usurper" || how === "conqueror" || how === "first" ? "weak" : "firm");

/** Is a band for the crown already out against this kingdom? */
function pretenderOut(realm: Realm, k: Kingdom): boolean {
  return Object.values(realm.factions).some((f) => f.kind === "rebels" && f.dissolved === undefined && f.seat === k.capital && f.creed.endsWith("for the crown"));
}

/**
 * Pretenders rise against the weak (decision 5): each season a kingdom whose ruler's legitimacy is under 50 may have its strongest claimant
 * (a figure who lives in the kingdom, grown, with some ambition) found rebels "for the crown" at the capital, likelier the lower it is and the
 * stronger the claim. Counted by how the ruler came to the throne, so usurpers can be seen to face more pretenders than heirs.
 */
export function pretendersDay(realm: Realm, day: number): void {
  if (day % seasonDays() !== 0) return;
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
    if (k.fallen || !ruler?.alive || realm.settlements[k.capital]?.kingdom !== k.id || pretenderOut(realm, k)) continue;
    const legit = ruler.legit ?? legitOf(realm, k, ruler, day);
    const chance = pretenderChance(legit);
    if (chance <= 0) continue;
    const claim = claimsOn(realm, k.id).find((c) => {
      const f = realm.figures[c.who]!;
      return f.id !== ruler.id && !f.talks && f.life.stage !== "young" && f.ambition > 0.4 && f.home !== null && realm.settlements[f.home]?.kingdom === k.id;
    });
    // With no claimant a rival of the court may do it; a claim makes it likelier.
    const rival = claim ? realm.figures[claim.who]! : residents(realm, k.capital).filter((f) => f.id !== ruler.id && !f.talks && f.life.stage !== "young" && f.role === "noble" && f.ambition > 0.65 && f.loyalty < 0.5).sort((a, b) => b.ambition - a.ambition || a.id.localeCompare(b.id))[0];
    if (!rival) continue;
    if (unitFor(realm.seed, "pretender", k.id, day) >= 0.35 * chance * (claim ? 1 + claim.strength / 100 : 0.6)) continue;
    const rng = streamFor(realm.seed, "pretender-band", k.id, day);
    const how = ruleOf(realm, k).how ?? "heir";
    const fac = foundFaction(realm, rng, { kind: "rebels", founder: rival, seat: k.capital, creed: `${rival.name} for the crown`, why: claim ? `${rival.name} claims the throne of ${k.name}, and ${ruler.name} is not secure on it` : `${rival.name} would not bow to ${ruler.name}, whose hold on the throne is weak` }, day);
    for (const f of residents(realm, k.capital)) if (f !== rival && f !== ruler && !f.talks && f.loyalty < 0.35 && rng() < 0.5) join(realm, f, fac);
    tally(realm, "pretenders");
    tally(realm, `pretenders_${weakHold(how)}`);
  }
}

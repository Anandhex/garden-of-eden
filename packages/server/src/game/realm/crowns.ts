import { speciesOf } from "../../world/species.js";
import { config } from "../../config.js";
import { streamFor, unitFor } from "../dice.js";
import { legitOf, LEGIT_BASE } from "../rule/legitimacy.js";
import { RESTORERS } from "../rule/order.js";
import { addClaim, claimsOn, houseNameOf, peekRuleState, ruleOf, ruleStateOf } from "../rule/model.js";
import { seasonDays } from "../weather.js";
import { fromCrowd, rowsAt } from "./crowd.js";
import { atPeace, capture, ongoing, partyName, shiftOpinion, sign, warOf } from "./diplomacy.js";
import { addDeed, addRenown } from "./figures.js";
import { realmNews, tally } from "./log.js";
import { install } from "./politics.js";
import { TIE_SOURCES, townsToRetake } from "./ties.js";
import type { Figure, Kingdom, Realm, War } from "./types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Ties between crowns, steps 2 and 3 (N78): royal marriages and the claims they leave, and the causes a war can have beyond hate.
 *
 * **Marriages.** Each season a ruler who wants an ally (a war going badly, an enemy in common with a friend, a throne held uneasily) looks
 * for an unmarried figure of the house of a friendly kingdom's ruler, of age (the ruler too, if they are unmarried; a kinsman of the house
 * is raised from the court's people with `fromCrowd` when the house has nobody, at most one in a generation for a kingdom: nobody is made
 * up). The match is a `marriage_alliance` treaty (mutual defence while both spouses live), +20 between the crowns in their standing ties,
 * and a child born of it has a claim on the other throne (strength 45), which `claimsYear` passes down and which wars of succession are
 * made of. A spouse's death ends the treaty (the claims remain).
 *
 * **War causes.** `warCauses` lists what `declareWars` weighs for a crown beyond hate, each with its own chance and words: a claim (a
 * claimant at its court on a throne whose ruler is under 40 in legitimacy), a restoration (a claimant who once held that throne), a border
 * (a town lost within a generation, still held by who took it), a revolution abroad (the kingdom overthrew its king, and the deposed king
 * is of the crown's house). `peaceAims` is what a won war gives: a claimant set on the throne (the ruler driven out with a claim of their
 * own) or a town moved back.
 */
export interface Marriage {
  id: string;
  /** The spouses (figure ids) and their kingdoms: `a` of `ka`, `b` of `kb`. */
  a: string;
  b: string;
  ka: string;
  kb: string;
  day: number;
  /** The treaty made with it. */
  treaty: string;
  /** Set when a spouse died and the alliance ended. */
  ended?: number;
}

interface CrownsData {
  day: number;
  marriages: Marriage[];
  /** The day a kingdom last had a kinsman of its house raised for a match. */
  raised: Record<string, number>;
}

const data = (realm: Realm): CrownsData => {
  const soc = (realm.society ??= {});
  return (soc.crowns ??= { day: -1, marriages: [], raised: {} }) as CrownsData;
};
export const peekCrowns = (realm: Realm): CrownsData | undefined => realm.society?.crowns as CrownsData | undefined;

/** Weights tuned against the realm-only war count (wars-bounded: within 20% of 10.4 a decade). */
export const MARRY_CHANCE = knob("realm.marry_chance", 0.5, [0, 1], "Weights tuned against the realm-only war count (wars-bounded: within 20% of 10.4 a decade).");
export const CHILD_CHANCE = knob("realm.child_chance", 0.3, [0, 1], "CHILD_CHANCE in game/realm/crowns.ts");
export const CLAIM_CHANCE = knob("realm.claim_chance", 0.02, [0, 1], "CLAIM_CHANCE in game/realm/crowns.ts");
export const RESTORE_CHANCE = knob("realm.restore_chance", 0.03, [0, 1], "RESTORE_CHANCE in game/realm/crowns.ts");
export const BORDER_CHANCE = knob("realm.border_chance", 0.004, [0, 1], "BORDER_CHANCE in game/realm/crowns.ts");
export const REVOLUTION_CHANCE = knob("realm.revolution_chance", 0.025, [0, 1], "REVOLUTION_CHANCE in game/realm/crowns.ts");
/** A claim this strong (0..100) is worth a war. */
export const STRONG_CLAIM = knob("realm.strong_claim", 45, [0, 180], "A claim this strong (0..100) is worth a war.", { int: true });
/** A ruler under this legitimacy is open to a claim (N75's challenge line). */
export const WEAK_RULER = knob("realm.weak_ruler", 40, [0, 160], "A ruler under this legitimacy is open to a claim (N75's challenge line).", { int: true });
/** A crown overthrown within this many years is a revolution to answer. */
export const REVOLUTION_YEARS = knob("realm.revolution_years", 10, [0, 40], "A crown overthrown within this many years is a revolution to answer.", { int: true });

// A throne won by a claim: weaker than an heir's, firmer than a usurper's; a restored king better still.
LEGIT_BASE.claim ??= 40;
LEGIT_BASE.restored ??= 60;

const adult = (f: Figure, day: number): boolean => f.life.stage !== "young" && (day - f.life.bornOnDay) / config.daysPerYear >= speciesOf(f.species).adultAge;
const standing = (realm: Realm) => Object.values(realm.kingdoms).filter((k) => !k.fallen).sort((a, b) => a.id.localeCompare(b.id));
const rulerOf = (realm: Realm, k: Kingdom): Figure | undefined => {
  const f = k.ruler ? realm.figures[k.ruler] : undefined;
  return f?.alive ? f : undefined;
};
const houseOf = (f: Figure): string => f.house ?? houseNameOf(f);

// ---- Marriages ----

/** Marriages in force: both spouses alive. */
export const liveMarriages = (realm: Realm): Marriage[] => (peekCrowns(realm)?.marriages ?? []).filter((m) => m.ended === undefined && realm.figures[m.a]?.alive && realm.figures[m.b]?.alive);

/** The marriage in force between two kingdoms' houses, if any. */
export const marriageBetween = (realm: Realm, x: string, y: string): Marriage | undefined => liveMarriages(realm).find((m) => (m.ka === x && m.kb === y) || (m.ka === y && m.kb === x));

const married = (realm: Realm, f: Figure): boolean => liveMarriages(realm).some((m) => m.a === f.id || m.b === f.id);

TIE_SOURCES.push((realm, a, b) => {
  const out = [];
  if (marriageBetween(realm, a, b)) out.push({ words: "a royal marriage between their houses", n: 20 });
  // A claim one ruler holds on the other's throne weighs on the pair.
  const ruler = realm.kingdoms[a]?.ruler;
  if (ruler && claimsOn(realm, b).some((c) => c.who === ruler && c.strength >= STRONG_CLAIM())) out.push({ words: `${realm.kingdoms[a]!.name}'s ruler has a claim on the throne of ${realm.kingdoms[b]!.name}`, n: -20 });
  return out;
});

/** Why a crown wants an ally now, or null. */
function wantsAlly(realm: Realm, k: Kingdom, ruler: Figure, day: number): { why: string; enemy?: string } | null {
  const w = warOf(realm, `k:${k.id}`);
  if (w && (w.side === "attackers" ? w.war.score <= -15 : w.war.score >= 15)) return { why: "a war going badly" };
  const foe = standing(realm).find((c) => c.id !== k.id && (k.opinion[c.id] ?? 0) <= -20);
  if (foe) return { why: `an enemy in common, ${foe.name}`, enemy: foe.id };
  if ((ruler.legit ?? legitOf(realm, k, ruler, day)) < WEAK_RULER()) return { why: "a throne held uneasily" };
  return null;
}

const hasHouse = (realm: Realm, k: Kingdom): boolean => {
  const form = ruleOf(realm, k).form;
  return form !== "council" && form !== "church";
};

/** The figures of a ruler's house who could marry: grown, unmarried, at a place of the kingdom, the youngest generation first; the ruler last. */
function suitors(realm: Realm, k: Kingdom, ruler: Figure, day: number): Figure[] {
  const house = houseOf(ruler);
  const kin = Object.values(realm.figures).filter((f) => f.alive && !f.talks && f.id !== ruler.id && adult(f, day) && (f.house === house || f.parents?.includes(ruler.id)) && f.home !== null && realm.settlements[f.home]?.kingdom === k.id && !married(realm, f));
  kin.sort((x, y) => y.life.bornOnDay - x.life.bornOnDay || x.id.localeCompare(y.id));
  if (!married(realm, ruler) && adult(ruler, day)) kin.push(ruler);
  return kin;
}

/** A kinsman of the house raised from the court's people for a match when the house has nobody (once a generation for a kingdom). */
function raiseKinsman(realm: Realm, k: Kingdom, ruler: Figure, day: number): Figure | null {
  const d = data(realm);
  const last = d.raised[k.id];
  if (last !== undefined && day - last < 960) return null;
  const rng = streamFor(realm.seed, "match-kin", k.id, day);
  const kin = fromCrowd(realm, rng, { role: "noble", home: k.capital, tier: "F", age: 20 + Math.floor(rng() * 8), species: ruler.species, renown: 5 }, day, { site: k.capital, jobs: ["noble", "knight", "merchant"], why: `was raised to the house of ${houseOf(ruler)}`, ref: `match-kin:${k.id}:${day}` });
  if (!kin) return null;
  d.raised[k.id] = day;
  kin.house = houseOf(ruler);
  kin.role = "noble";
  tally(realm, "house_kin");
  return kin;
}

/** Each season, one crown at a time looks for a match; a spouse's death ends the alliance. */
function marriagesSeason(realm: Realm, day: number): void {
  const d = data(realm);
  for (const m of d.marriages) {
    if (m.ended !== undefined || (realm.figures[m.a]?.alive && realm.figures[m.b]?.alive)) continue;
    m.ended = day;
    const t = realm.treaties.find((x) => x.id === m.treaty);
    if (t && !t.broken) t.until = Math.min(t.until, day - 1);
    const dead = !realm.figures[m.a]?.alive ? realm.figures[m.a] : realm.figures[m.b];
    realmNews(realm, day, null, "treaty", `The marriage alliance between ${realm.kingdoms[m.ka]?.name ?? m.ka} and ${realm.kingdoms[m.kb]?.name ?? m.kb} has lapsed with the death of ${dead?.name ?? "a spouse"}.`, 5, [realm.kingdoms[m.ka]?.name ?? m.ka, realm.kingdoms[m.kb]?.name ?? m.kb], { why: "the match that bound them is over" });
  }
  const ks = standing(realm);
  const live = liveMarriages(realm);
  if (live.length >= Math.max(1, Math.floor(ks.length / 2))) return;
  for (const a of ks) {
    const ruler = rulerOf(realm, a);
    if (!ruler || !hasHouse(realm, a) || live.filter((m) => m.ka === a.id || m.kb === a.id).length >= 2) continue;
    if (unitFor(realm.seed, "marry", a.id, day) >= MARRY_CHANCE()) continue;
    const want = wantsAlly(realm, a, ruler, day);
    if (!want) continue;
    const friends = ks.filter((b) => {
      if (b.id === a.id || !rulerOf(realm, b) || !hasHouse(realm, b) || (b.species ?? "human") !== (a.species ?? "human")) return false;
      if ((a.opinion[b.id] ?? 0) < 5 || (b.opinion[a.id] ?? 0) < 5 || marriageBetween(realm, a.id, b.id)) return false;
      if (live.filter((m) => m.ka === b.id || m.kb === b.id).length >= 2) return false;
      if (want.enemy && (b.opinion[want.enemy] ?? 0) > -5) return false;
      const wa = warOf(realm, `k:${a.id}`);
      return !wa || !(wa.war.attackers.includes(`k:${b.id}`) || wa.war.defenders.includes(`k:${b.id}`));
    }).sort((x, y) => (a.opinion[y.id] ?? 0) - (a.opinion[x.id] ?? 0) || x.id.localeCompare(y.id));
    const b = friends[0];
    if (!b) continue;
    const rb = rulerOf(realm, b)!;
    let mine = suitors(realm, a, ruler, day);
    let theirs = suitors(realm, b, rb, day);
    if (mine.length === 0) mine = [raiseKinsman(realm, a, ruler, day)].filter((x): x is Figure => !!x);
    if (theirs.length === 0) theirs = [raiseKinsman(realm, b, rb, day)].filter((x): x is Figure => !!x);
    // Of the same people, and (where there is a choice) a man and a woman; the heirs before the rulers.
    let pick: [Figure, Figure] | null = null;
    for (const x of mine) {
      const y = theirs.find((z) => z.species === x.species && z.gender !== x.gender);
      if (y) { pick = [x, y]; break; }
    }
    if (!pick) for (const x of mine) { const y = theirs.find((z) => z.species === x.species); if (y) { pick = [x, y]; break; } }
    if (!pick) continue;
    marry(realm, a, pick[0], b, pick[1], day, want.why);
    return;
  }
}

/** Make the match: the treaty, the two houses' news, a little warmth between the crowns. */
export function marry(realm: Realm, ka: Kingdom, fa: Figure, kb: Kingdom, fb: Figure, day: number, why: string): Marriage {
  const t = sign(realm, "marriage_alliance", `k:${ka.id}`, `k:${kb.id}`, day, 40 * config.daysPerYear, `${fa.name} of ${ka.name} wed ${fb.name} of ${kb.name}: ${why}`);
  const m: Marriage = { id: `m_${data(realm).marriages.length + 1}`, a: fa.id, b: fb.id, ka: ka.id, kb: kb.id, day, treaty: t.id };
  const d = data(realm);
  d.marriages.push(m);
  if (d.marriages.length > 40) d.marriages.splice(0, d.marriages.length - 40);
  addDeed(fa, `wed ${fb.name} of ${kb.name}`);
  addDeed(fb, `wed ${fa.name} of ${ka.name}`);
  shiftOpinion(realm, ka.id, kb.id, 10);
  shiftOpinion(realm, kb.id, ka.id, 10);
  tally(realm, "marriages");
  realmNews(realm, day, ka.capital, "treaty", `${fa.name} of the house of ${houseOf(fa)} has wed ${fb.name} of the house of ${houseOf(fb)}, binding ${ka.name} and ${kb.name} in a marriage alliance.`, 7, [fa.name, fb.name, ka.name, kb.name], { why, people: [fa.id, fb.id] });
  return m;
}

/** Each year a match may bear a child (where the court's people are a count; where they are rows their children are theirs); each season the children are known as claimants. */
function childrenOfMatches(realm: Realm, day: number): void {
  for (const m of liveMarriages(realm)) {
    const fa = realm.figures[m.a]!;
    const fb = realm.figures[m.b]!;
    const ka = realm.kingdoms[m.ka];
    const kb = realm.kingdoms[m.kb];
    if (!ka || !kb || ka.fallen || kb.fallen) continue;
    const kids = Object.values(realm.figures).filter((f) => f.alive && f.parents?.includes(fa.id) && f.parents?.includes(fb.id));
    if (day % config.daysPerYear === 0 && day - m.day >= config.daysPerYear && kids.length < 2 && !rowsAt(ka.capital) && unitFor(realm.seed, "match-child", m.id, day) < CHILD_CHANCE()) {
      const rng = streamFor(realm.seed, "match-child", m.id, day);
      const child = fromCrowd(realm, rng, { role: "noble", home: ka.capital, tier: "G", age: Math.floor(rng() * 3), species: fa.species, parents: [fa.id, fb.id], renown: 0 }, day, { site: ka.capital, why: `was born to ${fa.name} and ${fb.name}`, ref: `match-child:${m.id}:${day}` });
      if (child) {
        child.house = houseOf(fa);
        kids.push(child);
        tally(realm, "match_children");
      }
    }
    // Their children have a claim on both thrones (the one of the house they were born to is the way of succession's).
    for (const c of kids) {
      addClaim(realm, c, kb, STRONG_CLAIM(), day, `is a child of ${fa.name} and ${fb.name}, of the house of ${kb.name}`);
      addClaim(realm, c, ka, STRONG_CLAIM(), day, `is a child of ${fa.name} and ${fb.name}, of the house of ${ka.name}`);
    }
  }
}

/** The crowns' day (called from `warsDay` after the ties are worked out): marriages and their claims. */
export function crownsDay(realm: Realm, day: number): void {
  const d = data(realm);
  if (day % seasonDays() === 0 && d.day !== day) {
    d.day = day;
    marriagesSeason(realm, day);
    childrenOfMatches(realm, day);
  } else if (day % config.daysPerYear === 0) childrenOfMatches(realm, day);
}

// ---- Causes of war ----

export type WarAim = NonNullable<War["aim"]>;
export interface WarCause {
  /** The kingdom to fight. */
  against: string;
  kind: WarAim["kind"];
  /** Daily chance, once the strength check is passed. */
  chance: number;
  /** In words, for the war's news: its cause. */
  text: string;
  aim: WarAim;
}

/** Later steps (N77's restoration of an exiled claimant) add causes for a crown here. */
export const CLAIM_WAR_SOURCES: Array<(realm: Realm, k: Kingdom, day: number) => WarCause[]> = [];

/** Is the figure at the kingdom's court: its ruler, or someone who lives in one of its places? */
const atCourt = (realm: Realm, f: Figure, k: Kingdom): boolean => k.ruler === f.id || (f.home !== null && realm.settlements[f.home]?.kingdom === k.id);

/** Was the figure once head of the kingdom? (A deposed king, an heir put aside.) */
const onceHead = (realm: Realm, f: Figure, k: string): boolean => (peekRuleState(realm)?.reigns ?? []).some((r) => r.k === k && r.who === f.id && r.to !== undefined);

/**
 * The war a claim gives a crown: the strongest claimant at its court on another throne, a strong claim (45 or more) on a ruler whose legitimacy
 * is under 40 (a claim war), or any strong claim by one who once held that throne (a restoration). Null when there is none.
 */
export function claimWarFor(realm: Realm, kingdomId: string, day: number): WarCause | null {
  const k = realm.kingdoms[kingdomId];
  const rs = peekRuleState(realm);
  if (!k || k.fallen || !rs) return null;
  let best: { c: WarCause; s: number } | null = null;
  for (const claim of rs.claims) {
    if (claim.k === k.id || claim.strength < STRONG_CLAIM()) continue;
    const f = realm.figures[claim.who];
    const b = realm.kingdoms[claim.k];
    const r = b ? rulerOf(realm, b) : undefined;
    if (!f?.alive || !b || b.fallen || !r || r.id === f.id || !atCourt(realm, f, k) || f.talks) continue;
    const restore = onceHead(realm, f, b.id);
    if (!restore && (r.legit ?? legitOf(realm, b, r, day)) >= WEAK_RULER()) continue;
    const c: WarCause = restore
      ? { against: b.id, kind: "restoration", chance: RESTORE_CHANCE(), text: `${k.name} would put ${f.name} back on the throne of ${b.name}`, aim: { kind: "restoration", claimant: f.id, kingdom: b.id } }
      : { against: b.id, kind: "claim", chance: CLAIM_CHANCE(), text: `${k.name} backs the claim of ${f.name} on the throne of ${b.name}, where ${r.name} sits uneasily`, aim: { kind: "claim", claimant: f.id, kingdom: b.id } };
    if (!best || claim.strength > best.s) best = { c, s: claim.strength };
  }
  return best?.c ?? null;
}

/** A town lost in the last generation and still held by the one who took it. */
function borderWarFor(realm: Realm, k: Kingdom, day: number): WarCause | null {
  const l = townsToRetake(realm, k.id, day).sort((x, y) => y.day - x.day || x.town.localeCompare(y.town))[0];
  const s = l ? realm.settlements[l.town] : undefined;
  if (!l || !s) return null;
  return { against: l.to, kind: "border", chance: BORDER_CHANCE(), text: `${k.name} wants ${s.name} back, taken from it by ${realm.kingdoms[l.to]?.name ?? l.to}`, aim: { kind: "border", town: s.id, kingdom: l.to } };
}

/** A kingdom that overthrew its king lately, when the deposed king is of the crown's house. */
function revolutionWarFor(realm: Realm, k: Kingdom, day: number): WarCause | null {
  const ruler = rulerOf(realm, k);
  const reigns = peekRuleState(realm)?.reigns ?? [];
  if (!ruler) return null;
  for (const b of standing(realm)) {
    if (b.id === k.id) continue;
    const now = [...reigns].reverse().find((r) => r.k === b.id && r.to === undefined);
    if (!now || (now.how !== "usurper" && now.how !== "revolution") || day - now.from > REVOLUTION_YEARS() * config.daysPerYear) continue;
    const before = [...reigns].reverse().find((r) => r.k === b.id && r.to === now.from);
    const old = before ? realm.figures[before.who] : undefined;
    if (!old?.alive || old.id === now.who) continue;
    const kin = (old.house !== undefined && old.house === houseOf(ruler)) || ruler.parents?.includes(old.id) || old.parents?.includes(ruler.id) || liveMarriages(realm).some((m) => (m.a === ruler.id && m.b === old.id) || (m.b === ruler.id && m.a === old.id));
    if (!kin) continue;
    return { against: b.id, kind: "revolution", chance: REVOLUTION_CHANCE(), text: `${k.name} will not see ${old.name}, of its own royal house, left without the throne of ${b.name}`, aim: { kind: "revolution", claimant: old.id, kingdom: b.id } };
  }
  return null;
}

/** Everything a crown might go to war for besides hate, now. At most one war of succession (a claim, restoration or revolution) at a time. */
export function warCauses(realm: Realm, k: Kingdom, day: number): WarCause[] {
  const out: WarCause[] = [];
  const succession = ongoing(realm).some((w) => w.aim && w.aim.kind !== "border");
  if (!succession) {
    const claim = claimWarFor(realm, k.id, day);
    if (claim) out.push(claim);
    const rev = revolutionWarFor(realm, k, day);
    if (rev) out.push(rev);
    for (const src of CLAIM_WAR_SOURCES) out.push(...src(realm, k, day));
  }
  const border = borderWarFor(realm, k, day);
  if (border) out.push(border);
  return out;
}

/** May this crown go to war for the cause now? Not against one it is sworn to, one already at war, or a kingdom fallen. */
export function causeOpen(realm: Realm, k: Kingdom, c: WarCause, day: number): boolean {
  const b = realm.kingdoms[c.against];
  return !!b && !b.fallen && !warOf(realm, `k:${b.id}`) && !atPeace(realm, [`k:${k.id}`], [`k:${b.id}`], day);
}

/** The hashed roll for a cause today. */
export const causeRolls = (realm: Realm, k: Kingdom, c: WarCause, day: number): boolean => unitFor(realm.seed, "war-cause", k.id, c.kind, c.against, day) < c.chance;

// ---- Peace that remembers ----

/**
 * What a won war's aim gives. A claim, restoration or revolution: the claimant is set on the throne (a new reign, `how` claim or restored), the
 * ruler driven out to the winners' capital with a claim of their own. A border: the town changes hands if the winners did not already take it.
 * Returns the words for the peace's news, or null.
 */
export function peaceAims(realm: Realm, w: War, day: number): string | null {
  const aim = w.aim;
  if (!aim || w.winner !== "attackers") return null;
  const ak = w.attackers[0]?.startsWith("k:") ? realm.kingdoms[w.attackers[0].slice(2)] : undefined;
  const bk = aim.kingdom ? realm.kingdoms[aim.kingdom] : w.defenders[0]?.startsWith("k:") ? realm.kingdoms[w.defenders[0].slice(2)] : undefined;
  if (!ak || !bk || bk.fallen) return null;
  if (aim.kind === "border") {
    const s = aim.town ? realm.settlements[aim.town] : undefined;
    if (!s || s.kingdom === ak.id || s.kingdom !== bk.id || s.kind === "capital") return null;
    capture(realm, s, ak.id, day);
    tally(realm, "border_moves");
    return `${s.name} is returned to ${ak.name}`;
  }
  const claimant = aim.claimant ? realm.figures[aim.claimant] : undefined;
  const seat = realm.settlements[bk.capital];
  if (!claimant?.alive || !seat || seat.kingdom !== bk.id || bk.ruler === claimant.id) return null;
  const old = bk.ruler ? realm.figures[bk.ruler] : undefined;
  if (old?.alive) {
    old.home = ak.capital;
    old.role = "noble";
    addRenown(old, -10);
    addDeed(old, `was driven from the throne of ${bk.name} by ${claimant.name}, with ${ak.name}'s help`);
    if (seat.leader === old.id) seat.leader = null;
    addClaim(realm, old, bk, 60, day, `was driven from the throne of ${bk.name} by ${claimant.name}, with ${ak.name}'s help`);
  }
  install(realm, seat, claimant, day, aim.kind === "restoration" ? "restored" : "claim");
  const rs = ruleStateOf(realm);
  rs.claims = rs.claims.filter((c) => !(c.who === claimant.id && c.k === bk.id));
  addRenown(claimant, 10);
  addDeed(claimant, `took the throne of ${bk.name} with the help of ${ak.name}`);
  shiftOpinion(realm, bk.id, ak.id, 15);
  tally(realm, "claim_thrones");
  const words = `${claimant.name} is set on the throne of ${bk.name}${old && old.id !== claimant.id ? `, and ${old.name} is driven out` : ""}`;
  realmNews(realm, day, seat.id, "succession", `${words}.`, 9, [claimant.name, bk.name, ak.name, ...(old ? [old.name] : [])], { why: aim.kind === "restoration" ? `${ak.name} won the war to restore ${claimant.name}` : `${ak.name} won the war for ${claimant.name}'s claim`, people: [claimant.id, ...(old ? [old.id] : [])] });
  return words;
}

/** Wars with an aim, for the admin: id, who fights for what. */
export function aimedWars(realm: Realm): Array<{ war: War; words: string }> {
  return realm.wars.filter((w) => w.aim).map((w) => {
    const aim = w.aim!;
    const claimant = aim.claimant ? realm.figures[aim.claimant]?.name : undefined;
    const town = aim.town ? realm.settlements[aim.town]?.name : undefined;
    const kingdom = aim.kingdom ? realm.kingdoms[aim.kingdom]?.name : undefined;
    const words = aim.kind === "border" ? `to take back ${town ?? "a town"} from ${kingdom ?? "its holders"}` : `to set ${claimant ?? "a claimant"} on the throne of ${kingdom ?? "a kingdom"} (${aim.kind})`;
    return { war: w, words: `${partyName(realm, w.attackers[0]!)} v ${partyName(realm, w.defenders[0]!)}: ${words}` };
  });
}

/**
 * N77's hook: while a foreign army fights to put a claimant back on this throne, the crown does not call them home as well (a won war
 * crowns them through `peaceAims`).
 */
const armyBringsBack = (realm: Realm, k: Kingdom, claimant: Figure): boolean =>
  ongoing(realm).some((w) => (w.aim?.kind === "restoration" || w.aim?.kind === "claim" || w.aim?.kind === "revolution") && w.aim.claimant === claimant.id && w.aim.kingdom === k.id);
if (!RESTORERS.includes(armyBringsBack as never)) RESTORERS.push((realm, k, claimant) => armyBringsBack(realm, k, claimant));

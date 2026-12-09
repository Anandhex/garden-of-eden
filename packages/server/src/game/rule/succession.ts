import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { unitFor, type Rng } from "../dice.js";
import { tierIndex, type Tier } from "../life.js";
import { figureRegard } from "../office/support.js";
import { crowdStore, raiseAt, rowsAt } from "../realm/crowd.js";
import { foundFaction, join, standing } from "../realm/factions.js";
import { addDeed, addRenown, killFigure, residents, titled } from "../realm/figures.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { policyOf } from "../realm/policy.js";
import { install } from "../realm/politics.js";
import type { Figure, Kingdom, Realm, Settlement } from "../realm/types.js";
import { speciesOf } from "../../world/species.js";
import { willOf } from "../kin/estate.js";
import { bodyOfKingdom, electSeats, seatSpeaker, sitting } from "./council.js";
import { noteBrokenLaw, pretenderChance, weakHold } from "./legitimacy.js";
import { addClaim, ensureRule, ruleStateOf } from "./model.js";
import { HOW_WORDS, inheritanceWords } from "./words.js";

/**
 * Succession at a capital, by the kingdom's form of rule (N75 step 1, decision 3). `successionDay` (realm/politics.ts) calls
 * `succeedAtCapital` for a kingdom's capital only; other places keep today's rule (the best standing of those who live there). It returns
 * false when nobody could be found by the form's way, and the old rule then raises someone from the crowd.
 *
 * - **crown:** the heir by the kingdom's `inheritance` law over the dead ruler's kin (children by `parents` links, then siblings, then their
 *   children): `eldest`, `eldest_son`, `chosen` (the heir the ruler named: a will where there is one, else the kin with the most standing) and
 *   `split` (the elder takes all and the younger has a claim: a kingdom is not divided in this phase). A child heir has a **regent** (their
 *   surviving parent, else the best-standing noble) who rules until they come of age (`rule/day.ts`). With no kin the best-standing noble of the
 *   court becomes the first of a new house, with little legitimacy.
 * - **elective:** the electors (the court's nobles, the heads of the kingdom's cities, the state faith's head) each back a candidate by their
 *   regard (`figureRegard`) and what coin they were offered (bribes move by `transfer` and can come out); most votes wins, a tie going to
 *   the most standing. The losers keep claims.
 * - **council:** the council's seats choose a speaker (council.ts). **church:** the clergy choose the most standing of themselves. **chief:**
 *   the strongest of the capital's grown fighters, and a rival within a rank may challenge to a duel to the death or exile.
 *
 * Everyone who takes a throne is an existing figure (kin, a noble of the court, a priest, a fighter, a councillor). Where a place's people are
 * a count and the ruler has no children, a child of the house is raised through `fromCrowd` by `houseDay`, as everyone who steps forward is.
 */
const NOT_HEIRS = new Set(["bandit", "bandit chief", "beast", "rebel", "child", "apprentice"]);

const yearsOld = (f: Figure, day: number): number => (day - f.life.bornOnDay) / config.daysPerYear;
const adultAt = (f: Figure, day: number): boolean => f.life.stage !== "young" && yearsOld(f, day) >= speciesOf(f.species).adultAge;

/** The ones who could take a throne: alive, tracked, at a place (not exiled), not a bandit or beast. */
const eligible = (f: Figure | undefined, not?: Figure): f is Figure => !!f && f.alive && !f.talks && f.home !== null && !NOT_HEIRS.has(f.role) && f.id !== not?.id;

interface Kin {
  children: Figure[];
  siblings: Figure[];
  nephews: Figure[];
}

/** A dead ruler's kin among the living figures, each group eldest first. A ruler's own children among the townsfolk rows are raised first. */
export function kinOfRuler(realm: Realm, old: Figure, day: number): Kin {
  const store = crowdStore();
  if (store && old.person && old.home && rowsAt(old.home)) {
    // Their children among the townsfolk are figures now (the heirs are raised, not made); the eldest four.
    const rows = store.people.childrenOf(old.person).filter((r) => r.death === null && !r.persona).sort((a, b) => a.born_day - b.born_day || a.id.localeCompare(b.id)).slice(0, 4);
    for (const r of rows) {
      const fig = r.figure ? realm.figures[r.figure] : raiseAt(realm, old.home, r.id, day, `was a child of ${old.name}`);
      if (fig?.alive && !fig.parents?.includes(old.id)) fig.parents = [old.id, ...(fig.parents ?? [])];
      if (fig?.alive) fig.house ??= old.house;
    }
  }
  const byBirth = (a: Figure, b: Figure) => a.life.bornOnDay - b.life.bornOnDay || a.id.localeCompare(b.id);
  const all = Object.values(realm.figures);
  const children = all.filter((f) => eligible(f, old) && f.parents?.includes(old.id)).sort(byBirth);
  const mine = new Set(old.parents ?? []);
  const siblings = mine.size > 0 ? all.filter((f) => eligible(f, old) && (f.parents ?? []).some((p) => mine.has(p)) && !f.parents?.includes(old.id)).sort(byBirth) : [];
  const sibIds = new Set(siblings.map((s) => s.id));
  const nephews = all.filter((f) => eligible(f, old) && (f.parents ?? []).some((p) => sibIds.has(p))).sort(byBirth);
  return { children, siblings, nephews };
}

/** The order of the law over kin: who comes first for the throne. */
export function lawOrder(realm: Realm, k: Kingdom, old: Figure, kin: Kin, day: number, store: WorldStore | undefined): Figure[] {
  const law = policyOf(realm, k.id, "inheritance", day);
  const sons = (xs: Figure[]) => (law === "eldest_son" ? [...xs.filter((x) => x.gender === "male"), ...xs.filter((x) => x.gender !== "male")] : xs);
  let order = [...sons(kin.children), ...sons(kin.siblings), ...sons(kin.nephews)];
  if (law === "chosen") {
    // The heir named: a will where the ruler left one, else the kin with the most standing (what a ruler's choice would have been).
    const row = store && old.person ? store.people.get(old.person) : null;
    const will = row ? willOf(row) : null;
    const named = will ? order.find((x) => x.person === will.heir) : undefined;
    const pick = named ?? [...kin.children, ...kin.siblings].sort((a, b) => standing(b) - standing(a) || a.id.localeCompare(b.id))[0];
    if (pick) order = [pick, ...order.filter((x) => x.id !== pick.id)];
  }
  return order;
}

/** The court's nobles of a kingdom (sworn to its crown, or living at its capital), adult and tracked, best standing first. */
function courtNobles(realm: Realm, k: Kingdom, day: number, not: Figure[] = []): Figure[] {
  const skip = new Set(not.map((f) => f.id));
  return Object.values(realm.figures)
    .filter((f) => eligible(f) && !skip.has(f.id) && adultAt(f, day) && (f.role === "noble" || f.role === "lord") && (f.faction === k.crown || f.home === k.capital))
    .sort((a, b) => standing(b) - standing(a) || a.id.localeCompare(b.id));
}

/** The place's residents who could rule at a pinch: the nobles first, then anyone of standing. */
function bestOfCourt(realm: Realm, k: Kingdom, s: Settlement, day: number, not: Figure[] = []): Figure | undefined {
  const skip = new Set(not.map((f) => f.id));
  return courtNobles(realm, k, day, not)[0] ?? residents(realm, s.id).filter((f) => eligible(f) && !skip.has(f.id) && adultAt(f, day) && f.role !== "priest").sort((a, b) => standing(b) - standing(a) || a.id.localeCompare(b.id))[0];
}

/** Someone who would not leave their own faction with nobody named in it (a church's only priest does not take a throne). */
function keepsAlone(realm: Realm, f: Figure): boolean {
  const fac = f.faction ? realm.factions[f.faction] : undefined;
  return !!fac && fac.kind !== "crown" && fac.dissolved === undefined && fac.members.filter((m) => m !== f.id && realm.figures[m]?.alive).length === 0;
}

/** Put the heir on the throne with the words the news will use. */
function crown(realm: Realm, k: Kingdom, s: Settlement, who: Figure, how: string, day: number, old: Figure | undefined, why: string, text: (f: Figure) => string): void {
  install(realm, s, who, day, how);
  tally(realm, "successions");
  tally(realm, `reigns_${how}`);
  realmNews(realm, day, s.id, "succession", text(who), 8, [who.name, s.name, k.name, ...(old ? [old.name] : [])], { why });
}

/**
 * Pretenders at the moment of succession: the best of those passed over, if they are ambitious and not loyal, and the new head's legitimacy
 * is under 50, raise rebels "for the crown" (a chance that grows as legitimacy falls).
 */
function rivalRises(realm: Realm, k: Kingdom, s: Settlement, head: Figure, rivals: Figure[], day: number, rng: Rng, did: string): void {
  const chance = pretenderChance(head.legit ?? 50);
  const rival = rivals.filter((r) => r.alive && r.id !== head.id && !r.talks && adultAt(r, day) && r.ambition > 0.65 && r.loyalty < 0.5).sort((a, b) => b.ambition - a.ambition || a.id.localeCompare(b.id))[0];
  if (!rival || chance <= 0 || rng() >= chance) return;
  const fac = foundFaction(realm, rng, { kind: "rebels", founder: rival, seat: s.id, creed: `${rival.name} for the crown`, why: `${rival.name} would not bow to ${head.name}, ${did}` }, day);
  for (const f of residents(realm, s.id)) if (f !== rival && f !== head && !f.talks && f.loyalty < 0.35 && rng() < 0.5) join(realm, f, fac);
  tally(realm, "pretenders");
  tally(realm, `pretenders_${weakHold(k.rule?.how)}`);
}

// ---- crown ----

function succeedCrown(realm: Realm, k: Kingdom, s: Settlement, old: Figure | undefined, day: number, rng: Rng, store: WorldStore | undefined): boolean {
  const kin = old ? kinOfRuler(realm, old, day) : { children: [], siblings: [], nephews: [] };
  const order = old ? lawOrder(realm, k, old, kin, day, store) : [];
  const heir = order[0];
  const passedOver = (heir: Figure): Figure[] => order.filter((x) => x.id !== heir.id);
  const claimOf = (x: Figure) => (kin.children.includes(x) ? 50 : kin.siblings.includes(x) ? 35 : 25);
  if (heir && old) {
    const law = policyOf(realm, k.id, "inheritance", day);
    heir.house = old.house ?? heir.house ?? old.name.split(" ").at(-1);
    for (const x of passedOver(heir)) if (adultAt(x, day)) addClaim(realm, x, k, claimOf(x) * (law === "split" ? 1.2 : 1), day, `was passed over for the throne of ${k.name}`);
    if (!adultAt(heir, day)) {
      // A child heir: the other parent if they are alive and grown, else the best-standing noble, rules in their name.
      const parent = (heir.parents ?? []).map((p) => realm.figures[p]).find((p) => p && p.id !== old.id && eligible(p) && adultAt(p, day));
      const regent = parent ?? bestOfCourt(realm, k, s, day, [heir, old]);
      if (regent) {
        const rule = ensureRule(realm, k);
        rule.regent = { for: heir.id, who: regent.id, since: day };
        crown(realm, k, s, regent, "regent", day, old, `${heir.name} is a child, and ${regent.name} was named to rule until they come of age`, (r) => `${heir.name}, a child, is heir to the throne of ${k.name} after ${old.name}; ${r.name} is regent, and rules in their name until they come of age.`);
        regent.house ??= old.house;
        return true;
      }
    }
    if (adultAt(heir, day)) {
      crown(realm, k, s, heir, "heir", day, old, `the ${heir.parents?.includes(old.id) ? "child" : "kin"} of ${old.name} the law gives it to: ${inheritanceWords(realm, k, day)}`, (f) => `${titled(f)} takes the throne of ${k.name}, after ${old.name}.`);
      rivalRises(realm, k, s, heir, passedOver(heir).length > 0 ? passedOver(heir) : courtNobles(realm, k, day, [heir]), day, rng, "who was the law's choice");
      return true;
    }
  }
  // No kin: the best-standing noble of the court founds a new house (and holds the throne weakly at first).
  const first = bestOfCourt(realm, k, s, day, old ? [old] : []);
  if (!first) return false;
  first.house = first.name.split(" ").at(-1);
  crown(realm, k, s, first, "first", day, old, `${old ? `${old.name} left no kin to take the throne, so ` : ""}the court chose the noble of most standing`, (f) => `${titled(f)} is the first of a new house on the throne of ${k.name}${old ? `, after ${old.name}, who left no heir` : ""}.`);
  rivalRises(realm, k, s, first, courtNobles(realm, k, day, [first]), day, rng, "a noble no better born than themselves");
  return true;
}

// ---- elective ----

/** The electors of an elective crown: the court's nobles, the heads of the kingdom's cities, the state faith's head; the best nine by standing. */
export function electorsOf(realm: Realm, k: Kingdom, s: Settlement, day: number, not: Figure[]): Figure[] {
  const skip = new Set(not.map((f) => f.id));
  const pool = new Map<string, Figure>();
  for (const f of courtNobles(realm, k, day, not)) pool.set(f.id, f);
  for (const c of Object.values(realm.settlements)) {
    const h = c.kingdom === k.id && c.kind === "city" && c.leader ? realm.figures[c.leader] : undefined;
    if (h && eligible(h) && !skip.has(h.id)) pool.set(h.id, h);
  }
  const faith = policyOf(realm, k.id, "state_faith");
  const head = faith && faith !== "none" ? realm.factions[faith]?.leader : undefined;
  if (head && realm.figures[head] && eligible(realm.figures[head]) && !skip.has(head)) pool.set(head, realm.figures[head]!);
  let list = [...pool.values()].sort((a, b) => standing(b) - standing(a) || a.id.localeCompare(b.id));
  // A kingdom with too few: the capital's grown people of standing make up the number.
  if (list.length < 3) {
    for (const f of residents(realm, s.id).filter((x) => eligible(x) && !skip.has(x.id) && !pool.has(x.id) && adultAt(x, day)).sort((a, b) => standing(b) - standing(a) || a.id.localeCompare(b.id))) {
      list.push(f);
      if (list.length >= 3) break;
    }
  }
  list = list.slice(0, 9);
  return list;
}

function succeedElective(realm: Realm, k: Kingdom, s: Settlement, old: Figure | undefined, day: number, rng: Rng, store: WorldStore | undefined): boolean {
  const not = old ? [old] : [];
  const electors = electorsOf(realm, k, s, day, not);
  const kin = old ? kinOfRuler(realm, old, day) : { children: [], siblings: [], nephews: [] };
  const pool = new Map<string, Figure>();
  for (const f of [...kin.children, ...kin.siblings, ...electors]) if (adultAt(f, day)) pool.set(f.id, f);
  const cands = [...pool.values()].sort((a, b) => standing(b) - standing(a) || a.id.localeCompare(b.id)).slice(0, 4);
  if (cands.length === 0 || electors.length === 0) return false;
  // Coin offered: an ambitious candidate with coin to spare gives it to electors who do not already back them (it moves by `transfer`).
  const bribed = new Map<string, Set<string>>();
  for (const c of cands) {
    if (c.ambition <= 0.6 || c.wealth < 200) continue;
    const each = Math.min(300, Math.floor(c.wealth / 4));
    for (const e of electors.filter((x) => x.id !== c.id).slice(0, 3)) {
      if (transfer(realm, `p:${c.id}`, `p:${e.id}`, each, `a gift to an elector of ${k.name}`, undefined, day) > 0) (bribed.get(c.id) ?? bribed.set(c.id, new Set()).get(c.id)!).add(e.id);
    }
  }
  const votes = new Map<string, number>(cands.map((c) => [c.id, 0] as const));
  for (const e of electors) {
    const pick = cands
      .map((c) => ({ c, s: figureRegard(realm, store, e, c, day) + (c.id === e.id ? 0.35 : 0) + (e.faction && e.faction === c.faction ? 0.15 : 0) + (bribed.get(c.id)?.has(e.id) ? 0.45 : 0) + 0.2 * unitFor(realm.seed, "elector", k.id, e.id, c.id, day) }))
      .sort((a, b) => b.s - a.s || a.c.id.localeCompare(b.c.id))[0]!;
    votes.set(pick.c.id, (votes.get(pick.c.id) ?? 0) + 1);
  }
  const ranked = [...cands].sort((a, b) => (votes.get(b.id) ?? 0) - (votes.get(a.id) ?? 0) || standing(b) - standing(a) || a.id.localeCompare(b.id));
  const winner = ranked[0]!;
  if (old && winner.parents?.includes(old.id)) winner.house = old.house ?? winner.house;
  for (const c of ranked.slice(1, 3)) addClaim(realm, c, k, kin.children.includes(c) ? 45 : 35, day, `lost the vote for the throne of ${k.name}`);
  const n = votes.get(winner.id) ?? 0;
  crown(realm, k, s, winner, "elected", day, old, `${n} of the ${electors.length} electors backed them`, (f) => `${titled(f)} was elected to the throne of ${k.name} by ${n} of its ${electors.length} electors${old ? `, after ${old.name}` : ""}.`);
  if (bribed.get(winner.id) && unitFor(realm.seed, "found-out", k.id, winner.id, day) < 0.3) {
    noteBrokenLaw(realm, k, day);
    realmNews(realm, day, s.id, "scandal", `It is whispered that ${winner.name} bought the electors' votes for the throne of ${k.name}.`, 6, [winner.name, k.name], { why: "coin was seen going to the electors before the vote" });
    tally(realm, "votes_bought");
  }
  return true;
}

// ---- church, chief, council ----

function succeedChurch(realm: Realm, k: Kingdom, s: Settlement, old: Figure | undefined, day: number): boolean {
  const faith = policyOf(realm, k.id, "state_faith");
  const fac = faith && faith !== "none" ? realm.factions[faith] : undefined;
  const clergy = new Map<string, Figure>();
  for (const id of fac?.members ?? []) {
    const f = realm.figures[id];
    if (eligible(f, old) && adultAt(f, day) && f.role === "priest") clergy.set(f.id, f);
  }
  for (const f of residents(realm, s.id)) if (eligible(f, old) && adultAt(f, day) && f.role === "priest") clergy.set(f.id, f);
  const pick = [...clergy.values()].filter((f) => !keepsAlone(realm, f) || clergy.size === 1).sort((a, b) => standing(b) + 5 * b.ambition - (standing(a) + 5 * a.ambition) || a.id.localeCompare(b.id))[0];
  if (!pick) return false;
  crown(realm, k, s, pick, "church", day, old, "the clergy chose the most standing of themselves", (f) => `${titled(f)} is chosen by the clergy to lead ${k.name}${old ? `, after ${old.name}` : ""}.`);
  return true;
}

/** A fighter's strength for a chiefship: rank, boldness, fights won, a little of the wish to rule. */
export const chiefStrength = (f: Figure): number => tierIndex(f.life.tier as Tier) * 10 + f.bravery * 6 + Math.min(10, f.life.fightsWon) * 0.5 + f.ambition * 2;

function succeedChief(realm: Realm, k: Kingdom, s: Settlement, old: Figure | undefined, day: number): boolean {
  const field = residents(realm, s.id).filter((f) => eligible(f, old) && adultAt(f, day) && !keepsAlone(realm, f)).sort((a, b) => chiefStrength(b) - chiefStrength(a) || a.id.localeCompare(b.id));
  let best = field[0];
  if (!best) return false;
  const rival = field[1];
  let how = "unchallenged";
  // A rival within a rank who wants it fights for it: one duel, the loser dead or driven out.
  if (rival && Math.abs(tierIndex(best.life.tier as Tier) - tierIndex(rival.life.tier as Tier)) <= 1 && rival.ambition > 0.5 && unitFor(realm.seed, "duel", k.id, day) < 0.6) {
    const a = chiefStrength(best);
    const b = chiefStrength(rival);
    const winner = unitFor(realm.seed, "duel-win", k.id, day) < a / (a + b) ? best : rival;
    const loser = winner === best ? rival : best;
    best = winner;
    if (unitFor(realm.seed, "duel-end", k.id, day) < 0.5) {
      killFigure(realm, loser, day, `killed in a duel for the chiefship of ${k.name}`);
      how = `killed ${loser.name} in a duel`;
    } else {
      loser.home = null;
      loser.role = "adventurer";
      addDeed(loser, `was driven out of ${k.name} after a duel for the chiefship`);
      how = `beat ${loser.name} in a duel and drove them out`;
    }
    tally(realm, "duels");
  }
  addRenown(best, 5);
  crown(realm, k, s, best, "chief", day, old, "the strongest in the hold takes the chiefship", (f) => `${titled(f)} holds the chiefship of ${k.name} by strength${how === "unchallenged" ? "" : `: ${how}`}${old ? `, after ${old.name}` : ""}.`);
  return true;
}

function succeedCouncil(realm: Realm, k: Kingdom, s: Settlement, day: number, store: WorldStore | undefined): boolean {
  const b = bodyOfKingdom(realm, k);
  // Under half its seats left: a vote for the seats first (not a late vote: it is held at once).
  if (sitting(realm, b.h).length < 3) {
    electSeats(realm, b, day, store);
    b.h.nextVote = day + (b.h.term ?? 2 * config.daysPerYear);
    ruleStateOf(realm).votes.push({ at: b.ref, due: day, held: day });
  }
  const who = seatSpeaker(realm, b, day, store);
  if (!who) return false;
  tally(realm, "successions");
  tally(realm, "reigns_council");
  void s;
  return true;
}

// ---- the entry ----

/**
 * The capital's seat is empty: fill it by the kingdom's form. Returns true if someone was seated; false leaves the old rule to raise
 * someone of the place. `rng` is the day's succession stream.
 */
export function succeedAtCapital(realm: Realm, k: Kingdom, s: Settlement, day: number, rng: Rng, store: WorldStore | undefined = crowdStore() ?? undefined): boolean {
  const rule = ensureRule(realm, k);
  const was = rule.head ? realm.figures[rule.head] : undefined;
  // A ruler who is still alive but off the throne (put out) leaves no estate: the kin law reads the dead.
  const old = was && !was.alive ? was : undefined;
  // A child on the throne under a regent: when the regent is gone the heir comes of age or a new regent is named.
  if (rule.regent) {
    const heir = realm.figures[rule.regent.for];
    delete rule.regent;
    if (heir?.alive && eligible(heir)) {
      if (adultAt(heir, day)) {
        crown(realm, k, s, heir, "heir", day, old, "the heir came of age as the regent died", (f) => `${titled(f)} takes the throne of ${k.name}, come of age.`);
        return true;
      }
      const regent = bestOfCourt(realm, k, s, day, [heir, ...(old ? [old] : [])]);
      if (regent) {
        rule.regent = { for: heir.id, who: regent.id, since: day };
        crown(realm, k, s, regent, "regent", day, old, `the regent died, and ${regent.name} was named in their place`, (r) => `${r.name} is named regent of ${k.name} for the child ${heir.name}.`);
        return true;
      }
    }
  }
  switch (rule.form) {
    case "council":
      return succeedCouncil(realm, k, s, day, store);
    case "elective":
      return succeedElective(realm, k, s, old, day, rng, store);
    case "church":
      return succeedChurch(realm, k, s, old, day) || succeedCrown(realm, k, s, old, day, rng, store);
    case "chief":
      return succeedChief(realm, k, s, old, day);
    default:
      return succeedCrown(realm, k, s, old, day, rng, store);
  }
}

/** Words for how a head came to the throne, for the admin. */
export const howWords = (how: string | undefined): string => HOW_WORDS[how ?? "appointed"] ?? how ?? "set on the throne";


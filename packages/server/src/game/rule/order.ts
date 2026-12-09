import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor } from "../dice.js";
import { pietyOf } from "../faith/piety.js";
import { FRANCHISES } from "../realm/types.js";
import { foundFaction, join } from "../realm/factions.js";
import { addDeed, addRenown, killFigure, residents, titled } from "../realm/figures.js";
import { realmNews, tally } from "../realm/log.js";
import { rulerLean } from "../realm/policy.js";
import { install } from "../realm/politics.js";
import type { Figure, Kingdom, Realm, Rule } from "../realm/types.js";
import { unrestState } from "../unrest/memory.js";
import { seasonDays } from "../weather.js";
import { churchHead, claimantOf, creedOfAim, deposeHead, mayChange, opinionsAbroad, plottersOf, priorRule, recordChange, seize, type Aim } from "./change.js";
import { LEGIT_PARTS, legitOf } from "./legitimacy.js";
import { chiefStrength } from "./succession.js";
import { ensureRule, ruleStateOf, TERM_DAYS } from "./model.js";
import { sitting } from "./council.js";
import { peekPressure, pressureSeason, pressureOf, topParts, REFUSAL_DAYS, type Parts, type Pressure } from "./pressure.js";
import { franchiseWords } from "./words.js";

/**
 * When the order changes (N77 steps 2 and 3, plans/n77-when-the-order-changes.md decision 2), each season, one change at most in the whole
 * realm and none in a kingdom that has just changed. Each season every human kingdom is weighed for each way its rule may change; a kingdom
 * whose pressures (rule/pressure.ts) are over the line rolls (hashed dice) and the strongest result of the realm is applied, with the
 * pressures it came from as its why:
 *
 * - **charter** (reform): a crown or elective crown whose ruler is weak, under strong nobles or towns, grants a council that must agree to wars
 *   (`Rule.charter`); a greedy, harsh or proud ruler may refuse it instead, which weighs on the nobles' and towns' pressures for two years;
 * - **franchise:** a council kingdom's vote widens its franchise one step after a concession to anger, narrows it after a repression;
 * - **coup:** a captain of the capital with ambition over 0.7 and an army that has lost its loyalty seizes the throne of a ruler of legitimacy under 30;
 * - **theocracy:** a church of power over 80 in a kingdom of piety over 0.75 whose ruler the church has refused takes the rule outright, and a
 *   church's rule in a kingdom whose piety fell under 0.45 is overthrown by a council or a crown;
 * - **strong man:** a council at war, with its votes split for a season, hands power to its speaker or a general "for the war" (and the
 *   strong man gives it back after the peace, or does not: their loyalty's roll);
 * - **restoration:** a claimant in exile is called back when the form that replaced theirs fails (its head under 20 legitimacy for a year);
 *   a foreign army may bring them back instead (N78 registers a hook in `RESTORERS`);
 * - **rebels with a creed:** where the crown is weak and a pressure is high, rebels found at the capital with a creed that names a form
 *   (a free council for the guilds, the freeholders or all the free; the faith's rule; the old laws). If they win their war they set it up
 *   (`takeThrone` in realm/diplomacy.ts calls `seize`); the same creeds guide a band that wins a rising at a capital (unrest/bands.ts).
 *
 * The numbers below were set from `scripts/pressure-check.ts` (seeds 1-5, ten years): the pressures' medians and highs.
 */
export const ORDER = {
  /** A crown must be at least this weak, and the nobles or the towns at least this strong, for a charter. */
  charterCrown: 20,
  charterNeed: 30,
  /** A refused charter is asked again no sooner than this. */
  refusedDays: REFUSAL_DAYS,
  /** Rebels with a form for a creed: the crown's weakness and the pressure that gives them their aim. */
  rebelCrown: 25,
  rebelTowns: 35,
  rebelPeople: 30,
  rebelChurch: 60,
  rebelOldLaws: 25,
  rebelGraceYears: 5,
  /** A coup: the ruler's legitimacy under this, the army's loyalty at or under that, the plotter's ambition over this. */
  coupLegit: 30,
  coupArmy: 60,
  coupAmbition: 0.7,
  /** A church rules: its power over this, the piety over that; a church's rule ends under this piety. */
  theocracyPower: 80,
  theocracyPiety: 0.75,
  churchFallsPiety: 0.45,
  /** A ruler whose legitimacy is under this for a year may be replaced by a claimant called back. */
  calledBackLegit: 20,
} as const;

const HUMAN = (k: Kingdom): boolean => !k.species || k.species === "human";
const standing = (realm: Realm): Kingdom[] => Object.values(realm.kingdoms).filter((k) => !k.fallen && k.rule && HUMAN(k) && realm.settlements[k.capital]?.kingdom === k.id).sort((a, b) => a.id.localeCompare(b.id));

/** What a foreign crown's army may do about a claimant (N78): a hook that returns true if it took the throne back by arms, so the crown is not called back. */
export const RESTORERS: Array<(realm: Realm, k: Kingdom, claimant: Figure, day: number) => boolean> = [];
/** Whether the church has put a ruler out of the faith (N76 step 4, if it is built): read, never required. */
export const EXCOMMUNICATED: Array<(realm: Realm, k: Kingdom, ruler: Figure) => boolean> = [];

/** A charter holds a crown up: its council is a check, and the nobles and towns have their say (legitimacy +6 while it stands). */
if (!LEGIT_PARTS.some((p) => (p as { charter?: boolean }).charter)) {
  const charterPart = Object.assign((_realm: Realm, k: Kingdom): number => (k.rule?.charter ? 6 : 0), { charter: true });
  LEGIT_PARTS.push(charterPart);
}

const ruler = (realm: Realm, k: Kingdom): Figure | undefined => (k.ruler ? realm.figures[k.ruler] : undefined);
const atWarNow = (realm: Realm, k: Kingdom) => realm.wars.filter((w) => w.end === undefined && [...w.attackers, ...w.defenders].includes(`k:${k.id}`));
const sayWhy = (p: Pressure, keys: Array<keyof Pressure & ("crown" | "nobles" | "towns" | "people" | "church" | "army")>): { text: string; parts: Parts } => {
  const parts = topParts(p, keys, 3);
  return { text: parts.map(([w, n]) => `${w} ${n}`).join(", "), parts };
};
const isExcommunicated = (realm: Realm, k: Kingdom, f: Figure): boolean => EXCOMMUNICATED.some((h) => h(realm, k, f)) || !!(f as { excommunicated?: number }).excommunicated;

// ---- charters ----

function refuseCharter(realm: Realm, k: Kingdom, f: Figure, day: number, p: Pressure): void {
  (ruleStateOf(realm).refused ??= {})[k.id] = day;
  tally(realm, "charters_refused");
  const why = sayWhy(p, ["crown", "nobles", "towns"]);
  realmNews(realm, day, k.capital, "politics", `${titled(f)} refuses the charter the nobles and the guilds of ${k.name} asked for: the council they wanted will not sit.`, 6, [f.name, k.name], { why: `${why.text}; the ruler would not share the throne` });
}

export function grantCharter(realm: Realm, k: Kingdom, f: Figure, day: number, p: Pressure): void {
  const rule = ensureRule(realm, k);
  const why = sayWhy(p, ["crown", p.nobles >= p.towns ? "nobles" : "towns"]);
  rule.charter = true;
  rule.franchise = p.nobles >= p.towns ? "nobles" : "guilds";
  rule.term = TERM_DAYS;
  delete rule.seats;
  delete rule.nextVote;
  const was = { form: rule.form, ...(rule.franchise ? { franchise: rule.franchise } : {}) };
  rule.since = day;
  rule.why = `${titled(f)} granted a charter to ${franchiseWords(rule.franchise)}: ${why.text}`;
  f.legit = legitOf(realm, k, f, day);
  recordChange(realm, k, { day, kind: "charter", from: rule.form, to: rule.form, why: rule.why, parts: why.parts, was });
  tally(realm, "charters_granted");
  realmNews(realm, day, k.capital, "politics", `${titled(f)} grants a charter to ${k.name}: a council voted by ${franchiseWords(rule.franchise)} must now agree to its wars.`, 7, [f.name, k.name], { why: why.text });
}

// ---- the franchise ----

/** The council's seats vote on moving the franchise: nobles resist widening, those they would let in resist narrowing. Returns the count. */
function franchiseVote(realm: Realm, k: Kingdom, widen: boolean, day: number): { yes: number; no: number } {
  const seats = sitting(realm, k.rule!);
  let yes = 0;
  for (const s of seats) {
    const noble = s.role === "noble" || s.role === "lord" || s.role === "captain";
    const want = widen ? (noble ? 0.3 : 0.75) : noble ? 0.75 : 0.3;
    if (unitFor(realm.seed, "franchise-vote", k.id, s.id, day) < want) yes++;
  }
  return { yes, no: seats.length - yes };
}

export function stepFranchise(realm: Realm, k: Kingdom, widen: boolean, day: number, p: Pressure, why: string, o: { decree?: boolean; extraYes?: number } = {}): boolean {
  const rule = k.rule!;
  const at = FRANCHISES.indexOf(rule.franchise ?? "guilds");
  const next = FRANCHISES[at + (widen ? 1 : -1)];
  if (!next) return false;
  const v = o.decree ? { yes: 1, no: 0 } : franchiseVote(realm, k, widen, day);
  v.yes += o.extraYes ?? 0;
  if (v.yes <= v.no) return false;
  const was = { form: rule.form, franchise: rule.franchise ?? ("guilds" as const), ...(rule.charter ? { charter: true } : {}) };
  rule.franchise = next;
  rule.since = day;
  rule.why = why;
  const parts = sayWhy(p, widen ? ["people", "crown"] : ["nobles", "people"]);
  recordChange(realm, k, { day, kind: widen ? "franchise_widened" : "franchise_narrowed", from: `${rule.form}:${was.franchise}`, to: `${rule.form}:${next}`, why, parts: parts.parts, was });
  tally(realm, widen ? "franchise_widened" : "franchise_narrowed");
  realmNews(realm, day, k.capital, "vote", `The council of ${k.name} ${widen ? "widens" : "narrows"} who may vote to ${franchiseWords(next)}${o.decree ? ", by decree" : `, by ${v.yes} votes to ${v.no}`}.`, 6, [k.name], { why: `${why} (${parts.text})` });
  return true;
}

// ---- the candidates ----

export interface Cand {
  k: Kingdom;
  kind: string;
  score: number;
  run: () => boolean;
}

const roll = (realm: Realm, salt: string, k: Kingdom, day: number, extra = ""): number => unitFor(realm.seed, `order-${salt}`, k.id, day, extra);

export function charterCand(realm: Realm, k: Kingdom, day: number, p: Pressure): Cand | null {
  const rule = k.rule!;
  const f = ruler(realm, k);
  if ((rule.form !== "crown" && rule.form !== "elective") || rule.charter || !f?.alive || k.founded?.how === "player") return null;
  const refused = ruleStateOf(realm).refused?.[k.id];
  if (refused !== undefined && day - refused < ORDER.refusedDays) return null;
  const petition = (ruleStateOf(realm).petitions?.[k.id] ?? []).filter((x) => day - x.day <= 2 * seasonDays()).reduce((a, x) => a + x.weight, 0);
  const need = Math.max(p.nobles, p.towns) + petition;
  if (p.crown < ORDER.charterCrown || need < ORDER.charterNeed) return null;
  const chance = Math.min(0.5, (p.crown - 20) / 150 + (need - 30) / 150);
  if (roll(realm, "charter", k, day) >= chance) return null;
  const lean = rulerLean(realm, k, f);
  const refuse = Math.max(0.1, Math.min(0.8, 0.1 + 0.35 * lean.harsh + 0.3 * lean.proud + 0.25 * lean.greedy - (f.legit !== undefined && f.legit < 30 ? 0.2 : 0)));
  if (roll(realm, "charter-ask", k, day) < refuse) return { k, kind: "charter-refused", score: -1, run: () => (refuseCharter(realm, k, f, day, p), false) };
  return { k, kind: "charter", score: 3 + need / 50, run: () => (grantCharter(realm, k, f, day, p), true) };
}

export function franchiseCand(realm: Realm, k: Kingdom, day: number, p: Pressure): Cand | null {
  const rule = k.rule!;
  if (rule.form !== "council" && !rule.charter) return null;
  const seats = sitting(realm, rule);
  if (seats.length < 3) return null;
  const answers = (unrestState(realm).responses ?? []).filter((r) => r.kingdom === k.id && day - r.day <= seasonDays());
  const conceded = answers.some((r) => r.response === "concede") && p.people >= 25;
  const repressed = answers.some((r) => r.response === "repress") && realm.news.some((n) => n.kind === "revolt" && day - n.day <= config.daysPerYear && n.at && realm.settlements[n.at]?.kingdom === k.id);
  const widen = conceded || (p.people >= 45 && roll(realm, "widen", k, day) < 0.3);
  const narrow = !widen && (repressed || (p.nobles >= 55 && p.people < 25 && roll(realm, "narrow", k, day) < 0.2));
  if (!widen && !narrow) return null;
  const why = widen ? `${conceded ? "the crown's answer to unrest was to give way" : "the people's anger"}` : `${repressed ? "a rising was put down and the council took the lesson" : "the nobles are strong and the people quiet"}`;
  return { k, kind: widen ? "franchise_widened" : "franchise_narrowed", score: 2, run: () => stepFranchise(realm, k, widen, day, p, why) };
}

export function coupCand(realm: Realm, k: Kingdom, day: number, p: Pressure): Cand | null {
  const f = ruler(realm, k);
  const rs = ruleStateOf(realm);
  const plot = rs.plots?.[k.id];
  const weak = !!f?.alive && (f.legit ?? 50) < ORDER.coupLegit && p.army <= ORDER.coupArmy;
  if (!weak) {
    if (plot) delete rs.plots![k.id];
    return null;
  }
  // A plot is hatched one season and strikes the next, so that someone it sounds out (the player, in the army) may join it or put it down.
  const plotter = plot ? realm.figures[plot.who] : plottersOf(realm, k).find((x) => x.ambition > ORDER.coupAmbition && x.loyalty < 0.6);
  if (!plotter?.alive || plotter.home === null) {
    if (plot) delete rs.plots![k.id];
    return null;
  }
  if (!plot) {
    const chance = 0.3 + (ORDER.coupLegit - (f!.legit ?? 50)) / 100;
    if (roll(realm, "coup", k, day, plotter.id) < chance) (rs.plots ??= {})[k.id] = { who: plotter.id, day };
    return null;
  }
  if (day - plot.day < seasonDays()) return null;
  return {
    k,
    kind: "coup",
    score: 5,
    run: () => {
      const why = sayWhy(p, ["crown", "army"]);
      const asked = ruleStateOf(realm).plots?.[k.id];
      // The player holds a post in the army and was asked to join or refuse (step 4): a refusal puts the plot down.
      if (asked && asked.who === plotter.id && asked.answer === "refuse") {
        delete ruleStateOf(realm).plots![k.id];
        tally(realm, "coups_foiled");
        realmNews(realm, day, k.capital, "politics", `A plot to seize the throne of ${k.name} was laid before the watch and put down: ${plotter.name} is taken.`, 6, [plotter.name, k.name], { why: `${why.text}; one of those asked refused and told` });
        addDeed(plotter, `plotted against ${f.name} and was caught`);
        plotter.home = null;
        return false;
      }
      const old = f;
      const council = k.rule!.form === "council";
      // In a council a coup ends the council: a crown, or rarely a chiefdom (the Protector).
      const aim: Aim = { form: council && roll(realm, "protector", k, day) < 0.25 ? "chief" : council ? "crown" : k.rule!.form === "chief" ? "chief" : "crown" };
      if (old.alive && roll(realm, "coup-kill", k, day) < 0.5) killFigure(realm, old, day, `killed when ${plotter.name} seized the throne of ${k.name}`, { killer: plotter.id });
      seize(realm, k, { kind: "coup", aim, leader: plotter, by: `${plotter.name}'s coup`, day, why: `${plotter.name} had the soldiers' loyalty, and ${titled(old)} had lost the throne's: ${why.text}`, parts: why.parts });
      const head = ruler(realm, k);
      if (head) head.legit = Math.min(head.legit ?? 20, 25);
      delete ruleStateOf(realm).plots?.[k.id];
      return true;
    },
  };
}

export function theocracyCand(realm: Realm, k: Kingdom, day: number, p: Pressure): Cand | null {
  const rule = k.rule!;
  const f = ruler(realm, k);
  if (rule.form === "church" || !f?.alive) return null;
  const piety = pietyOf(realm, k.id);
  if (p.church <= ORDER.theocracyPower || piety <= ORDER.theocracyPiety) return null;
  // The ruler is out of the church's favour: refused its crown, excommunicated (N76, where that exists), or too weak to refuse it.
  if (!(rule.crowned === "refused" || isExcommunicated(realm, k, f) || (f.legit ?? 50) < 45)) return null;
  if (!churchHead(realm, k, day)) return null;
  if (roll(realm, "theocracy", k, day) >= 0.35) return null;
  return {
    k,
    kind: "theocracy",
    score: 4,
    run: () => {
      const why = sayWhy(p, ["church", "crown"]);
      const head = churchHead(realm, k, day);
      if (!head) return false;
      const was = priorRule(realm, k);
      void was;
      seize(realm, k, { kind: "revolution", aim: { form: "church" }, leader: head, by: `${head.name} and the clergy`, day, why: `the church held ${p.church} of 100 of the kingdom's power, its people were pious (${pietyOf(realm, k.id).toFixed(2)}), and ${titled(f)} had lost its favour: ${why.text}`, parts: why.parts });
      tally(realm, "theocracies");
      return true;
    },
  };
}

export function churchFallsCand(realm: Realm, k: Kingdom, day: number, p: Pressure): Cand | null {
  const rule = k.rule!;
  if (rule.form !== "church") return null;
  const piety = pietyOf(realm, k.id);
  if (piety >= ORDER.churchFallsPiety || roll(realm, "church-falls", k, day) >= 0.5) return null;
  return {
    k,
    kind: "church_fall",
    score: 4,
    run: () => {
      const head = ruler(realm, k);
      const council = p.towns >= p.nobles;
      const lead = residents(realm, k.capital).filter((f) => f.id !== head?.id && !f.talks && f.life.stage !== "young" && (council ? ["merchant", "guildmaster", "noble"] : ["noble", "lord"]).includes(f.role)).sort((a, b) => b.ambition - a.ambition || a.id.localeCompare(b.id))[0];
      if (!lead) return false;
      const franchise = priorRule(realm, k).franchise ?? "guilds";
      const aim: Aim = council ? { form: "council", franchise } : { form: "crown" };
      if (head?.alive) head.role = "priest";
      seize(realm, k, { kind: "revolution", aim, leader: lead, by: `${lead.name} and those who had lost their faith`, day, why: `piety fell to ${piety.toFixed(2)} and the people would no longer be ruled by the church` });
      tally(realm, "church_falls");
      return true;
    },
  };
}

export function strongmanCand(realm: Realm, k: Kingdom, day: number, p: Pressure): Cand | null {
  const rule = k.rule!;
  if (rule.form !== "council" || ruleStateOf(realm).strongmen?.[k.id]) return null;
  const war = atWarNow(realm, k).find((w) => day - w.start >= seasonDays());
  const seats = sitting(realm, rule);
  if (!war || seats.length < 3 || k.weariness < 20) return null;
  // The council votes on handing the war to one man: its seats split on it.
  let yes = 0;
  for (const s of seats) if (unitFor(realm.seed, "strongman-vote", k.id, s.id, day) < 0.25 + k.weariness / 150 + (s.bravery - 0.5) * 0.2) yes++;
  if (yes <= seats.length - yes) return null;
  return {
    k,
    kind: "strongman",
    score: 3,
    run: () => {
      const speaker = rule.speaker ? realm.figures[rule.speaker] : undefined;
      const general = residents(realm, k.capital).filter((f) => f.role === "captain" && !f.talks && f.life.stage !== "young").sort((a, b) => chiefStrength(b) - chiefStrength(a) || a.id.localeCompare(b.id))[0];
      const pick = general && (!speaker?.alive || chiefStrength(general) > chiefStrength(speaker)) ? general : speaker?.alive ? speaker : general;
      if (!pick) return false;
      const was = { form: rule.form, ...(rule.franchise ? { franchise: rule.franchise } : {}) };
      const why = `the war with ${war.attackers[0]!.startsWith("k:") && war.attackers[0] !== `k:${k.id}` ? (realm.kingdoms[war.attackers[0]!.slice(2)]?.name ?? "its enemy") : "its enemy"} went on, and the council split ${yes} to ${seats.length - yes} on who should lead it`;
      for (const key of ["seats", "speaker", "nextVote", "charter"] as const) delete rule[key];
      rule.form = "chief";
      rule.since = day;
      rule.why = `${pick.name} was given the rule for the war: ${why}`;
      install(realm, realm.settlements[k.capital]!, pick, day, "chief");
      addRenown(pick, 10);
      addDeed(pick, `was given the rule of ${k.name} for the war`);
      (ruleStateOf(realm).strongmen ??= {})[k.id] = { day, war: war.id };
      recordChange(realm, k, { day, kind: "strongman", from: "council", to: "chief", why: rule.why, parts: topParts(p, ["people", "crown"], 2), was });
      tally(realm, "strongmen");
      realmNews(realm, day, k.capital, "crown", `The council of ${k.name} hands the rule to ${titled(pick)} for the war, ${yes} votes to ${seats.length - yes}.`, 8, [pick.name, k.name], { why });
      return true;
    },
  };
}

export function restorationCand(realm: Realm, k: Kingdom, day: number, p: Pressure): Cand | null {
  const rs = ruleStateOf(realm);
  const f = ruler(realm, k);
  const low = rs.lowSince?.[k.id];
  if (!f?.alive || low === undefined || day - low < config.daysPerYear) return null;
  const claimant = claimantOf(realm, k);
  // Only a form that replaced theirs: the kingdom has changed by force (a coup, a revolution, a strong man) since.
  const changed = (rs.changes ?? []).some((c) => c.k === k.id && ["revolution", "coup", "strongman", "theocracy"].includes(c.kind));
  if (!claimant || !changed) return null;
  if (RESTORERS.some((h) => h(realm, k, claimant, day))) return null;
  if (roll(realm, "restore", k, day) >= 0.5) return null;
  return {
    k,
    kind: "restoration",
    score: 6,
    run: () => {
      const rule = ensureRule(realm, k);
      const seat = realm.settlements[k.capital]!;
      const was = { form: rule.form, ...(rule.franchise ? { franchise: rule.franchise } : {}), ...(rule.charter ? { charter: true } : {}) };
      const prior = priorRule(realm, k);
      const old = f;
      deposeHead(realm, k, old, claimant, day, 30);
      rule.form = prior.form === "council" ? "crown" : prior.form;
      rule.since = day;
      const why = `${old.name}'s rule failed (legitimacy ${old.legit ?? 0} for a year), and ${claimant.name} was called back: ${topParts(p, ["crown", "people"], 2).map(([w, n]) => `${w} ${n}`).join(", ")}`;
      rule.why = why;
      for (const key of ["seats", "speaker", "nextVote", "franchise", "charter", "term"] as const) delete rule[key];
      install(realm, seat, claimant, day, "heir");
      addRenown(claimant, 15);
      addDeed(claimant, `was called back to the throne of ${k.name}`);
      delete rs.lowSince?.[k.id];
      recordChange(realm, k, { day, kind: "restoration", from: was.form, to: rule.form, why, parts: topParts(p, ["crown", "people"], 2), was });
      opinionsAbroad(realm, k, rule.form, -1);
      tally(realm, "restorations");
      realmNews(realm, day, seat.id, "crown", `${titled(claimant)} is called back to the throne of ${k.name}, and ${old.name} is put out: the old line is restored.`, 9, [claimant.name, k.name, old.name], { why });
      return true;
    },
  };
}

// ---- rebels with a creed ----

const rebelsOut = (realm: Realm, k: Kingdom): boolean => Object.values(realm.factions).some((f) => f.kind === "rebels" && f.dissolved === undefined && f.seat === k.capital);

/** The aim a weak crown's rebels would take up, from the pressures (the strongest of them), or null. */
export function rebelAim(realm: Realm, k: Kingdom, p: Pressure): { aim: Aim; why: string; keys: Array<"crown" | "nobles" | "towns" | "people" | "church"> } | null {
  if (p.crown < ORDER.rebelCrown) return null;
  const piety = pietyOf(realm, k.id);
  const options: Array<{ score: number; aim: Aim; why: string; keys: Array<"crown" | "nobles" | "towns" | "people" | "church"> }> = [];
  if (p.towns >= ORDER.rebelTowns && p.people >= 25) options.push({ score: p.towns + p.crown / 2, aim: { form: "council", franchise: "guilds" }, why: "the towns are strong and the crown is weak", keys: ["crown", "towns"] });
  if (p.people >= ORDER.rebelPeople) options.push({ score: p.people + p.crown / 2, aim: { form: "council", franchise: k.laws.serfdom || k.laws.slavery ? "all_free" : "freeholders", ...(k.laws.serfdom || k.laws.slavery ? { free: true } : {}) }, why: "the people are angry and the crown is weak", keys: ["crown", "people"] });
  if (p.church >= ORDER.rebelChurch && piety >= 0.6 && churchHead(realm, k, realm.day)) options.push({ score: p.church + p.crown / 2, aim: { form: "church" }, why: "the church is strong in a pious land and the crown is weak", keys: ["crown", "church"] });
  const prior = priorRule(realm, k);
  if (prior.form !== (k.rule?.form ?? "crown") && p.crown >= ORDER.rebelOldLaws + 5 && (ruleStateOf(realm).changes ?? []).some((c) => c.k === k.id)) options.push({ score: 20 + p.crown / 2, aim: { form: "old" }, why: "many want the old laws back", keys: ["crown"] });
  return options.sort((a, b) => b.score - a.score)[0] ?? null;
}

export function foundRebelCreed(realm: Realm, k: Kingdom, day: number, p: Pressure): boolean {
  // A rule that has only just changed (five years) breeds no new creed of rebels: the new head is weak, but the people give it time.
  if (rebelsOut(realm, k) || !mayChange(realm, k, day) || day - (k.rule?.since ?? 0) < ORDER.rebelGraceYears * config.daysPerYear) return false;
  const pick = rebelAim(realm, k, p);
  const f = ruler(realm, k);
  if (!pick || !f?.alive) return false;
  const chance = 0.2 * Math.min(1, (pick.keys.reduce((a, x) => a + p[x], 0) / 160)) * ((f.legit ?? 50) < 45 ? 1.3 : 0.7);
  if (roll(realm, "rebels", k, day) >= chance) return false;
  const roles = pick.aim.form === "church" ? ["priest"] : pick.aim.form === "council" && pick.aim.franchise === "guilds" ? ["merchant", "guildmaster"] : pick.aim.form === "council" ? ["merchant", "smith", "noble", "innkeeper"] : ["noble", "lord"];
  const pool = Object.values(realm.figures).filter((x) => x.alive && x.home && realm.settlements[x.home]?.kingdom === k.id && !x.talks && x.life.stage !== "young" && x.id !== f.id && roles.includes(x.role) && x.ambition > 0.4).sort((a, b) => b.ambition - a.ambition || a.id.localeCompare(b.id));
  const founder = pool[0];
  if (!founder) return false;
  const creed = creedOfAim(pick.aim, founder.name, k.name);
  const rng = streamFor(realm.seed, "order-rebels", k.id, day);
  const fac = foundFaction(realm, rng, { kind: "rebels", founder, seat: k.capital, creed, why: `${pick.why}: ${topParts(p, pick.keys, 2).map(([w, n]) => `${w} ${n}`).join(", ")}` }, day);
  for (const x of pool.slice(1, 5)) if (x.loyalty < 0.6) join(realm, x, fac);
  for (const x of residents(realm, k.capital)) if (x !== founder && x.id !== f.id && !x.talks && x.loyalty < 0.35 && rng() < 0.5) join(realm, x, fac);
  tally(realm, "rebels_with_a_creed");
  realmNews(realm, day, k.capital, "faction", `${founder.name} raises rebels in ${k.name} for ${creed.replace(/^[A-Z][^ ]* [A-Z][^ ]* for the crown$/, "the crown")}.`, 6, [founder.name, k.name], { why: pick.why });
  return true;
}

// ---- strong men give the rule back ----

export function handBacks(realm: Realm, day: number): void {
  const rs = ruleStateOf(realm);
  for (const [kid, s] of Object.entries(rs.strongmen ?? {}).sort((a, b) => a[0].localeCompare(b[0]))) {
    const k = realm.kingdoms[kid];
    const war = realm.wars.find((w) => w.id === s.war);
    if (!k || k.fallen || k.rule?.form !== "chief") {
      delete rs.strongmen![kid];
      continue;
    }
    if (war && war.end === undefined) continue;
    const head = ruler(realm, k);
    if (!head?.alive) {
      delete rs.strongmen![kid];
      continue;
    }
    // The war is over: their loyalty's roll. A loyal strong man gives the rule back; the rest keep it.
    delete rs.strongmen![kid];
    const prior = priorRule(realm, k);
    if (unitFor(realm.seed, "strongman-back", k.id, head.id) < head.loyalty && prior.form === "council") {
      const rule = k.rule!;
      const was = { form: rule.form };
      rule.form = "council";
      rule.franchise = prior.franchise ?? "guilds";
      rule.since = day;
      rule.why = `${head.name} gave the rule back to the council when the war was over`;
      rule.term = TERM_DAYS;
      for (const key of ["seats", "nextVote", "speaker"] as const) delete rule[key];
      delete head.style;
      recordChange(realm, k, { day, kind: "handback", from: "chief", to: "council", why: rule.why, was });
      tally(realm, "strongmen_gave_back");
      realmNews(realm, day, k.capital, "politics", `${titled(head)} gives the rule of ${k.name} back to its council now that the war is over.`, 7, [head.name, k.name], { why: "the strong man was loyal to the council that gave it" });
    } else {
      tally(realm, "strongmen_kept");
      realmNews(realm, day, k.capital, "scandal", `The war is over, and ${titled(head)} does not give the rule of ${k.name} back to its council.`, 7, [head.name, k.name], { why: "the strong man liked the rule" });
    }
  }
}

/** How long each head has been under 20 legitimacy (a year of it may bring a claimant back). */
export function trackLow(realm: Realm, day: number): void {
  const rs = ruleStateOf(realm);
  const low = (rs.lowSince ??= {});
  for (const k of standing(realm)) {
    const f = ruler(realm, k);
    if (f?.alive && (f.legit ?? 50) < ORDER.calledBackLegit) low[k.id] ??= day;
    else delete low[k.id];
  }
}

/** The season's order: pressures worked out, a strong man's handing back, the rebels with a creed, and the one change of the realm, if any. */
export function orderDay(realm: Realm, day: number, store?: WorldStore): void {
  if (day % seasonDays() !== 0) return;
  pressureSeason(realm, day, store);
  trackLow(realm, day);
  // A hard season for the realm's rule: only one change is allowed, so the candidates are ranked and the best taken.
  const cands: Cand[] = [];
  for (const k of standing(realm)) {
    const p = peekPressure(realm, k.id) ?? pressureOf(realm, k, day, store);
    const immune = !mayChange(realm, k, day);
    // A refusal is not a change: it is told at once.
    const charter = charterCand(realm, k, day, p);
    if (charter && charter.kind === "charter-refused") charter.run();
    else if (charter && !immune) cands.push(charter);
    if (immune) continue;
    for (const c of [franchiseCand(realm, k, day, p), coupCand(realm, k, day, p), theocracyCand(realm, k, day, p), churchFallsCand(realm, k, day, p), strongmanCand(realm, k, day, p), restorationCand(realm, k, day, p)]) if (c) cands.push(c);
    foundRebelCreed(realm, k, day, p);
  }
  handBacks(realm, day);
  cands.sort((a, b) => b.score - a.score || a.k.id.localeCompare(b.k.id) || a.kind.localeCompare(b.kind));
  for (const c of cands) {
    if (!mayChange(realm, c.k, day)) continue;
    if (c.run()) break;
  }
}

/** A ruler's form word for the player's panels: "a crown under a charter". */
export const formLine = (rule: Rule): string => `${rule.form === "council" ? "a council" : rule.form === "church" ? "a church's rule" : rule.form === "chief" ? "a chiefdom" : rule.form === "elective" ? "an elected crown" : "a hereditary crown"}${rule.charter ? " under a charter" : ""}`;

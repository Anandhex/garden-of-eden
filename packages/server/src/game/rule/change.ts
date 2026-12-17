import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { churchOf } from "../faith/power.js";
import { unrestState } from "../unrest/memory.js";
import { addDeed, addRenown, residents, titled } from "../realm/figures.js";
import { distance } from "../realm/generate.js";
import { realmNews, tally } from "../realm/log.js";
import { install } from "../realm/politics.js";
import type { Figure, Kingdom, Realm, Rule, RuleForm } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { succeedAtCapital } from "./succession.js";
import { addClaim, bornRule, claimsOn, ensureRule, ruleStateOf, TERM_DAYS, type Change } from "./model.js";
import { franchiseWords, FORM_NAME } from "./words.js";
import type { Parts } from "./pressure.js";

/**
 * What a change of rule does (N77 step 3, decision 3): the same code for every kind. `Kingdom.rule` is set with `since` and `why`; the old
 * head, if alive, is driven out with a claim on the throne (a dead one's eldest child has one); a new reign begins (`install`: the laws are
 * weighed again by the new head's lean); serfs or slaves are freed where the creed says so; opinions abroad move (crowns dislike a kingdom that
 * overthrew its king, councils like it); and the news goes out everywhere with its why, importance 9 for a revolution (N68 makes a legend of it).
 * Changes are rare by rule: at most one in a season in the whole realm, and a kingdom that has just changed is immune for two years.
 */
export const IMMUNE_DAYS = 2 * config.daysPerYear;

/** What a rising or a band of rebels means to bring about (decision 2, "Revolution"): carried by its creed, in its words. */
export interface Aim {
  /** `old`: the form before the last change. */
  form: RuleForm | "old";
  franchise?: NonNullable<Rule["franchise"]>;
  /** The unfree are freed (a council of all the free). */
  free?: boolean;
}

const FRANCHISE_WORDS: Record<NonNullable<Rule["franchise"]>, string> = { nobles: "the nobles", guilds: "the guilds", freeholders: "the freeholders", all_free: "all the free" };

/** The creed that carries an aim, in words ("a free council for the guilds of Kingswick"). A crown's names who is for it. */
export function creedOfAim(aim: Aim, who: string, kingdom: string): string {
  switch (aim.form) {
    case "council":
      return `a free council for ${FRANCHISE_WORDS[aim.franchise ?? "guilds"]} of ${kingdom}${aim.free ? ", and the unfree freed" : ""}`;
    case "church":
      return `the faith's rule in ${kingdom}`;
    case "old":
      return `the old laws of ${kingdom}`;
    default:
      return `${who} for the crown`;
  }
}

/** The aim a creed carries; any creed that names none is for the crown (the old rebels' and pretenders' creeds are). */
export function aimOfCreed(creed: string): Aim {
  const c = creed.toLowerCase();
  if (/free council/.test(c)) {
    const franchise = /all the free/.test(c) ? "all_free" : /freeholders/.test(c) ? "freeholders" : /nobles/.test(c) ? "nobles" : "guilds";
    return { form: "council", franchise, ...(/unfree freed/.test(c) || franchise === "all_free" ? { free: true } : {}) };
  }
  if (/faith's rule/.test(c)) return { form: "church" };
  if (/old laws/.test(c)) return { form: "old" };
  return { form: "crown" };
}

/** Is a kingdom's change of rule allowed now: not within two years of its last, and one a season in the whole realm. */
export function mayChange(realm: Realm, k: Kingdom, day: number): boolean {
  const rs = ruleStateOf(realm);
  if ((rs.immune?.[k.id] ?? -1) > day) return false;
  // A kingdom whose form has changed twice in ten years is tired of it: what it has now it keeps until the older change is ten years gone
  // (N77's order-changes: ten-year runs saw a council hand the rule to a strong man for a war twice, with a coup between).
  const decade = 10 * config.daysPerYear;
  const recent = (rs.changes ?? []).filter((c) => c.k === k.id && c.kind !== "handback" && c.from !== c.to && !c.kind.startsWith("franchise") && day - c.day < decade);
  if (recent.length >= 2) return false;
  return rs.lastChange === undefined || day - rs.lastChange >= seasonDays();
}

/** Note a change: kept (the newest 120), the kingdom immune for two years, the realm's season used, and counted. */
export function recordChange(realm: Realm, k: Kingdom, c: Omit<Change, "k">): void {
  const rs = ruleStateOf(realm);
  (rs.changes ??= []).push({ k: k.id, ...c });
  if (rs.changes.length > 120) rs.changes.splice(0, rs.changes.length - 120);
  (rs.immune ??= {})[k.id] = c.day + IMMUNE_DAYS;
  rs.lastChange = c.day;
  tally(realm, "order_changes");
  tally(realm, `change_${c.kind}`);
}

/** How a kingdom was ruled before its last change of form (or its born form), for "the old laws". */
export function priorRule(realm: Realm, k: Kingdom): NonNullable<Change["was"]> {
  const last = [...(ruleStateOf(realm).changes ?? [])].reverse().find((c) => c.k === k.id && c.was && c.was.form !== ensureRule(realm, k).form);
  if (last?.was) return last.was;
  const born = bornRule(realm, k);
  return { form: born.form, ...(born.franchise ? { franchise: born.franchise } : {}) };
}

/** Crowns fear a kingdom that threw its king down and councils like it; a restoration is the other way. Opinion moves, clamped. */
export function opinionsAbroad(realm: Realm, k: Kingdom, to: RuleForm, direction: 1 | -1): void {
  for (const o of Object.values(realm.kingdoms)) {
    if (o.id === k.id || o.fallen) continue;
    const councilish = (o.rule?.form ?? "crown") === "council";
    const d = (councilish ? 6 : -6) * direction * (to === "council" ? 1.5 : 1);
    o.opinion[k.id] = Math.max(-100, Math.min(100, (o.opinion[k.id] ?? 0) + d));
  }
}

/** A revolution that sets up a council of all the free frees the unfree (N58/N59's manumission, in full). */
export function freeTheUnfree(realm: Realm, k: Kingdom, day: number): void {
  const st = unrestState(realm);
  (st.manumit ??= {})[k.id] = day;
  (st.manumitAll ??= {})[k.id] = true;
  if (k.laws.serfdom || k.laws.slavery) tally(realm, "bondage_ended");
  k.laws = { slavery: false, serfdom: false };
}

/** Send a deposed ruler abroad (alive) to the nearest other kingdom's capital, with a claim; or give a dead one's child the claim. */
export function deposeHead(realm: Realm, k: Kingdom, old: Figure | undefined, by: Figure | null, day: number, claim = 60): void {
  const seat = realm.settlements[k.capital];
  if (!old || old.id === by?.id || !seat) return;
  if (old.alive) {
    const refuge = Object.values(realm.kingdoms)
      .filter((o) => o.id !== k.id && !o.fallen && realm.settlements[o.capital]?.kingdom === o.id)
      .sort((a, b) => distance(realm, a.capital, seat.id) - distance(realm, b.capital, seat.id) || a.id.localeCompare(b.id))[0];
    old.home = refuge?.capital ?? null;
    old.role = "noble";
    delete old.style;
    addRenown(old, -10);
    addDeed(old, `was driven from the throne of ${k.name}${by ? ` by ${by.name}` : ""}`);
    if (seat.leader === old.id) seat.leader = null;
    addClaim(realm, old, k, claim, day, `was driven from the throne of ${k.name}${by ? ` by ${by.name}` : ""}`);
  } else {
    const heir = Object.values(realm.figures).filter((f) => f.alive && f.parents?.includes(old.id)).sort((a, b) => a.life.bornOnDay - b.life.bornOnDay || a.id.localeCompare(b.id))[0];
    if (heir) addClaim(realm, heir, k, Math.round(claim * 0.7), day, `is the child of ${old.name}, who was cast down in ${k.name}`);
  }
}

/** The head of a church that may rule: the leader of its faction, else its best-standing priest, alive and grown. */
export function churchHead(realm: Realm, k: Kingdom, day: number): Figure | undefined {
  const id = churchOf(realm, k, day);
  const fac = id ? realm.factions[id] : undefined;
  const lead = fac?.leader ? realm.figures[fac.leader] : undefined;
  if (lead?.alive && lead.life.stage !== "young" && !lead.talks) return lead;
  return fac?.members.map((m) => realm.figures[m]).filter((f): f is Figure => !!f?.alive && f.role === "priest" && f.life.stage !== "young" && !f.talks).sort((a, b) => b.renown - a.renown || a.id.localeCompare(b.id))[0];
}

export interface Seizure {
  kind: "revolution" | "coup";
  aim: Aim;
  /** Who takes the throne (a council's first speaker, a crown's new head); null: the form's own way fills it (a band led by the player). */
  leader: Figure | null;
  /** What it was: "a rising in Kingswick", "the rebels' war". */
  by: string;
  day: number;
  why: string;
  parts?: Parts;
}

/**
 * Power changes hands at a capital by force: a rising that won, rebels who won their war, a marshal's coup. Applies the aim's form (or the
 * same form with a new house), installs the head, and does all that a change does. Returns the form the kingdom now has.
 */
export function seize(realm: Realm, k: Kingdom, o: Seizure): RuleForm {
  const seat = realm.settlements[k.capital]!;
  const rule = ensureRule(realm, k);
  const from = rule.form;
  const was = { form: rule.form, ...(rule.franchise ? { franchise: rule.franchise } : {}), ...(rule.charter ? { charter: true } : {}) };
  const old = k.ruler ? realm.figures[k.ruler] : undefined;
  const lead = o.leader;
  let aim = o.aim;
  let head: Figure | null = lead;
  // "The old laws": back to the form before the last change (the same form: only a new house).
  // "X for the crown" keeps the form (a new house on the same kind of throne); only a council's or a church's seat is turned into a crown.
  let to: RuleForm = aim.form === "old" ? priorRule(realm, k).form : aim.form === "crown" && (from === "elective" || from === "chief") ? from : aim.form;
  if (aim.form === "old") aim = { form: to, ...(priorRule(realm, k).franchise ? { franchise: priorRule(realm, k).franchise! } : {}) };
  if (to === "church") {
    // A priest who led the rebels rules for the church; else the church's own head.
    head = lead?.role === "priest" ? lead : (churchHead(realm, k, o.day) ?? null);
    if (!head) {
      to = from === "church" ? "crown" : from;
      aim = { form: to };
      head = lead;
    }
  }
  deposeHead(realm, k, old, lead, o.day);
  const how = to === "council" ? "council" : to === "church" ? "church" : to === "chief" ? "chief" : "usurper";
  rule.form = to;
  rule.since = o.day;
  rule.why = o.why;
  if (to === "council") {
    rule.franchise = aim.franchise ?? was.franchise ?? "guilds";
    rule.term = TERM_DAYS;
    delete rule.seats;
    delete rule.speaker;
    delete rule.nextVote;
    delete rule.charter;
  } else if (to !== from) {
    for (const key of ["seats", "speaker", "nextVote", "franchise", "charter", "term"] as const) delete rule[key];
  }
  delete rule.regent;
  delete rule.crowned;
  if (head?.alive) {
    install(realm, seat, head, o.day, how);
    if (to === "crown" || to === "elective" || to === "chief") head.house = head.name.split(" ").at(-1) ?? head.house;
    addRenown(head, 15);
    addDeed(head, to === "council" ? `set up the council of ${k.name}` : to === "church" ? `took the rule of ${k.name} for the church` : `took the throne of ${k.name}`);
  } else if (to !== "council") {
    k.ruler = null;
    seat.leader = null;
    // Nobody to hold it: the form's own way fills it (the next day's succession finds someone of the court).
    succeedAtCapital(realm, k, seat, o.day, () => unitFor(realm.seed, "seize", k.id, o.day));
  }
  if (aim.free) freeTheUnfree(realm, k, o.day);
  opinionsAbroad(realm, k, to, 1);
  recordChange(realm, k, { day: o.day, kind: o.kind, from, to, why: o.why, ...(o.parts ? { parts: o.parts } : {}), was });
  tally(realm, o.kind === "coup" ? "coups" : "revolutions");
  if (to !== from) tally(realm, "form_changes");
  const names = [k.name, ...(head ? [head.name] : []), ...(old ? [old.name] : [])];
  const gone = old && old.id !== head?.id ? `${old.name}${old.alive ? `, who fled${old.home ? ` to ${realm.settlements[old.home]?.name ?? "abroad"}` : ""}` : ", who was killed"}` : null;
  const what = to === "council" ? `${k.name} is ruled by a council now, voted by ${franchiseWords(rule.franchise)}${aim.free ? ", and the unfree are freed" : ""}` : to === "church" ? `${k.name} is ruled by its church now` : to === "chief" ? `${k.name} is a chiefdom now` : `a new house holds the throne of ${k.name}`;
  const crownLike = to === "crown" || to === "elective" || to === "chief";
  const text =
    o.kind === "coup"
      ? `${head ? titled(head) : "A captain"} has seized the throne of ${k.name}${gone ? ` from ${gone}` : ""}: ${what}.`
      : crownLike && head
        ? `${head.name} has taken the throne of ${k.name}${gone ? ` from ${gone}` : ""}.`
        : `${o.by} has won in ${seat.name}${gone ? `: ${gone} is put out` : ""}, and ${what}.`;
  realmNews(realm, o.day, seat.id, o.kind === "coup" ? "crown" : "revolt", text, o.kind === "coup" ? 8 : 9, names, { why: o.why });
  return to;
}

/** A kingdom's strongest living claimant who could be called back: a claim of strength 15 or more, grown and not on the throne. */
export function claimantOf(realm: Realm, k: Kingdom): Figure | undefined {
  return claimsOn(realm, k.id)
    .filter((c) => c.strength >= 15)
    .map((c) => realm.figures[c.who]!)
    .find((f) => f.alive && f.life.stage !== "young" && f.id !== k.ruler);
}

/** Residents of the capital who might plot: captains, grown, tracked, of ambition. */
export const plottersOf = (realm: Realm, k: Kingdom): Figure[] =>
  residents(realm, k.capital)
    .filter((f) => f.id !== k.ruler && !f.talks && f.life.stage !== "young" && (f.role === "captain" || f.role === "guard") && f.ambition > 0.7)
    .sort((a, b) => b.ambition - a.ambition || a.id.localeCompare(b.id));

export const formWords = (f: RuleForm): string => FORM_NAME[f];

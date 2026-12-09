import type { PersonRow } from "../../store/peopleStore.js";
import { CLASS_RANK, type SocialClass } from "@garden-of-eden/shared";
import type { WorldStore } from "../db.js";
import { councilSizeOf } from "../ambition/seats.js";
import { streamFor, unitFor } from "../dice.js";
import { figureRegard, rowRegard, sampleRows } from "../office/support.js";
import { standing } from "../realm/factions.js";
import { addDeed, addRenown, residents, titled } from "../realm/figures.js";
import { fromCrowd } from "../realm/crowd.js";
import { realmNews, tally } from "../realm/log.js";
import { decidePolicy, policyKeysOf, rulerLean, TEMPORARY_KEYS } from "../realm/policy.js";
import { install } from "../realm/politics.js";
import type { Figure, Kingdom, Realm, Rule } from "../realm/types.js";
import { ensureRule, peekRuleState, ruleOf, ruleStateOf, TERM_DAYS, type Polity } from "./model.js";
import { afterVote } from "./player.js";
import { franchiseWords } from "./words.js";

/**
 * Councils and votes (N75 step 2, decisions 3, 6 and 7). A council kingdom (a merchant republic, an elf moot), a free city (a council of one
 * place) and a charter crown (N77) have a **council**: seats elected each term (`TERM_DAYS`, two game years) by those the franchise lets vote,
 * and, in a council kingdom or a free city, a **speaker** the seats choose, who is the head of state.
 *
 * - **Seats** are standing figures of the capital and its cities (a free city's own place), of the classes the franchise admits; if too few
 *   stand, someone of the place's own people is raised (`fromCrowd`, never made up).
 * - **Voters are a sample, never a census.** Where the place's people are rows, up to `SAMPLE` (50) of them in each of up to four places,
 *   picked by the vote's own stream, vote by what they think of each candidate (`rowRegard`, their outlook and relationships); the place's
 *   own figures of the franchise's classes vote too (`figureRegard`). Each voter backs their top few candidates (approval voting) and the seats
 *   go to the most backed. Where people are a count, the figures of the place are the electorate.
 * - **Laws** are weighed by the seats' votes (`decidePolicy` in realm/policy.ts: each seat votes for the value it prefers; a change needs a
 *   majority, and the news says "voted 4 to 1"); a new council weighs a few laws as soon as it sits. A council kingdom or charter crown also
 *   votes on a war before it is declared (`warVote`).
 * - Votes are held on the day they are due (`nextVote`) and logged (`VoteLog`), for the `elections-held` bound; a council that falls under
 *   a majority of living seats votes early.
 */
export interface Body {
  ref: string;
  name: string;
  site: string;
  /** A kingdom's council, or none for a free city's. */
  kingdom?: Kingdom;
  /** Where the seats are kept: `Kingdom.rule`, or a free city's `Polity`. */
  h: Pick<Rule, "franchise" | "seats" | "speaker" | "term" | "nextVote">;
  /** Its speaker is the head of state. */
  speakerRules: boolean;
}

const NOBLE_ROLES = new Set(["noble", "lord", "captain", "ruler"]);
const GUILD_ROLES = new Set(["merchant", "guildmaster", "smith", "priest", "innkeeper", "mayor"]);
const NOT_TO_STAND = new Set(["bandit", "bandit chief", "beast", "rebel", "child", "apprentice", "adventurer"]);
const CLASS_NEED: Record<NonNullable<Rule["franchise"]>, number> = { nobles: 5, guilds: 3, freeholders: 2, all_free: 2 };
const franchiseOf = (h: Body["h"]): NonNullable<Rule["franchise"]> => h.franchise ?? "guilds";

/** Can this figure sit on a council the franchise admits? Grown, tracked, and of a class the franchise allows. */
export function mayStand(f: Figure, franchise: NonNullable<Rule["franchise"]>): boolean {
  if (!f.alive || f.talks || f.life.stage === "young" || NOT_TO_STAND.has(f.role)) return false;
  if (franchise === "nobles") return NOBLE_ROLES.has(f.role);
  if (franchise === "guilds") return NOBLE_ROLES.has(f.role) || GUILD_ROLES.has(f.role);
  return true;
}

/** Can this townsperson vote under the franchise? (Class rank: nobles 5 and up, guilds 3, free 2: serfs and slaves never.) */
export const mayVote = (cls: string, franchise: NonNullable<Rule["franchise"]>): boolean => (CLASS_RANK[cls as SocialClass] ?? 2) >= CLASS_NEED[franchise];

/** The councils the realm has now: a kingdom whose form is a council (or a crown under a charter), and each free city's. */
export function bodiesOf(realm: Realm): Body[] {
  const out: Body[] = [];
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen || !k.rule || (k.rule.form !== "council" && !k.rule.charter)) continue;
    out.push({ ref: `k:${k.id}`, name: k.name, site: k.capital, kingdom: k, h: k.rule, speakerRules: k.rule.form === "council" });
  }
  const cities = ruleStateOf(realm).cities;
  for (const id of Object.keys(cities).sort()) {
    const s = realm.settlements[id];
    if (s) out.push({ ref: `s:${id}`, name: s.name, site: id, h: cities[id]!, speakerRules: true });
  }
  return out;
}

/** A kingdom's council as a body (written down first if only its born form), whether or not its form is a council. */
export function bodyOfKingdom(realm: Realm, k: Kingdom): Body {
  const rule = ensureRule(realm, k);
  return { ref: `k:${k.id}`, name: k.name, site: k.capital, kingdom: k, h: rule, speakerRules: rule.form === "council" };
}

/** The figures sitting now (the living among the seats). */
export const sitting = (realm: Realm, h: Pick<Body["h"], "seats">): Figure[] => (h.seats ?? []).map((id) => realm.figures[id]).filter((f): f is Figure => !!f?.alive);

/** The sites whose people vote and whose notables may sit: the capital and up to three of the kingdom's cities (a free city: itself). */
function sitesOf(realm: Realm, b: Body): string[] {
  if (!b.kingdom) return [b.site];
  const cities = Object.values(realm.settlements)
    .filter((s) => s.kingdom === b.kingdom!.id && s.id !== b.site && !s.abandoned && !s.fallen && (s.kind === "city" || s.kind === "town"))
    .sort((a, c) => (a.kind === c.kind ? 0 : a.kind === "city" ? -1 : 1) || a.id.localeCompare(c.id))
    .slice(0, 3)
    .map((s) => s.id);
  return [b.site, ...cities];
}

/** How many seats the council has: its capital's, or the place's by size. */
export const sizeOf = (realm: Realm, b: Body): number => Math.max(3, councilSizeOf(realm.settlements[b.site]?.kind ?? "town"));

interface Voter {
  id: string;
  fig?: Figure;
  row?: PersonRow;
}

/** Each backed candidate's count and the number of voters, from approval ballots of the voters' top few. */
function approvals(realm: Realm, store: WorldStore | undefined, voters: readonly Voter[], cands: readonly Figure[], backs: number, day: number, salt: string): Map<string, number> {
  const tally = new Map<string, number>(cands.map((c) => [c.id, 0] as const));
  for (const v of voters) {
    const scored = cands
      .filter((c) => c.id !== v.id)
      .map((c) => ({ id: c.id, score: (v.fig ? figureRegard(realm, store, v.fig, c, day) : store && v.row ? rowRegard(store, v.row, c, false, day) : 0) + 0.25 * unitFor(realm.seed, "vote", salt, v.id, c.id, day) }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    for (const s of scored.slice(0, backs)) tally.set(s.id, (tally.get(s.id) ?? 0) + 1);
  }
  return tally;
}

/**
 * Elect the council's seats now. Voters: the franchise's figures at the places that vote, and a sample (up to `SAMPLE` a place) of their
 * townsfolk where the places' people are rows. Returns the number of voters. `silent`: the seating of the first council when a realm's
 * story begins (it was elected before the story, so there is no news of it).
 */
export function electSeats(realm: Realm, b: Body, day: number, store: WorldStore | undefined, o: { silent?: boolean } = {}): number {
  const franchise = franchiseOf(b.h);
  const sites = sitesOf(realm, b);
  const size = sizeOf(realm, b);
  const cands = Object.values(realm.figures)
    .filter((f) => f.home !== null && sites.includes(f.home) && mayStand(f, franchise) && !(b.kingdom && !b.speakerRules && f.id === b.kingdom.ruler))
    .sort((a, c) => standing(c) - standing(a) || a.id.localeCompare(c.id))
    .slice(0, Math.max(size * 2, 8));
  // Too few stand: someone of the capital's own people comes forward (never a person made for the seat).
  for (let i = 0; cands.length < size && i < size; i++) {
    const raised = fromCrowd(realm, streamFor(realm.seed, "seat-raise", b.ref, day, i), { role: i % 2 === 0 ? "merchant" : "noble", home: b.site, tier: "E", age: 30 + (i * 7) % 20, renown: 10, ...(b.kingdom?.species ? { species: b.kingdom.species } : {}) }, day, { site: b.site, jobs: ["merchant", "noble", "smith", "priest", "innkeeper"], why: `stood for the council of ${b.name}`, ref: `seat:${b.ref}:${day}:${i}` });
    if (!raised) break;
    cands.push(raised);
  }
  const voters: Voter[] = [];
  for (const site of sites) {
    for (const f of residents(realm, site)) if (mayStand(f, franchise) || (franchise !== "nobles" && !NOT_TO_STAND.has(f.role) && !f.talks && f.life.stage !== "young")) voters.push({ id: f.id, fig: f });
    if (store) for (const r of sampleRows(realm, store, site, `vote:${b.ref}`, day, undefined, (x) => mayVote(x.cls, franchise))) voters.push({ id: r.id, row: r });
  }
  if (voters.length === 0) for (const c of cands) voters.push({ id: c.id, fig: c });
  const got = approvals(realm, store, voters, cands, Math.max(2, Math.ceil(size / 2)), day, b.ref);
  // The player's ballot (N77 step 4): a known name carries a few voices.
  const pv = peekRuleState(realm)?.playerVotes?.[b.ref];
  if (pv && got.has(pv.for)) got.set(pv.for, (got.get(pv.for) ?? 0) + pv.weight);
  const chosen = [...cands].sort((a, c) => (got.get(c.id) ?? 0) - (got.get(a.id) ?? 0) || standing(c) - standing(a) || a.id.localeCompare(c.id)).slice(0, size);
  b.h.seats = chosen.map((c) => c.id);
  for (const c of chosen) if (c.life.stage !== "young" && c.role === "commoner") c.role = "merchant";
  tally(realm, "council_votes");
  if (!o.silent) {
    realmNews(
      realm,
      day,
      b.site,
      "vote",
      `The council of ${b.name} was chosen: ${listNames(chosen.map((c) => c.name))} take the seats, voted in by ${voters.length} ${franchiseWords(franchise)}.`,
      5,
      [b.name, ...chosen.map((c) => c.name)],
      { why: `the council's term of ${Math.round((b.h.term ?? TERM_DAYS) / 48)} years ended` },
    );
    for (const c of chosen) addDeed(c, `was voted onto the council of ${b.name}`);
  }
  return voters.length;
}

function listNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "no one") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * The seats choose their speaker: each backs the one they think best of (their regard and a little of their own dice), and the most backed
 * is chosen, a tie going to the one with most standing. Returns the speaker and the count, or null with no seat sitting.
 */
export function chooseSpeaker(realm: Realm, b: Body, day: number, store: WorldStore | undefined): { who: Figure; votes: number; of: number } | null {
  const seats = sitting(realm, b.h);
  if (seats.length === 0) return null;
  // Not one who already heads some other place (a lord of a city keeps it) unless nobody else is left.
  const heads = new Set(Object.values(realm.settlements).filter((s) => s.leader && s.id !== b.site).map((s) => s.leader!));
  const eligible = seats.filter((f) => !heads.has(f.id));
  const field = eligible.length > 0 ? eligible : seats;
  const tallyBy = new Map<string, number>(field.map((f) => [f.id, 0] as const));
  for (const v of seats) {
    const pick = field
      .filter((c) => c.id !== v.id || field.length === 1)
      .map((c) => ({ c, s: figureRegard(realm, store, v, c, day) + (b.h.speaker === c.id ? 0.2 : 0) + 0.3 * unitFor(realm.seed, "speaker", b.ref, v.id, c.id, day) }))
      .sort((x, y) => y.s - x.s || x.c.id.localeCompare(y.c.id))[0];
    if (pick) tallyBy.set(pick.c.id, (tallyBy.get(pick.c.id) ?? 0) + 1);
  }
  const who = [...field].sort((a, c) => (tallyBy.get(c.id) ?? 0) - (tallyBy.get(a.id) ?? 0) || standing(c) - standing(a) || a.id.localeCompare(c.id))[0]!;
  return { who, votes: tallyBy.get(who.id) ?? 0, of: seats.length };
}

/** Seat the speaker as head of state: the capital's headship (a kingdom) or the free city's, with the old head back to the benches. */
export function seatSpeaker(realm: Realm, b: Body, day: number, store: WorldStore | undefined, o: { silent?: boolean } = {}): Figure | null {
  const pick = chooseSpeaker(realm, b, day, store);
  if (!pick) return null;
  const s = realm.settlements[b.site];
  if (!s) return null;
  const was = s.leader ? realm.figures[s.leader] : undefined;
  b.h.speaker = pick.who.id;
  if (was?.id === pick.who.id && (b.kingdom ? b.kingdom.ruler === was.id : true)) return pick.who;
  // A lord elsewhere who is made speaker leaves his own place to its next head.
  for (const x of Object.values(realm.settlements)) if (x.leader === pick.who.id && x.id !== s.id) x.leader = null;
  if (was && was.alive && was.id !== pick.who.id) {
    was.role = "noble";
    addDeed(was, `stood down as head of ${b.name}`);
  }
  if (b.kingdom) install(realm, s, pick.who, day, "council");
  else {
    s.leader = pick.who.id;
    pick.who.home = s.id;
    pick.who.role = "lord";
    pick.who.style = "Speaker";
    addRenown(pick.who, 3);
  }
  if (!o.silent) {
    realmNews(realm, day, b.site, "vote", `${titled(pick.who)} was chosen speaker of ${b.name}${pick.of > 1 ? `, by ${pick.votes} of ${pick.of} votes` : ""}${was && was.id !== pick.who.id ? `, in place of ${was.name}` : ""}.`, 6, [pick.who.name, b.name, ...(was ? [was.name] : [])], { why: "the council chooses its speaker" });
  }
  return pick.who;
}

/** The first council of a kingdom or a free city, seated when the story begins: the seats voted, the head put among them (no news). */
export function seatFirstCouncil(realm: Realm, b: Body, day: number, store: WorldStore | undefined): void {
  const term = b.h.term ?? TERM_DAYS;
  b.h.term = term;
  electSeats(realm, b, day, store, { silent: true });
  // The head the story began with sits among them (they were chosen speaker before it started).
  const head = b.kingdom ? (b.kingdom.ruler ? realm.figures[b.kingdom.ruler] : undefined) : realm.settlements[b.site]?.leader ? realm.figures[realm.settlements[b.site]!.leader!] : undefined;
  if (head?.alive && b.h.seats && !b.h.seats.includes(head.id)) b.h.seats = [head.id, ...b.h.seats.slice(0, -1)];
  if (head?.alive && b.speakerRules) {
    b.h.speaker = head.id;
    if (b.kingdom) {
      head.style = "Speaker";
      b.kingdom.rule!.how ??= "council";
    }
  }
  // Votes are staggered by the seed so they are not all on one day.
  b.h.nextVote = day + Math.max(7, Math.floor(term * (0.25 + 0.75 * unitFor(realm.seed, "first-vote", b.ref))));
}

/** A free city whose place still holds out gets a council of its own; one that is no longer free (or gone) loses it. */
function ensureCities(realm: Realm, day: number, store: WorldStore | undefined): void {
  const rs = ruleStateOf(realm);
  for (const id of Object.keys(rs.cities)) {
    const s = realm.settlements[id];
    if (!s || s.abandoned || s.fallen || s.kingdom !== null || s.freeSince === undefined) delete rs.cities[id];
  }
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    if (s.freeSince === undefined || s.kingdom !== null || s.abandoned || s.fallen || s.way || s.species || s.nomadic || rs.cities[s.id]) continue;
    if (s.kind !== "capital" && s.kind !== "city" && s.kind !== "town") continue;
    if (!s.leader || !realm.figures[s.leader]?.alive) continue;
    const poly: Polity = { site: s.id, franchise: "guilds", seats: [], term: TERM_DAYS, nextVote: day + TERM_DAYS, since: day };
    rs.cities[s.id] = poly;
    const b: Body = { ref: `s:${s.id}`, name: s.name, site: s.id, h: poly, speakerRules: true };
    electSeats(realm, b, day, store, { silent: true });
    const head = realm.figures[s.leader];
    if (head && poly.seats && !poly.seats.includes(head.id)) poly.seats = [head.id, ...poly.seats.slice(0, -1)];
    poly.speaker = s.leader;
    realmNews(realm, day, s.id, "vote", `${s.name} governs itself as a free city: a council of ${poly.seats!.length} sits, ${realm.figures[s.leader]!.name} as its speaker.`, 5, [s.name, realm.figures[s.leader]!.name], { why: "it broke from its crown and holds out" });
  }
}

/** Log a vote held: whose, the day due and the day held. */
function logVote(realm: Realm, ref: string, due: number, held: number): void {
  const rs = ruleStateOf(realm);
  rs.votes.push({ at: ref, due, held });
  if (rs.votes.length > 400) rs.votes.splice(0, rs.votes.length - 400);
}

/** The most seats a council has lost before it votes early: when fewer than half its seats still sit. */
const lacksMajority = (realm: Realm, b: Body): boolean => sitting(realm, b.h).length < Math.ceil(sizeOf(realm, b) / 2);

/**
 * Councils' day: free cities get theirs; each council votes on the day its term ends (or early, with under half its seats alive), choosing
 * its seats, then its speaker (head of state), then weighing a few laws. A vote is a sample, not a census, and runs a few times a decade.
 */
export function councilDay(realm: Realm, day: number, store?: WorldStore): void {
  if (day % 7 === 0) ensureCities(realm, day, store);
  for (const b of bodiesOf(realm)) {
    if (b.h.seats === undefined || b.h.nextVote === undefined) {
      seatFirstCouncil(realm, b, day, store);
      continue;
    }
    const due = b.h.nextVote;
    const early = day % 7 === 0 && lacksMajority(realm, b);
    if (day < due && !early) {
      // A speaker who died or was put out: the seats choose another at once (the kingdom's head is replaced by `successionDay`).
      continue;
    }
    electSeats(realm, b, day, store);
    b.h.nextVote = day + (b.h.term ?? TERM_DAYS);
    logVote(realm, b.ref, early && day < due ? day : due, day);
    afterVote(realm, b, day);
    if (b.speakerRules) seatSpeaker(realm, b, day, store);
    if (b.kingdom) weighLaws(realm, b.kingdom, day);
  }
}

/** A new council weighs a few of its laws as it sits (each lasting law with a one in eight chance), each by the seats' vote. */
function weighLaws(realm: Realm, k: Kingdom, day: number): void {
  if (ruleOf(realm, k).form !== "council") return;
  for (const key of policyKeysOf(realm, k)) {
    if (TEMPORARY_KEYS.has(key) || unitFor(realm.seed, "council-law", k.id, key, day) >= 1 / 8) continue;
    decidePolicy(realm, k.id, key, day, `council:${day}`);
  }
}

/**
 * A council kingdom or a charter crown votes before it goes to war (decision 6): each seat is for it by their boldness, less the war weariness
 * and plus the hate. Returns whether it passes and the count, in words for the war's reason ("the council voted 4 to 1"); a kingdom
 * with no council to ask always passes (null text).
 */
export function warVote(realm: Realm, k: Kingdom, against: Kingdom, day: number): { ok: boolean; text: string | null } {
  const rule = k.rule;
  if (!rule || (rule.form !== "council" && !rule.charter)) return { ok: true, text: null };
  const seats = sitting(realm, rule);
  if (seats.length === 0) return { ok: true, text: null };
  let yes = 0;
  for (const f of seats) {
    const lean = rulerLean(realm, k, f);
    const want = 0.3 + 0.55 * lean.bold + 0.15 * lean.proud - 0.4 * (k.weariness / 100) + 0.3 * Math.min(1, Math.max(0, -(k.opinion[against.id] ?? 0) - 50) / 50);
    if (unitFor(realm.seed, "warvote", k.id, f.id, against.id, day) < want) yes++;
  }
  const no = seats.length - yes;
  const ok = yes > no;
  tally(realm, ok ? "war_votes_passed" : "war_votes_failed");
  return { ok, text: `the council voted ${Math.max(yes, no)} to ${Math.min(yes, no)}${ok ? "" : " against"}` };
}

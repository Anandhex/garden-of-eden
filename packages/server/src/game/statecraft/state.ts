import { knob } from "../../catalog/tuning.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Party, Realm } from "../realm/types.js";

/**
 * Politics and war (N101): the state, kept in `realm.society.statecraft` (an optional part, so no save bump).
 *
 * Wards, knights errant and the men of a free company are keyed by their row id; court plots, envoys, lords' feuds and companies by an id
 * of their own; a ruler's progress and an election's campaign by the kingdom; a siege by the place besieged.
 *
 * Determinism (N25.9): the realm's part (realm.ts) runs once a week (day % 7 === 0) and reads only the realm (kingdoms, figures, wars,
 * armies, treaties): it moves envoys, progresses, knights and companies on, breeds plots and feuds. A place's week (day.ts) runs on its own
 * weekday once it has been worked out to yesterday (liveness `homeRows`) and writes only its own entries and rows: what a mover does at a
 * place waits for that place's next week (`arrived < day`).
 */

/** The numbers of N101, each a tuning knob: read them by calling, `SC.wardAge()`. */
export const SC = {
  // ---- G5 hostages and wards ----
  ward: knob("statecraft.ward", 0.25, [0, 1], "G5 wards: Weekly chance a crown bound to another by a treaty sends a noble child to its court as a ward (a pledge)."),
  wardHome: knob("statecraft.ward_home", 16, [10, 30], "G5 wards: The age at which a ward goes home.", { int: true }),
  wardTie: knob("statecraft.ward_tie", 4, [0, 20], "G5 wards: How much a ward at a court warms the two crowns to each other (N78 ties).", { int: true }),
  // ---- G6 plots at court ----
  plot: knob("statecraft.plot", 0.04, [0, 1], "G6 plots: Weekly chance an ambitious, disloyal courtier plots against a regent or a rival in the king's favour."),
  plotLeak: knob("statecraft.plot_leak", 0.12, [0, 1], "G6 plots: Weekly chance a plot leaks (the plotter flees by night), per conspirator."),
  plotStrike: knob("statecraft.plot_strike", 0.15, [0, 1], "G6 plots: Chance a ripe plot's stroke kills its mark (poison, a rigged hunt); else a forged letter ruins them, or it fails."),
  // ---- G7 local custom against crown law ----
  lawReach: knob("statecraft.law_reach", 0.02, [0, 0.2], "G7 custom: How far crown law spreads into a place each week (more near the capital, less in the hills)."),
  defyCost: knob("statecraft.defy_cost", 2, [0, 10], "G7 custom: Support the lord loses when a new law is forced on a stubborn place.", { int: true }),
  // ---- G10 envoys ----
  envoy: knob("statecraft.envoy", 0.12, [0, 1], "G10 envoys: Weekly chance a crown sends an envoy to a neighbour; the chance one is insulted; the chance one is killed on a dangerous road."),
  insult: knob("statecraft.insult", 0.15, [0, 1], "G10 envoys: Chance a proud or hostile host insults an envoy."),
  envoyKilled: knob("statecraft.envoy_killed", 0.08, [0, 1], "G10 envoys: Chance an envoy is killed on the road, by the road's danger (N100 R7)."),
  // ---- G11 elections and campaigns ----
  campaignDays: knob("statecraft.campaign_days", 14, [7, 120], "G11 elections: Days before a council's vote that its candidates campaign.", { int: true }),
  buyVote: knob("statecraft.buy_vote", 2, [0, 10], "G11 elections: Copper a candidate pays a household for its vote.", { int: true }),
  // ---- G12 lords' private feuds ----
  feud: knob("statecraft.feud", 0.03, [0, 1], "G12 lords' feuds: Weekly chance two neighbouring lords of one crown fall to feuding (more while the ruler is away on progress)."),
  feudRaid: knob("statecraft.feud_raid", 0.4, [0, 1], "G12 lords' feuds: Weekly chance a feuding lord's retainers raid the other's village (barns burned)."),
  feudStep: knob("statecraft.feud_step", 3, [1, 12], "G12 lords' feuds: Raids after which the crown steps in and fines the one who began it.", { int: true }),
  // ---- G13 the ruler on progress ----
  progress: knob("statecraft.progress", 0.05, [0, 1], "G13 progress: Weekly chance a ruler at peace sets out on a progress round the realm's towns."),
  progressWeeks: knob("statecraft.progress_weeks", 1, [1, 4], "G13 progress: Weeks the court stays at each town.", { int: true }),
  // ---- G14 laws from events ----
  edict: knob("statecraft.edict", 1.5, [0, 4], "G14 laws from events: How hard a famine, a fire or a plague pushes the crown to its law (a granary, stone roofs, quarantine)."),
  // ---- G15 village moots ----
  moot: knob("statecraft.moot", 0.25, [0, 1], "G15 moots: Weekly chance a village or hamlet holds its moot under the tree."),
  reeveYears: knob("statecraft.reeve_years", 1, [1, 5], "G15 moots: Years a reeve serves before the moot chooses again.", { int: true }),
  // ---- F4 children of affairs ----
  likeness: knob("statecraft.likeness", 0.01, [0, 1], "F4 children of affairs: Weekly chance a grown child's likeness to their true father gives the secret away."),
  recognise: knob("statecraft.recognise", 0.4, [0, 1], "F4 children of affairs: Chance a high-born father owns the child once it is out (else they deny it, and the child bears a grudge)."),
  // ---- W1 sieges ----
  mine: knob("statecraft.mine", 0.12, [0, 1], "W1 sieges: Weekly progress of the miners under a wall (against its strength); a breach at 1."),
  sally: knob("statecraft.sally", 0.2, [0, 1], "W1 sieges: Weekly chance the besieged sally out (hurting the camp's heart and stores)."),
  ration: knob("statecraft.ration", 3, [0, 20], "W1 sieges: Stores a level of granary gives back each week of a siege (rationing: a town with a granary holds out longer).", { int: true }),
  // ---- W4 free companies ----
  company: knob("statecraft.company", 0.08, [0, 1], "W4 free companies: Weekly chance a captain raises a free company from a town's idle men in a time of war."),
  companyWage: knob("statecraft.company_wage", 12, [0, 60], "W4 free companies: Copper a week a crown pays a company (sunk: wages leave the books).", { int: true }),
  companyPlunder: knob("statecraft.company_plunder", 0.5, [0, 1], "W4 free companies: Weekly chance an unpaid company plunders the place it is at."),
  // ---- W5 war's footprint ----
  scorch: knob("statecraft.scorch", 0.5, [0, 1], "W5 war's footprint: Weekly chance an enemy army camped by a place burns its fields."),
  scorchFood: knob("statecraft.scorch_food", 8, [0, 40], "W5 war's footprint: Stores a place loses when its fields are burned and its stock driven off.", { int: true }),
  refugees: knob("statecraft.refugees", 0.3, [0, 1], "W5 war's footprint: Chance a household of a burned-out place flees to a safer one."),
  // ---- W6 knights errant ----
  errant: knob("statecraft.errant", 0.03, [0, 1], "W6 knights errant: Weekly chance a landless knight of a place takes to the road with a squire."),
  errantWeeks: knob("statecraft.errant_weeks", 21, [4, 208], "W6 knights errant: Weeks a knight wanders before going home.", { int: true }),
  wed: knob("statecraft.wed", 0.05, [0, 1], "W6 knights errant: Chance a knight who wins at a tourney wins a rich marriage there."),
  // ---- W8 after the war ----
  rebuildWeeks: knob("statecraft.rebuild_weeks", 4, [0, 52], "W8 after the war: Weeks a place the war touched spends rebuilding.", { int: true }),
  peaceMarriage: knob("statecraft.peace_marriage", 0.35, [0, 1], "W8 after the war: Chance a peace between crowns is sealed with a marriage."),
  mixedYears: knob("statecraft.mixed_years", 20, [0, 60], "W8 after the war: Years a town that changed hands has mixed loyalties.", { int: true }),
  // ---- W10 deserters and scouts ----
  desert: knob("statecraft.desert", 0.05, [0, 1], "W10 deserters: Weekly chance a soldier of a hungry or beaten camp slinks off home."),
  blunder: knob("statecraft.blunder", 10, [0, 40], "W10 scouts: Heart an army without scouts loses when it blunders into the enemy.", { int: true }),
  // ---- W11 prisoners at work ----
  gangWork: knob("statecraft.gang_work", 4, [0, 20], "W11 prisoners at work: Man-days a chained prisoner gives a week to the place's roads, walls and sites.", { int: true }),
  // ---- caps ----
  maxKept: knob("statecraft.max_kept", 2000, [0, 12000], "caps: entries kept of wards, plots, envoys, feuds, companies and knights each.", { int: true }),
};

/** A place's politics and war as it shows this week (the locale's `statecraft`). */
export interface PlaceStatecraft {
  week: number;
  /** G7: how far crown law has reached here (0..1; -1 till first looked at); a law forced on it lately. */
  crown: number;
  defied?: { law: string; day: number };
  /** G11: a candidate's speech in the square this week, and the households wearing colours. */
  speech?: { who: string; name: string; colour: number; crowd: number; promise: string };
  colours: Array<{ lot: number; colour: number }>;
  /** G12: barns burned in a lord's feud (lots, shown a while), retainers riding out this week. */
  burned: Array<{ lot: number; until: number }>;
  retainers?: { colour: number; to: string };
  /** G13: the ruler's court held here this week: petitions heard. */
  court?: { ruler: string; petitions: number };
  /** G15: the moot under the tree this week; the reeve the moot chose. */
  moot?: { crowd: number; settled: number; work: string };
  reeve?: { id: string; name: string; since: number };
  /** F4: a child known by their likeness to their true father this week (hair colour index). */
  likeness?: { child: string; father: string; hair: number; owned?: boolean };
  /** W1: the siege as it stands here (the besieged place's view). */
  starving?: boolean;
  /** W4: gates barred against a free company passing (till this day). */
  barred?: number;
  /** W5: fields burned (till this day) and a refugee column leaving. */
  scorched?: number;
  refugees?: { n: number; to: string; day: number };
  /** W8: rebuilding after the war (till this day), prisoners come home this week; loyalties mixed till this day. */
  rebuild?: number;
  returned?: { n: number; day: number };
  mixed?: { until: number; from: string };
  /** W10: deserters slinking home along the back roads this week. */
  deserters?: { n: number; day: number };
  /** W11: a chained gang working under guard this week, at what. */
  gang?: { n: number; work: string };
}

export interface Ward {
  id: string;
  name: string;
  home: string;
  /** The court they live at (a capital), and the crowns: theirs and their host's. */
  host: string;
  kingdom: string;
  hostKingdom: string;
  since: number;
  /** Home colours (index), worn at the foreign court. */
  colour: number;
  status: "ward" | "hostage" | "home";
  ended?: number;
}

export interface CourtPlot {
  id: string;
  k: string;
  plotter: string;
  plotterName: string;
  target: string;
  targetName: string;
  aim: "regency" | "favour";
  method: "poison" | "hunt" | "letter";
  since: number;
  strength: number;
  secret?: string;
  end?: { day: number; how: "struck" | "ruined" | "leaked" | "failed" | "dropped"; fled?: string };
}

export interface Envoy {
  id: string;
  /** The envoy is one of the sending capital's people (a row id), picked in its week. */
  row?: string;
  name: string;
  from: string;
  to: string;
  fromSite: string;
  toSite: string;
  purpose: "greeting" | "treaty" | "marriage" | "peace";
  since: number;
  arrives: number;
  colour: number;
  fate?: "received" | "insulted" | "killed";
  day?: number;
}

export interface Candidate {
  id: string;
  name: string;
  colour: number;
  promise: string;
  backers: number;
  bought: number;
}

export interface Campaign {
  key: string;
  k: string;
  site: string;
  due: number;
  candidates: Candidate[];
  winner?: string;
  /** The winner's promise, remembered: kept or broken is told later. */
  remembered?: { who: string; promise: string; day: number };
}

export interface LordFeud {
  id: string;
  a: string;
  b: string;
  lordA: string;
  lordB: string;
  why: string;
  since: number;
  raids: number;
  colourA: number;
  colourB: number;
  ended?: number;
  how?: string;
}

export interface Progress {
  k: string;
  ruler: string;
  rulerName: string;
  towns: string[];
  at: string;
  arrived: number;
  until: number;
  since: number;
  colour: number;
  /** The towns where court has been held on this progress. */
  held: string[];
  ended?: number;
}

export interface Siege {
  site: string;
  army: string;
  war: string;
  since: number;
  /** 0..1: the mines under the wall; a breach at 1. */
  mines: number;
  breach?: number;
  sallies: number;
  /** The place's stores as the siege began, and the townsfolk dead of hunger. */
  began: number;
  starved: number;
  terms?: { day: number; kind: "surrender" | "ransom" | "sack" | "lifted" };
}

export interface Company {
  id: string;
  name: string;
  captain: string;
  captainName: string;
  home: string;
  men: string[];
  colour: number;
  at: string;
  arrived: number;
  since: number;
  /** Who pays it (a crown party) and to when; out of pay it turns to plunder. */
  employer?: Party;
  paidTo?: number;
  coin: number;
  plundered: number;
  ended?: number;
}

export interface Knight {
  id: string;
  name: string;
  squire?: string;
  squireName?: string;
  home: string;
  at: string;
  arrived: number;
  since: number;
  deeds: number;
  tourneys: number;
  wed?: string;
  ended?: number;
}

export interface StatecraftState {
  places: Record<string, PlaceStatecraft>;
  wards: Record<string, Ward>;
  plots: Record<string, CourtPlot>;
  envoys: Record<string, Envoy>;
  campaigns: Record<string, Campaign>;
  feuds: Record<string, LordFeud>;
  progress: Record<string, Progress>;
  sieges: Record<string, Siege>;
  companies: Record<string, Company>;
  knights: Record<string, Knight>;
  /** W8: wars whose peace has been seen to (marriage, rebuilding), by war id. */
  peace: Record<string, { day: number; marriage?: string }>;
  /** W10: armies whose scouts have gone ahead (or not), by army id: the day. */
  scouted: Record<string, number>;
  /** F4: a child of an affair's true father (row id → the father's name), for N98's likeness. */
  lines: Record<string, string>;
  /** G14: laws made after a famine, a fire or a plague, newest last (cried in the crown's squares a fortnight). */
  edicts: Array<{ k: string; key: string; words: string; day: number; site: string }>;
  /** N78 ties this phase adds for a pair of crowns ("a>b"): words and a weight, till a day. */
  ties: Array<{ a: string; b: string; n: number; words: string; until: number }>;
  next: number;
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "statecraft";

export function statecraftPart(realm: Realm): StatecraftState {
  const d = societyPart<Partial<StatecraftState>>(realm, KEY, () => ({}));
  d.places ??= {};
  d.wards ??= {};
  d.plots ??= {};
  d.envoys ??= {};
  d.campaigns ??= {};
  d.feuds ??= {};
  d.progress ??= {};
  d.sieges ??= {};
  d.companies ??= {};
  d.knights ??= {};
  d.peace ??= {};
  d.ties ??= [];
  d.edicts ??= [];
  d.lines ??= {};
  d.scouted ??= {};
  d.next ??= 1;
  d.counts ??= {};
  d.last ??= [];
  return d as StatecraftState;
}

export const peekStatecraft = (realm: Realm | null | undefined): StatecraftState | undefined => (realm ? peekPart<StatecraftState>(realm, KEY) : undefined);

export function placeSc(realm: Realm, site: string): PlaceStatecraft {
  return (statecraftPart(realm).places[site] ??= { week: 0, crown: -1, colours: [], burned: [] });
}

export function count(realm: Realm, key: string, n = 1): void {
  const c = statecraftPart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "statecraft", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = statecraftPart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

/** A new id of the phase's own ("sc12"). */
export const nextId = (realm: Realm, prefix: string): string => `${prefix}${statecraftPart(realm).next++}`;

/** A tie (N78) between two crowns this phase has made: a ward, an envoy received or insulted or killed, a peace sealed by marriage. */
export function addTie(realm: Realm, a: string, b: string, n: number, words: string, until: number): void {
  const t = statecraftPart(realm).ties;
  t.push({ a, b, n, words, until });
  capList(t, 200);
}

export const scDice = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "statecraft101", ...keys);
export const scUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "statecraft101", ...keys);

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const r2 = (x: number): number => Math.round(x * 100) / 100;

/** A colour index (0..5) for a name: a house's colours, a candidate's, a company's banner. */
export const colourOf = (realm: Pick<Realm, "seed">, name: string): number => Math.floor(unitFor(realm.seed, "statecraft101-colour", name) * 6);

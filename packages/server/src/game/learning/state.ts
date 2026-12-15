import { knob } from "../../catalog/tuning.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { heartbeat } from "../chronicle/heartbeat.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";

/**
 * Knowledge and the wider world (N103): the state, kept in `realm.society.learning` (an optional part, so no save bump).
 *
 * A place's own sights and counts are in `places` (by place id); the master and apprentice pairs (E8) in `apprentices` by the apprentice's
 * id. A person's reading (K1) and tongues (K11) are on their row's traits (people/traits.ts `lettersOf`, `tonguesOf`).
 *
 * Determinism (N25.9): the realm's part (realm.ts) runs once a week (day % 7 === 0) and reads only the realm and this phase's state from
 * before today: it carries know-how and a craze along the roads (as `caught` on the next place, which that place takes up on its own week).
 * A place's week (day.ts) runs on its own weekday, once it has been worked out to yesterday (liveness `homeRows`), and writes only its own
 * entries and rows.
 */

/** The numbers of N103, each a tuning knob: read them by calling, `LEARN.school()`. */
export const LEARN = {
  // ---- K1 reading and schools ----
  schoolAge: knob("learning.school_age", 7, [3, 14], "K1 schools: Age children start at a church or guild school.", { int: true }),
  schoolEnd: knob("learning.school_end", 12, [5, 18], "K1 schools: Age they leave it, reading (and some writing).", { int: true }),
  commonSchool: knob("learning.common_school", 0.25, [0, 1], "K1 schools: Share of common children a school has room for (the high-born and clergy's always go)."),
  readerRise: knob("learning.reader_rise", 0.01, [0, 1], "K1 schools: Weekly chance a reader at work keeps the accounts well and is better at their trade for it (skill up)."),
  // ---- K2 books and libraries ----
  copy: knob("learning.copy", 0.25, [0, 1], "K2 books: Weekly chance a religious house with copyists finishes a book."),
  bookPrice: knob("learning.book_price", 30, [0, 300], "K2 books: Copper a household pays a house for a copied book.", { int: true }),
  sell: knob("learning.sell", 0.05, [0, 1], "K2 books: Weekly chance a well-off reading household buys a copied book."),
  burn: knob("learning.burn", 0.5, [0, 1], "K2 books: Share of a library's books lost when the place is sacked or burns."),
  forbidden: knob("learning.forbidden", 0.04, [0, 1], "K2 books: Chance a copied book is a forbidden one (spells: N51), kept hidden in the library."),
  // ---- K3 know-how ----
  invent: knob("learning.invent", 0.006, [0, 1], "K3 know-how: Weekly chance a place's best hand at a trade hits on a better way (more with skill)."),
  spread: knob("learning.spread", 0.12, [0, 1], "K3 know-how: Weekly chance a way known in a place is carried along a road to a neighbour that lacks it."),
  takeUp: knob("learning.take_up", 0.5, [0, 1], "K3 know-how: Chance a place takes up a way that reached it (else the old hands scorn it)."),
  // ---- K4 guild secrets ----
  guard: knob("learning.guard", 0.8, [0, 1], "K4 secrets: Chance a way found where a guild has a hall is kept as the guild's secret (it does not spread by the road)."),
  slip: knob("learning.slip", 0.01, [0, 1], "K4 secrets: Weekly chance an apprentice or a spy tries to carry a guild's secret off to another town."),
  caught: knob("learning.caught", 0.5, [0, 1], "K4 secrets: Chance they are caught slipping out at night."),
  // ---- K5 customs that drift ----
  drift: knob("learning.drift", 0.004, [0, 0.1], "K5 customs: How far a place's speech, dress and food drift from its kingdom's a week (more far from the crown's seat)."),
  mock: knob("learning.mock", 0.03, [0, 1], "K5 customs: Weekly chance a place's people mock a neighbour's ways."),
  // ---- K6 days of remembrance ----
  greatDays: knob("learning.great_days", 3, [0, 12], "K6 remembrance: Most great days a place keeps each year.", { int: true }),
  // ---- K7 patrons ----
  patron: knob("learning.patron", 0.02, [0, 1], "K7 patrons: Weekly chance a rich person of a place pays for a statue, a painted wall, a song or a book in their honour."),
  patronCost: knob("learning.patron_cost", 60, [0, 1000], "K7 patrons: Copper a work of art costs its patron.", { int: true }),
  patronRenown: knob("learning.patron_renown", 4, [0, 30], "K7 patrons: Renown a patron gains from a work.", { int: true }),
  // ---- K8 healers ----
  far: knob("learning.far", 1.5, [0, 10], "K8 healers: How far a good healer's name draws the sick from neighbouring places (the queue)."),
  quack: knob("learning.quack", 0.1, [0, 1], "K8 healers: Weekly chance a quack's cure harms a patient (laid low, never killed) and costs them a fee."),
  fee: knob("learning.fee", 2, [0, 20], "K8 healers: Copper a patient pays a healer (purse to purse).", { int: true }),
  // ---- K9 crazes ----
  craze: knob("learning.craze", 0.08, [0, 1], "K9 crazes: Chance a new game, song or dance becomes the craze at a feast or fair."),
  crazeWeeks: knob("learning.craze_weeks", 20, [1, 200], "K9 crazes: Weeks a craze lasts before it fades.", { int: true }),
  crazeSpread: knob("learning.craze_spread", 0.15, [0, 1], "K9 crazes: Weekly chance a craze is carried to a neighbour along a road."),
  // ---- K10 unlucky days ----
  blackEvery: knob("learning.black_every", 24, [2, 96], "K10 unlucky days: Days between a culture's black days (each culture has its own).", { int: true }),
  refuse: knob("learning.refuse", 0.6, [0, 1], "K10 unlucky days: Chance a party will not set out on its culture's black day."),
  // ---- K11 tongues ----
  learnTongue: knob("learning.learn_tongue", 0.04, [0, 1], "K11 tongues: Weekly chance a trader, priest or envoy learns a neighbouring people's tongue."),
  noTongue: knob("learning.no_tongue", 0.04, [0, 1], "K11 tongues: Prosperity a place loses a week for each neighbour of another tongue it has no interpreter for (trade is slow)."),
  // ---- F8 childhood ----
  friends: knob("learning.friends", 0.3, [0, 3], "F8 childhood: How much a week of play together warms two children of an age to each other (they may be friends for life)."),
  // ---- E8 apprentices ----
  term: knob("learning.term", 6, [1, 12], "E8 apprentices: Years an apprentice serves (5 to 7, by the master).", { int: true }),
  journeyWeeks: knob("learning.journey_weeks", 7, [0, 60], "E8 apprentices: Weeks a journeyman spends before their masterpiece is judged.", { int: true }),
  abuse: knob("learning.abuse", 0.004, [0, 1], "E8 apprentices: Weekly chance a hard master mistreats an apprentice (a grievance)."),
  // ---- R5 boats ----
  fishFood: knob("learning.fish_food", 0.15, [0, 3], "R5 boats: Stores a fishing boat brings in a week."),
  sink: knob("learning.sink", 0.15, [0, 1], "R5 boats: Chance a boat out in a storm is lost (its crew swim ashore)."),
  pirates: knob("learning.pirates", 0.02, [0, 1], "R5 boats: Weekly chance river pirates rob a trading boat (more with outlaws near)."),
  boatTrade: knob("learning.boat_trade", 0.03, [0, 1], "R5 boats: Prosperity a trading boat's week adds to its place."),
  ferryToll: knob("learning.ferry_toll", 1, [0, 10], "R5 boats: Copper the ferry takes from a household crossing in a week (to the ferryman's purse).", { int: true }),
  // ---- R6 letters ----
  write: knob("learning.write", 0.05, [0, 1], "R6 letters: Weekly chance a reader of a place writes to kin living elsewhere."),
  open: knob("learning.open", 0.15, [0, 1], "R6 letters: Chance a spy or a curious carrier opens a waiting letter (it is read; nothing more is taken)."),
  // ---- R8 the world known ----
  knownMax: knob("learning.known_max", 40, [4, 400], "R8 the world: Most places a place's people know of.", { int: true }),
  mapPrice: knob("learning.map_price", 25, [0, 300], "R8 the world: Copper a map costs from a mapmaker.", { int: true }),
  wrong: knob("learning.wrong", 0.3, [0, 1], "R8 the world: Chance a mapmaker's map shows a place that is not where it is said to be."),
  // ---- R9 criers ----
  noticeDays: knob("learning.notice_days", 14, [1, 60], "R9 notices: Days a notice stays on the board.", { int: true }),
  // ---- caps ----
  maxKept: knob("learning.max_kept", 3000, [0, 20000], "caps: apprentice pairs kept in the realm's books.", { int: true }),
};

export type WayKind = "plough" | "loom" | "crossbow" | "medicine" | "mill" | "kiln";
export type HealMethod = "herbs" | "prayer" | "surgery" | "quackery";
export type ArtKind = "statue" | "wall" | "song" | "book";

/** A place's knowledge and world as it shows this week (the locale's `learning`). */
export interface PlaceLearning {
  week: number;
  /** K1: its school (who keeps it, the pupils), the share of grown readers, and children who left it reading. */
  school?: { kind: "church" | "guild" | "house"; pupils: number; master?: string };
  readers: number;
  schooled: number;
  /** K2: the books held (and forbidden ones hidden), copyists at desks; burned (day). */
  books: number;
  forbidden: number;
  copyists: number;
  burned?: number;
  /** K3: ways known here (since a day, from a place, kept secret by a guild); one that reached it, taken up next week; a new one this year. */
  ways: Partial<Record<WayKind, { since: number; from?: string; secret?: boolean }>>;
  caught?: { way: WayKind; from: string; day: number };
  newWay?: { way: WayKind; day: number; scorned?: boolean };
  /** K4: an apprentice caught slipping out, or a secret carried off (day). */
  slipped?: { day: number; caught: boolean; way: WayKind; who: string };
  /** K5: how far its ways have drifted (0..1), the share of incomers, a neighbour mocked (place id). */
  drift: number;
  mixed: number;
  mocks?: string;
  /** K6: its great days (title, day of the year), the one kept this week. */
  days: Array<{ title: string; yd: number; kind: string }>;
  remembering?: { title: string; day: number };
  /** K7: works paid for by patrons (newest last). */
  works: Array<{ kind: ArtKind; by: string; byName: string; day: number }>;
  /** K8: the best healer here (method, skill), the queue at their door, a patient harmed (day). */
  healer?: { id: string; name: string; method: HealMethod; skill: number };
  queue: number;
  harmed?: number;
  /** K9: the craze (a game, song or dance), and one carried here, taken up next week. */
  craze?: { id: string; name: string; kind: string; since: number; from?: string };
  caughtCraze?: { id: string; name: string; kind: string; from: string; day: number };
  /** K10: the last black day kept (no one set out), and parties that stayed home. */
  black?: number;
  stayed: number;
  /** K11: tongues spoken here beyond its own (culture ids), interpreters, a neighbour's tongue no one here speaks. */
  tongues: string[];
  interpreters: number;
  foreign?: string;
  /** F8: the children's week: at play, at chores (carrying water, minding geese), at school, apprenticed. */
  kids?: { play: number; water: number; geese: number; school: number; apprenticed: number };
  /** E8: apprentices at their masters' benches; the last masterpiece judged. */
  bench: number;
  masterpiece?: { name: string; day: number; passed: boolean };
  /** R5: boats on the water (fishing, trading), a ferry, one lost in a storm or robbed (day). */
  boats?: { fishing: number; trade: number; ferry: boolean; quay: boolean };
  sunk?: number;
  robbed?: number;
  /** R6: a lord's rider in (day), a letter read aloud (day), letters written. */
  rider?: number;
  readAloud?: number;
  letters: number;
  /** R8: places its people know of (ids), its mapmaker and their map. */
  known: string[];
  mapmaker?: { id: string; name: string; places: number; wrong?: string };
  /** R9: notices on the board (newest last), the day the crier last cried, people who heard it read. */
  notices: Array<{ text: string; kind: "law" | "wanted" | "feast" | "tax" | "news"; day: number }>;
  cried?: number;
  heard: number;
}

export interface Apprenticeship {
  /** The apprentice (row id), their master (row id), the place, when bound, the years of the term. */
  id: string;
  name: string;
  master: string;
  site: string;
  since: number;
  term: number;
  /** A hard master (some abuse), a good teacher. */
  hard?: boolean;
  /** Out of their time: a journeyman since a day; their masterpiece judged (passed or failed, the day). */
  journeyman?: number;
  judged?: { day: number; passed: boolean };
}

export interface LearningState {
  places: Record<string, PlaceLearning>;
  apprentices: Record<string, Apprenticeship>;
  counts: Record<string, number>;
  last: Array<{ day: number; site: string; text: string }>;
}

export const KEY = "learning";

export function learningPart(realm: Realm): LearningState {
  const d = societyPart<Partial<LearningState>>(realm, KEY, () => ({}));
  d.places ??= {};
  d.apprentices ??= {};
  d.counts ??= {};
  d.last ??= [];
  return d as LearningState;
}

export const peekLearning = (realm: Realm | null | undefined): LearningState | undefined => (realm ? peekPart<LearningState>(realm, KEY) : undefined);

export function placeLe(realm: Realm, site: string): PlaceLearning {
  return (learningPart(realm).places[site] ??= {
    week: 0,
    readers: 0,
    schooled: 0,
    books: 0,
    forbidden: 0,
    copyists: 0,
    ways: {},
    drift: 0,
    mixed: 0,
    days: [],
    works: [],
    queue: 0,
    stayed: 0,
    tongues: [],
    interpreters: 0,
    bench: 0,
    letters: 0,
    known: [],
    notices: [],
    heard: 0,
  });
}

export function count(realm: Realm, key: string, n = 1): void {
  const c = learningPart(realm).counts;
  c[key] = (c[key] ?? 0) + n;
  heartbeat(realm, "learning", n);
}

export function note(realm: Realm, day: number, site: string, text: string): void {
  const l = learningPart(realm).last;
  l.push({ day, site, text });
  capList(l, 60);
}

export const leDice = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): Rng => streamFor(realm.seed, "learning103", ...keys);
export const leUnit = (realm: Pick<Realm, "seed">, ...keys: Array<string | number>): number => unitFor(realm.seed, "learning103", ...keys);

export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const r2 = (x: number): number => Math.round(x * 100) / 100;

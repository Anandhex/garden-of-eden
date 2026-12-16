import type { CrowdDay, CrowdMap, CrowdRoster, SocialClass } from "./crowd.js";
import type { RealmView } from "./protocol.js";

/**
 * The admin world view (N17, `/admin`): shapes sent by `GET /api/admin/*`. The admin
 * view shows the truth (what really happened), not what the player knows, and
 * changes nothing except the clock (`POST /api/admin/time`).
 *
 * People are named by **refs**, one string for any kind of person:
 * `player`, `cast:<persona id>`, `figure:<figure id>`, `town:<townsperson id>`,
 * `beast:<creature uid>`, and `place:<settlement id>` for a place.
 */

export type AdminSource = "game" | "realm" | "director";

/** One row in the admin event stream: any of the three kinds of event, made alike. */
export interface AdminEvent {
  /** "e:<GameEvent.id>", "n:<RealmNews.id>", "d:<day>:<kind>:<target>" (a push) or "l:<n>" (the director's log). */
  ref: string;
  day: number;
  hour: number;
  source: AdminSource;
  /** GameEvent.kind, RealmNews.kind or the push's kind. */
  kind: string;
  /** What happened: details, the news text, or the push's reason. */
  text: string;
  /** 1..10. */
  importance: number;
  /** The settlement it happened in, where known. */
  site: string | null;
  /** Person refs involved. */
  people: string[];
  /** Faction ids involved. */
  factions: string[];
  /** The reason behind it: the director's reason, a war's cause, an NPC's choice (N38 later). */
  why: string | null;
  /** The events that caused it (N20). */
  causedBy: string[];
  /** What it led to (N20), by ref: the other way along the same links. */
  ledTo?: string[];
  /** The day the player learned of it (N24: the gap between the truth and what they know), or null while they don't know it. */
  playerKnows?: number | null;
  /** Where it sits in the stream, for the cursor: "day:hour:rank:n". */
  at: string;
}

export interface AdminEventQuery {
  site?: string;
  faction?: string;
  person?: string;
  kind?: string;
  minImportance?: number;
  source?: AdminSource;
  /** A cursor from an earlier page: only rows after it. */
  after?: string;
  limit?: number;
}

export interface AdminEventsPage {
  /** Newest first. */
  events: AdminEvent[];
  /** The newest row's cursor in the whole stream (not just this page): pass it as `after` to poll. */
  cursor: string | null;
  /** How many rows matched before `limit`. */
  matched: number;
  /** Names for the refs in these rows (people, and `place:<id>` for sites). */
  names: Record<string, string>;
}

export interface AdminClock {
  day: number;
  hour: number;
  minute: number;
  paused: boolean;
}

/** Where things are on the realm map beyond the places themselves. */
export interface AdminMapLayer {
  packs: Array<{ id: string; species: string; count: number; near: string; x: number; y: number }>;
  /** A war, drawn as a line between the warring sides' seats. */
  fronts: Array<{ attackers: string; defenders: string; cause: string; score: number; from: { x: number; y: number }; to: { x: number; y: number } }>;
  /** Journeys on the road now (N26 Part E): caravans, couriers, travellers, each where its formula puts it. */
  caravans: Array<{ from: string; to: string; x: number; y: number; kind?: string; size?: number }>;
  /** Armies in the field (N55): where each camp is, and where it is bound. */
  armies?: Array<{ id: string; name: string; x: number; y: number; target?: { x: number; y: number }; siege: boolean }>;
  /** What the map can't show yet, for the legend. */
  missing: string[];
  /** Liveness by place (N92 A9): how many different kinds of thing happened at each place in the last month (`kinds`), and events all told. */
  heat?: Array<{ site: string; x: number; y: number; kinds: number; events: number }>;
}

export type ClassCounts = Partial<Record<SocialClass, number>>;

export interface AdminOverview {
  clock: AdminClock;
  realm: RealmView | null;
  layer: AdminMapLayer;
  totals: { kingdoms: number; settlements: number; population: number; figuresAlive: number; figuresDead: number; factions: number; wars: number; treaties: number };
  /** People by class for the settlements worked out so far (a few more with each request); the rest come with the place card. */
  classes: Record<string, ClassCounts>;
  classesPending: number;
  /** `describeRealm`: the lines `npm run sim:realm` prints. */
  summary: string[];
  /** N104 A6: the realm map year by year (each place's crown and people, lost or overrun; wars; places sick), for the map's time slider. */
  history?: AdminRealmYear[];
}

/** N104 A7: the yearly numbers of the last `npm run sim:years` for each seed (read from saves/balance-report.json; no run in the server). */
export interface AdminSeeds {
  /** Where the report was read from, or null when there is none yet. */
  file: string | null;
  years: number;
  live: string;
  seeds: Array<{ seed: number; hash: string; failed: string[]; yearly: AdminSeedYear[] }>;
}
export interface AdminSeedYear {
  day: number;
  population: number;
  food: number;
  prosperity: number;
  wars: number;
  factions: number;
  abandoned: number;
  fallen: number;
  coin: number;
  journeys: number;
  starving: number;
}

/** One year of the realm map (N104 A6). */
export interface AdminRealmYear {
  day: number;
  year: number;
  places: Array<{ id: string; k: string | null; pop: number; lost?: 1; fallen?: 1 }>;
  wars: Array<[string, string]>;
  plagues: string[];
  roads: number;
}

export interface AdminTiming {
  last: number;
  p50: number;
  p95: number;
  count: number;
}

/** One tick budget against what was measured. `status`: ok (under 75%), warn (under 100%), over, idle (not measured yet). */
export interface AdminBudgetRow {
  name: string;
  label: string;
  budgetMs: number;
  p95Ms: number | null;
  ratio: number | null;
  status: "ok" | "warn" | "over" | "idle";
}

/** One kind of model call today. `cap` is null when the kind has none (talking). */
export interface AdminModelKind {
  kind: string;
  callsToday: number;
  cap: number | null;
  avgMs: number;
  droppedToday: number;
  droppedTotal: number;
  tokensIn: number;
  tokensOut: number;
}

export interface AdminBudgets {
  tick: AdminBudgetRow[];
  model: AdminModelKind[];
  queue: { length: number; estimatedWaitMs: number; maxWaitMs: number; running: string | null; dropped: number };
  /** Median and worst player first-token times, ms (null: no talk yet), against the target. */
  talk: { firstTokenMs: { last: number; worst: number } | null; targetMs: number };
  /** The browser's side, which only the browser can measure: `?fps=1`. */
  frame: { capitalCrowdMs: number; capitalMinuteMs: number; targetFps: number };
}

export interface AdminHealth {
  clock: AdminClock;
  /** Milliseconds per call, by step name (the last 200 calls). */
  tickMs: Record<string, AdminTiming>;
  counts: Record<string, number>;
  /** `realm.stats`: what has happened, by kind. */
  stats: Record<string, number>;
  /** N19: each budget and how close it is. */
  budgets: AdminBudgets;
  /** The numbers `npm run sim:realm` prints. */
  summary: string[];
}

export type AdminCardKind = "cast" | "figure" | "townsperson" | "beast" | "player" | "place" | "item" | "society" | "stories" | "chronicle" | "alarms" | "years" | "followed";

/** A line chart on a card (N92 A3: a place's people, food, coin and care over the years). `x` are days; each series its own scale. */
export interface AdminChart {
  title: string;
  x: number[];
  series: Array<{ name: string; values: number[] }>;
}

/** One step of a cause tree (N92 A4): an event or a piece of news, and what led to it (back) or what it set off (forward). */
export interface AdminCauseNode {
  ref: string;
  day: number | null;
  text: string;
  kind: string;
  children: AdminCauseNode[];
}

export interface AdminCauseTree {
  ref: string;
  back: AdminCauseNode;
  forward: AdminCauseNode;
}

/** A group of facts on a card. `rows` are [label, value, ref?]: a ref makes the value a link. */
export type AdminSection = { title: string; rows: Array<[string, string, string?]> } | { title: string; unavailable: string };

/** One hour of a townsperson's day. */
export interface AdminHour {
  hour: number;
  doing: string;
  x: number;
  y: number;
  visible: boolean;
  /** The building they're in when indoors. */
  inside: string | null;
}

export interface AdminCard {
  ref: string;
  kind: AdminCardKind;
  name: string;
  subtitle: string;
  alive: boolean;
  /** The settlement they're in, if they are anywhere in particular. */
  site: string | null;
  siteName: string | null;
  /** What they're doing now, in words. */
  doing: string;
  sections: AdminSection[];
  /** A townsperson's day, hour by hour: no simulation, worked out from the roster, the map and the clock. */
  day?: AdminHour[];
  /** Roster facts can shift until storage freezes them (N18): "rolled on day N". */
  rolledOn?: number;
  /** Where to draw them: their settlement's map, with this townsperson picked out (`id` is empty for the talking cast, whose spots are the live game's). */
  follow?: { site: string; id: string };
  /** On a journey (N26 Part E): where they are on the realm map now (map units), and which journey. */
  road?: { journey: string; x: number; y: number; state: string };
  /** Charts drawn under the sections (N92 A3). */
  charts?: AdminChart[];
  /** Filters a feed card offers (N92 A1: kingdoms, places and kinds), as [value, label]. */
  filters?: { kingdoms: Array<[string, string]>; places: Array<[string, string]>; kinds: string[] };
}

/** A journey on the roads, for the Roads panel (N26 Part E). */
export interface AdminJourney {
  id: string;
  kind: string;
  /** "Maud Reed of Ashby, going to market in Highdale". */
  text: string;
  /** "on the road near the Willow Ford inn", "resting at Highdale", "arriving day 14". */
  where: string;
  from: string;
  to: string;
  depart: number;
  arrive: number;
  /** Realm map units, where the party leads now. */
  x: number;
  y: number;
  state: string;
  carries: Array<{ news: string; text: string; from: string }>;
  party: Array<{ ref: string; name: string; role: string }>;
  cargo?: Record<string, number>;
}

export interface AdminRoads {
  day: number;
  /** Journeys not yet closed, by kind. */
  journeys: AdminJourney[];
  /** Counts by kind of those on the road at this minute. */
  onTheRoad: Record<string, number>;
  /** Packs' and gangs' stretches of road (N26F), with a pack's beasts (each a row: age, scars, wins, kills). */
  territories?: Array<{ id: string; kind: "pack" | "gang"; owner: string; name: string; road: string; t0: number; t1: number; strong: boolean; beasts: string[] }>;
  /** Mine watches (N26F): guards posted and swords hired, by place. */
  watches?: Array<{ site: string; name: string; level: number; guards: string[]; hired: Array<{ name: string; from: string; wage: number; until: number }> }>;
  /** Places in the wilds from the realm's state (N27): all of them, known to the player or not; and the finds reported. */
  wilds?: Array<{ id: string; kind: string; name: string; x: number; y: number; known: boolean }>;
  finds?: Array<{ poi: string; name: string; to: string; day: number; paid: number }>;
}

/** Who carried a piece of news where, back to where it happened. */
export interface AdminNewsChain {
  news: string;
  text: string;
  steps: Array<{ site: string; name: string; day: number; via: string; viaText: string | null }>;
}

export interface AdminSearchHit {
  ref: string;
  kind: AdminCardKind;
  name: string;
  detail: string;
  site: string | null;
}

export interface AdminSearchResult {
  hits: AdminSearchHit[];
  /** False while the townsfolk of some places are still being listed: ask again. */
  complete: boolean;
  /** Settlements listed so far / in all. */
  indexed: number;
  places: number;
}

/** One rumour about the player, and who has heard it. */
export interface AdminBelief {
  key: string;
  text: string;
  truth: string;
  firstHeard: number;
  holders: Array<{ ref: string; name: string; accuracy: number; heardFrom: string | null; day: number }>;
}

/** What one NPC makes of the player. */
export interface AdminOpinion {
  ref: string;
  name: string;
  trust: number;
  fear: number;
  respect: number;
  affection: number;
  grudge: string | null;
  goals: string[];
  /** What is owed between them and the player: favours, a loan. */
  owes: string[];
  rumours: Array<{ key: string; text: string; accuracy: number }>;
}

export interface AdminPlayerView {
  name: string;
  money: number;
  bounty: number;
  reputation: { trust: number; fear: number; respect: number; affection: number } | null;
  standing: Record<string, number>;
  opinions: AdminOpinion[];
  beliefs: AdminBelief[];
  /** What later phases add about the player (N39's first hour, N42's grade, N43's notable items, N44's nemeses): a titled table each. */
  sections?: Array<{ title: string; rows: Array<[string, string]> }>;
}

export interface AdminPinned {
  cards: AdminCard[];
  /** Refs that no longer lead anywhere. */
  missing: string[];
  player: AdminPlayerView | null;
}

/** The crowd of one settlement, for drawing it: the map, the people and the clock to place them by. */
export interface AdminCrowd {
  site: string;
  name: string;
  map: CrowdMap;
  roster: CrowdRoster;
  day: CrowdDay;
  clock: AdminClock;
}

export type AdminTimeAction = "pause" | "resume" | "step-hour" | "step-day" | "fast";

export interface AdminTimeRequest {
  action: AdminTimeAction;
  /** For "fast": how many days (up to 30). */
  days?: number;
}

export interface AdminTimeResponse {
  ok: boolean;
  message: string;
  clock: AdminClock;
  /** Days or hours that actually passed. */
  advanced: number;
}

// ---------- steering NPCs (the admin's hand) ----------

/**
 * What the admin can do to a talking NPC (`POST /api/admin/steer`). Each one changes what the NPC is told on their next turns (their
 * `<situation>`), so the model (Ollama, Hermes or Claude) plays it; none of them makes a person.
 */
export type AdminSteerAction = "whisper" | "goal" | "call" | "feel" | "regard" | "memory" | "rumour" | "feud" | "bond" | "clear" | "master";
/** `master`: run the master model's morning now (it picks whom to push itself; `who` is ignored). */
export const ADMIN_STEER_ACTIONS: readonly AdminSteerAction[] = ["whisper", "goal", "call", "feel", "regard", "memory", "rumour", "feud", "bond", "clear", "master"];
export const ADMIN_STEER_MOODS = ["happy", "neutral", "annoyed", "angry", "afraid", "sad"] as const;
export const ADMIN_STEER_EMOTIONS = ["pride", "gratitude", "joy", "grief", "embarrassment", "resentment", "worry"] as const;
export const ADMIN_STEER_AXES = ["trust", "fear", "respect", "affection"] as const;

export interface AdminSteerRequest {
  action: AdminSteerAction;
  /** The NPC: a talker's id, or a card ref (`cast:<id>`, `town:<id>`). A townsperson who has never talked becomes a talker first. */
  who: string;
  /** whisper, goal, call, memory, rumour: the words. feel: what the feeling is about. feud, bond: the reason. */
  text?: string;
  /** whisper, goal, call: how many days it lasts (whisper 3, goal 7, call 1 by default; at most 30). */
  days?: number;
  /** feel */
  mood?: (typeof ADMIN_STEER_MOODS)[number];
  /** One of ADMIN_STEER_EMOTIONS, or any other kind of emotion the world has come to know (N95). */
  emotion?: string;
  /** feel: 0..1 (default 0.6). */
  strength?: number;
  /** regard: which feeling toward the player, and by how much (-50..50). */
  axis?: (typeof ADMIN_STEER_AXES)[number];
  delta?: number;
  /** memory: 1..10 (default 6); good, bad or neither for the player. */
  importance?: number;
  valence?: -1 | 0 | 1;
  /** rumour: who it is about (an NPC id or ref, or "player"), and whether it is true. */
  about?: string;
  truth?: "true" | "exaggerated" | "false";
  /** feud, bond: the other NPC (id or ref). */
  with?: string;
  /** clear: one note's id; without it, every note on them. */
  id?: string;
  /** Who pushed: the admin by hand (the default) or the master model (server/src/game/master.ts). */
  by?: "admin" | "master";
  /** Why, in the pusher's words (the master always says). */
  why?: string;
}

/** A standing nudge on an NPC: a whisper, a goal, or a call to come over to the player. */
export interface AdminSteerNote {
  id: string;
  kind: "whisper" | "goal" | "call";
  text: string;
  day: number;
  /** The last day it holds. */
  until: number;
  /** A goal or call they have already raised with the player. */
  raised?: boolean;
  /** Who put it there: the admin, or the master model. */
  by: "admin" | "master";
  /** Why (the master's reason). */
  why?: string;
}

export interface AdminSteerResponse {
  ok: boolean;
  message: string;
  /** The NPC's talker id, once known. */
  who?: string;
  /** Their standing notes after the action. */
  notes?: AdminSteerNote[];
}

/** Every NPC with standing notes, and what the master and the admin did lately (`GET /api/admin/steering`). */
export interface AdminSteering {
  day: number;
  /** Is the master model on (MASTER), and how many pushes a day. */
  master: { on: boolean; pushes: number };
  npcs: Array<{ id: string; ref: string; name: string; where: string | null; notes: AdminSteerNote[] }>;
  /** Newest first: every push (by the admin or the master), and the master's refused proposals with why. */
  log: Array<{ day: number; by: "admin" | "master"; ok: boolean; text: string; why: string; people: string[] }>;
}

// ---------- tuning (N95 step 2) ----------

/** One knob: a number a system plays by, kept in the world's database once it is set away from the code's default. */
export interface AdminKnob {
  key: string;
  area: string;
  about: string;
  def: number;
  min: number;
  max: number;
  int: boolean;
  value: number;
  /** Set away from its default in this world. */
  changed: boolean;
}

export interface AdminTuning {
  day: number;
  knobs: AdminKnob[];
  /** With `?key=`: that knob's changes, newest first. */
  history?: { key: string; changes: Array<{ day: number; by: string; why: string; before: number | null; after: number | null }> };
}

/** `value` null: back to the default. */
export interface AdminTuneRequest {
  key: string;
  value: number | null;
  why?: string;
}

export interface AdminTuneResponse {
  ok: boolean;
  message: string;
}

// ---------- catalog (N95 step 4) ----------

/** One kind of the world's catalog (a feeling, a trait, a creature...). */
export interface AdminDef {
  type: string;
  id: string;
  name: string;
  rev: number;
  /** base: from the starting pack; director: made by the director; derived: made from a person or creature; admin: made or changed here. */
  origin: string;
  status: string;
  parent: string | null;
  cause: string | null;
  born: number;
  about: string;
}

export interface AdminCatalog {
  day: number;
  types: Array<{ type: string; count: number; own: number }>;
  /** The kinds this world made or changed, newest first. */
  own: AdminDef[];
  /** With `?type=`: every kind of that type. */
  list?: AdminDef[];
  /** With `?type=&id=`: that kind's entry and its changes, oldest first. */
  def?: { def: AdminDef; data: unknown; history: Array<{ rev: number; day: number; by: string; why: string; status: string; before: string | null; after: string }> };
  /** The director's budgets for new kinds this season. */
  budget: { season: number; perSeason: number; perKingdom: number; alive: number; maxMade: number };
}

export const ADMIN_DEF_ACTIONS = ["new", "edit", "retire", "undo"] as const;
export type AdminDefAction = (typeof ADMIN_DEF_ACTIONS)[number];

/** `new` and `edit` take `kind` and `data` (the entry, with its id); `retire` and `undo` take `type` and `id`. */
export interface AdminDefRequest {
  action: AdminDefAction;
  kind?: "emotion" | "trait";
  data?: unknown;
  type?: string;
  id?: string;
  why?: string;
}

export interface AdminDefResponse {
  ok: boolean;
  message: string;
}

// ---------- cursors ----------

/** A row's place in the stream: "day:hour:rank:n". Rows are ordered by these four numbers. */
export function atKey(day: number, hour: number, rank: number, n: number): string {
  return `${day}:${hour}:${rank}:${n}`;
}

/** Negative if `a` is earlier in the stream than `b`, positive if later, 0 if the same place. */
export function compareAt(a: string, b: string): number {
  const x = a.split(":").map(Number);
  const y = b.split(":").map(Number);
  for (let i = 0; i < 4; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** What is known, and by how many (N33): the Gossip panel. */
export interface AdminGossip {
  /** The things most people know, with what they say and the truth beside it. */
  popular: Array<{ ref: string; text: string; count: number }>;
  rows: number;
  /** The most items anyone holds (the cap is 24). */
  mostHeld: number;
  people: number;
  /** Is gossip on (GOSSIP=off turns it off)? */
  on: boolean;
}

/** Who knows one thing and where (N33): the places in the order they learned it, and a few of the people with their versions. */
export interface AdminKnowers {
  ref: string;
  /** The truth, as the records have it, and null if the record is gone. */
  truth: string | null;
  total: number;
  places: Array<{ site: string; name: string; count: number; people: number; firstDay: number }>;
  holders: Array<{ ref: string; name: string; site: string; siteName: string; day: number; accuracy: number; from: string; told: string | null; wrong: boolean }>;
}

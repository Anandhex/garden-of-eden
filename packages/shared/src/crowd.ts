/**
 * The townsfolk (N16): everyone who lives in a place, on its map, going about
 * their day minute by minute. The server rolls who they are (the roster: name,
 * class, job, faction, home, workplace; game/realm/townsfolk.ts); where they are
 * at any minute is worked out here, from the roster, the map and the clock, the
 * same way on the server and in the browser. Nothing is sent per step and nothing
 * costs a model call: a person becomes a talking NPC only when the player talks to
 * them.
 *
 * A day: asleep at home, up and out, the walk to work (at their own pace, by the
 * shortest way), work (roaming a little about their spot, in and out of the
 * building for indoor trades), a midday break at the inn, the market or the well,
 * errands, an evening out for some, home to bed. Slaves work longer and rest less;
 * nobles take their ease; guards stand watches round the clock; children play.
 * People standing near each other talk (chatLines): what they say depends on their
 * rank (bows, deference and scorn), their factions (old grudges) and the day.
 */

import { asleep, atMidnight, begins, FELT, lives, type FolkNeeds, type HomeStore, type Stretch } from "./needs.js";
import { HOSTILE, type ChatterMark, type InteractionKind } from "./chatter.js";

// ---------- who they are ----------

/** Social classes, lowest first. */
export const CLASSES = ["slave", "serf", "commoner", "artisan", "merchant", "clergy", "gentry", "noble", "royal"] as const;
export type SocialClass = (typeof CLASSES)[number];

/** Standing in the pecking order: higher outranks lower. Artisans and merchants stand level. */
export const CLASS_RANK: Record<SocialClass, number> = { slave: 0, serf: 1, commoner: 2, artisan: 3, merchant: 3, clergy: 4, gentry: 5, noble: 6, royal: 7 };

export const CLASS_WORDS: Record<SocialClass, string> = {
  slave: "slave",
  serf: "serf",
  commoner: "commoner",
  artisan: "craftsman",
  merchant: "merchant",
  clergy: "cleric",
  gentry: "gentry",
  noble: "noble",
  royal: "royal",
};

/** Clothes by class (sprite colour); each person's is shaded a little from it. */
export const CLASS_COLORS: Record<SocialClass, string> = {
  slave: "#6f6455",
  serf: "#8a8455",
  commoner: "#a2865c",
  artisan: "#7d5f45",
  merchant: "#3f7f6f",
  clergy: "#ddd6c2",
  gentry: "#4f6fa0",
  noble: "#83408a",
  royal: "#d4a017",
};

export const JOBS = [
  "farmer",
  "labourer",
  "porter",
  "washer",
  "weaver",
  "carpenter",
  "cobbler",
  "tailor",
  "potter",
  "smith",
  "apprentice",
  "baker",
  "stallholder",
  "merchant",
  "innkeeper",
  "server",
  "guard",
  "courier",
  "knight",
  "priest",
  "acolyte",
  "clerk",
  "scholar",
  "courtier",
  "noble",
  "royal",
  "servant",
  "slave",
  "child",
  "elder",
  "beggar",
  "miner",
  "hunter",
  // Living off the land (N28): out to the woods for simples, out to the water for fish, both sold at home.
  "herbalist",
  "fisher",
  "adventurer",
  // A fighter for hire (N26F decision 13): towns with too few guards hire them from the cities, for coin.
  "sellsword",
] as const;
export type Job = (typeof JOBS)[number];

export interface JobInfo {
  /** "a farmer", for the words. */
  words: string;
  /** They keep goods to sell (only traders do). */
  sells: boolean;
  /** Works out of doors all day (stays in in a storm). */
  outdoor?: boolean;
  /** Works inside a building, coming out now and then. */
  indoor?: boolean;
}

export const JOB_INFO: Record<Job, JobInfo> = {
  farmer: { words: "farmer", sells: false, outdoor: true },
  labourer: { words: "labourer", sells: false, outdoor: true },
  porter: { words: "porter", sells: false, outdoor: true },
  washer: { words: "washerwoman", sells: false, outdoor: true },
  weaver: { words: "weaver", sells: true, indoor: true },
  carpenter: { words: "carpenter", sells: false },
  cobbler: { words: "cobbler", sells: true, indoor: true },
  tailor: { words: "tailor", sells: true, indoor: true },
  potter: { words: "potter", sells: true },
  smith: { words: "smith", sells: true },
  apprentice: { words: "apprentice", sells: false },
  baker: { words: "baker", sells: true, indoor: true },
  stallholder: { words: "stallholder", sells: true, outdoor: true },
  merchant: { words: "merchant", sells: true },
  innkeeper: { words: "innkeeper", sells: true, indoor: true },
  server: { words: "serving hand", sells: false, indoor: true },
  guard: { words: "guard", sells: false },
  courier: { words: "crown courier", sells: false },
  knight: { words: "knight", sells: false },
  priest: { words: "priest", sells: false, indoor: true },
  acolyte: { words: "acolyte", sells: false, indoor: true },
  clerk: { words: "clerk", sells: false, indoor: true },
  scholar: { words: "scholar", sells: false, indoor: true },
  courtier: { words: "courtier", sells: false, indoor: true },
  noble: { words: "noble", sells: false },
  royal: { words: "royal", sells: false },
  servant: { words: "servant", sells: false, indoor: true },
  slave: { words: "slave", sells: false, outdoor: true },
  child: { words: "child", sells: false, outdoor: true },
  elder: { words: "elder", sells: false },
  beggar: { words: "beggar", sells: false, outdoor: true },
  miner: { words: "miner", sells: false },
  hunter: { words: "hunter", sells: false },
  herbalist: { words: "herbalist", sells: true },
  fisher: { words: "fisher", sells: true, outdoor: true },
  adventurer: { words: "adventurer", sells: false },
  sellsword: { words: "sellsword", sells: false },
};

/** One of the townsfolk. Their id is `t_<site>_<n>`; it's their persona id if they come to talk. */
export interface Townsperson {
  id: string;
  name: string;
  gender: "female" | "male";
  age: number;
  cls: SocialClass;
  job: Job;
  /** Their faction (realm faction id) and its name, if they belong to one. */
  faction: string | null;
  factionName: string | null;
  /** The building they live in (index into the map's buildings). */
  home: number;
  /**
   * Where they work: `front:<building>` (outside its door, and in and out of it for indoor trades),
   * `zone:<zone id>` (the market, the fields, the gate), `streets` (about the town, from door to door),
   * `out:<zone id>` (out through an exit, to the mine or the woods) or `home`.
   */
  work: string;
  /** Who they belong to or serve (a slave's master, a servant's employer, a serf's lord), by name. */
  master: string | null;
  /** The townsperson id of their master, when that's one of the townsfolk. */
  masterId: string | null;
  /** The building that is their own shop (N40): it bears their sign. */
  shop?: number;
  color: string;
  /** Devout in the faith of the place's temple (N74): goes to the service on a holy day. */
  devout?: boolean;
  /** Their family, by townsperson id (they may live elsewhere, or be dead). */
  mother?: string;
  father?: string;
  spouse?: string;
}

/** What the street has to talk about this week, all of it true (server game/chatter/street.ts). */
export interface StreetTalk {
  /** What happened to people here: the kind of thing, who was in it (townsperson ids), and the telling ("Rosa Reedson bore a son, Piers"). */
  heard: Array<{ kind: string; about: string[]; text: string }>;
  /** What is true of the place, as its people put it ("The murrain's in the cattle."). */
  place: string[];
  /** The price of bread against the usual. */
  bread: "dear" | "fair" | "cheap";
  lordIs?: "she" | "he";
}

/** Everyone in a place, and what they talk about. */
export interface CrowdRoster {
  site: string;
  /** The map they're on (a settlement's village). */
  map: string;
  /** "Ashby". */
  place: string;
  /** The head of the place, titled ("Mayor Ada Lowe"), and the crown over it ("Queen Maud Reed"). */
  lord: string | null;
  ruler: string | null;
  /** The kingdom's laws: are there slaves, are there serfs. */
  laws: { slavery: boolean; serfdom: boolean };
  people: Townsperson[];
  /** Factions (ids) that despise each other: their members trade insults. */
  rivals: Array<[string, string]>;
  /** Factions that look down on others: [the haughty one, the one they look down on]. */
  scorn: Array<[string, string]>;
  /** What the street has to talk about besides. */
  street?: StreetTalk;
  /** What the town is talking about: the realm's latest news. */
  talk: string[];
}

// ---------- where they go ----------

export interface CrowdZone {
  id: string;
  /** "square", "market", "fields", "gate", "exit_road", "exit_woods", "yard". */
  kind: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface CrowdBuilding {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** "house", "manor", "inn", "smithy", "hall", "temple", "market", "guildhall", "barracks", "granary", "palace". */
  kind?: string;
  /** The tile outside its door, where people come and go. */
  front?: { x: number; y: number };
}

/** What the simulation needs of a map. */
export interface CrowdMap {
  id: string;
  w: number;
  h: number;
  tiles: string[][];
  buildings: CrowdBuilding[];
  zones: CrowdZone[];
  /** Tiles (y * w + x) a fence, a woodpile or a bed stands on (N133, view/dressing.ts): people go round them. */
  blocked?: ReadonlySet<number>;
  /** What the places people work at are set out round (server view/stands.ts): tiles kept for other things, and the market stalls' and the well's ground. */
  set?: { kept: ReadonlySet<number>; stalls?: { x: number; y: number }; well?: { x: number; y: number } };
}

/** What a townsperson set out to do today when they chose something other than their day's work (N38): where they go and to whom. */
export interface CrowdIntent {
  id: string;
  /** confront, insult, attack, steal, revenge, court, recruit, flatter, petition (to a person's door); gossip (to the square); travel (to the gate). */
  kind: string;
  /** The townsperson's id they go to. */
  target?: string;
}

/**
 * A part someone has in what is going on in the place today (a sermon's listener, a guard at the gaol, an elder at the council): from a
 * minute of the day to another they are at their tile there, instead of about their own day. Most of it is the view's staging only (server
 * view/cast.ts): the world's own hours (chatter, encounters) do not see it. The exception is what goes on live (server game/live/): a quarrel in
 * the street and the people who stop to look are where the world has them.
 */
export interface CrowdCast {
  id: string;
  x: number;
  y: number;
  /** The middle of the scene: everyone in it walks there by one way, then to their own tile. */
  via: [number, number];
  from: number;
  to: number;
  /** "listening to the preacher". */
  doing: string;
  /** What they hold: spear, ledger, basket, torch... (the view's to draw). */
  hold?: string;
  /** On horseback. */
  mount?: boolean;
  /** Lying down. */
  lying?: boolean;
  /** Trading blows with whoever is in front of them. */
  fight?: boolean;
  facing?: "n" | "e" | "s" | "w";
}

/** Today's conditions. */
export interface CrowdDay {
  weather: string;
  festival: boolean;
  /** Sunrise and sunset, minutes from midnight (N30): the working day follows the light. Unset: the old fixed hours. */
  rise?: number;
  set?: number;
  /** The season (N30): people keep indoors more in winter. */
  season?: string;
  /** Harvest days (N30): farmers work late. */
  harvest?: boolean;
  /** The place's mood (N36), when one shows: grief, fear, anger, joy, hope, unease. Fewer out in grief and fear; talk follows it. */
  mood?: string;
  /** Townsfolk who chose to do something else with their day (N38). */
  intents?: CrowdIntent[];
  /** A curfew from dusk (N58): everyone but the watch is home by sunset, and the festival is kept indoors. */
  curfew?: boolean;
  /** Longer slave hours (N58, a crackdown in a slave kingdom): slaves are up an hour earlier, rest less and work late (a curfew still sends them in). */
  slaveHours?: boolean;
  /** A holy day with a service in the place's temple (N74): the devout spend the morning there. */
  service?: boolean;
  /** The share of the place who are ill in bed today (0..1): a few always, many in a sickness. */
  ill?: number;
  /** Who has a part in the place's scenes today (the view's staging). */
  cast?: CrowdCast[];
  /** A fight at the edge of the place (N110): everyone with no part in it is behind a barred door between these minutes. */
  alarm?: { from: number; to: number };
  /** What today asks of people besides, or instead of, their usual day (N122), the most pressing first. */
  tasks?: CrowdTask[];
  /** What the farm work is at this time of year; `yard`: it is done at home, not in the fields (threshing, mending). */
  farm?: { work: string[]; yard?: boolean };
  /** Shut today: the mine after a fall, the gates against a sickness or an army. Whoever works out there has no work. */
  shut?: Array<"mine" | "gate">;
  /** Where people may sit down to eat and drink besides the inns (N127), by building; how fond of it the place is (0, 1 or 2). */
  tables?: { love: number; at: Array<{ b: number; name: string; dear?: boolean }> };
  /** The fine shops of the place (N135), by building: where the well-off spend an hour. */
  fine?: number[];
  /** What each house is short of (N128), by building: food, coin, a fire. A house not listed wants for nothing. Unset: needs are not followed. */
  homes?: Record<number, HomeStore>;
  /** What people say to each other of what is coming, going on, or just over. */
  say?: Array<[string, string]>;
}

/**
 * Something people do with part of a day because of what is happening in the world (N122): packing for market, putting up stalls, going to a
 * feast, clearing burned timber, sitting with the bereaved. It takes the place of whatever they would have been at, each in their own time.
 */
export interface CrowdTask {
  key: string;
  /** "putting up the market stalls". */
  doing: string;
  /** `home` (at the door), `in` (indoors at home), `work`, `square`, `market`, `gate`, `fields`, `temple`, `hall`, `inn`, `out` (off along the road), or `b:<building>`. */
  at: string;
  /** The very ground it is done on, when there is some laid out for it. */
  spot?: { x: number; y: number; w: number; h: number };
  hold?: string;
  /** They start somewhere between these minutes, and stay between so many. */
  from: number;
  to: number;
  stay: [number, number];
  /** These people and nobody else. */
  ids?: string[];
  /** Else everyone it suits: living in these houses, of this faction, these trades, this standing, this age (14 and over unless said). */
  homes?: number[];
  faction?: string;
  jobs?: Job[];
  not?: Job[];
  cls?: SocialClass[];
  ages?: [number, number];
  gender?: "female" | "male";
  devout?: boolean;
  /** Only so many of them (0 to 1), by lot; one of each household. */
  share?: number;
  one?: boolean;
  /** A household goes together; or everyone in it at the same time. */
  together?: "home" | "all";
  /** Those who keep a post (a counter, a guard, a court) leave it for this too. */
  post?: boolean;
  /** Done in any weather. */
  wet?: boolean;
}

/** Minutes after a scene in which someone may still be walking back to their day. */
const HOMEWARD = 90;
/** Ways to scenes kept at once. */
const SPOT_FIELDS = 60;

const homeSigs = new WeakMap<object, number>();
const taskSigs = new WeakMap<CrowdTask[], number>();
/** A short signature of what the day asks of people, for the plan cache. */
function taskSig(d: CrowdDay): string {
  let sig = "";
  if (d.tasks && d.tasks.length > 0) {
    let n = taskSigs.get(d.tasks);
    if (n === undefined) taskSigs.set(d.tasks, (n = hashStr(JSON.stringify(d.tasks))));
    sig = String(n);
  }
  let homes = "";
  if (d.homes) {
    let n = homeSigs.get(d.homes);
    if (n === undefined) homeSigs.set(d.homes, (n = hashStr(JSON.stringify(d.homes))));
    homes = `|h${n}`;
  }
  return `${sig}${homes}|${d.farm ? `${d.farm.work.join(",")}${d.farm.yard ? "!" : ""}` : ""}|${d.shut?.join(",") ?? ""}${d.fine ? `|f${d.fine.join(",")}` : ""}${d.tables ? `|${d.tables.love}:${d.tables.at.map((t) => t.b).join(",")}` : ""}`;
}

const intentSigs = new WeakMap<CrowdIntent[], string>();
/** A short signature of the day's intents, for the plan cache. */
function intentSig(d: CrowdDay): string {
  if (!d.intents || d.intents.length === 0) return "";
  let sig = intentSigs.get(d.intents);
  if (sig === undefined) {
    sig = d.intents.map((i) => `${i.id}:${i.kind}:${i.target ?? ""}`).join(",");
    intentSigs.set(d.intents, sig);
  }
  return sig;
}

export interface CrowdPos {
  x: number;
  y: number;
  /** Out on the map (not indoors). */
  visible: boolean;
  /** On the way somewhere (not stopping to talk). */
  moving: boolean;
  /** "at work", "on a break", "heading home". */
  doing: string;
  /** Indoors: the building they're in. */
  inside?: number;
  /** They have a part in a scene here now (or are walking to it): what they hold, whether they ride or lie, which way they face. */
  cast?: { hold?: string; mount?: boolean; lying?: boolean; fight?: boolean; facing?: "n" | "e" | "s" | "w" };
}

export interface Chat {
  a: number;
  b: number;
  /** What `a` says, then what `b` says. */
  lines: [string, string];
  /** The lower of the two bows to the higher. */
  bow: boolean;
  /** What kind of exchange it was, when the server said it was more than a greeting (N37). */
  kind?: InteractionKind;
  /** Who did it (`a` or `b`) for a kind that has an actor. */
  actor?: number;
}

/** The key a chat is looked up by in the server's marks: the two roster indices (either way round) and the minute bucket. */
export const markKey = (a: number, b: number, k: number): string => (a < b ? `${a}|${b}|${k}` : `${b}|${a}|${k}`);

export type Target = { k: "in"; b: number } | { k: "front"; b: number } | { k: "zone"; z: string } | { k: "out"; z: string } | { k: "spot"; x: number; y: number } | { k: "ground"; x: number; y: number; w: number; h: number };

export interface PlanEntry {
  at: number;
  t: Target;
  doing: string;
  /** The tile they set out from, once worked out. */
  from?: number;
  /** What they carry there: a basket to market, a bucket to the well, a baby. */
  hold?: string;
}

/** A time someone spends off the map, and what they do there, one thing after another. */
export interface OutSpell {
  from: number;
  to: number;
  parts: Array<{ from: number; doing: string; hold?: string }>;
}

/** What slows whoever carries it. */
const HEAVY = new Set(["sack", "timber", "plank", "bucket", "crate", "log", "handcart", "bier"]);
/**
 * Tiles someone walks in a game minute (N123): a grown person nearly keeps up with the player (seven); the small, the old and the laden
 * don't, and snow and storms slow everybody.
 */
export function paceOf(p: Pick<Townsperson, "id" | "age">, d?: Pick<CrowdDay, "weather">, hold?: string): number {
  const own = p.age < 5 ? 2.5 : p.age < 10 ? 4 : p.age < 60 ? 5 + (hashStr(p.id) % 3) / 2 : p.age < 75 ? 4 : 3;
  return own * (hold && HEAVY.has(hold) ? 0.75 : 1) * (d?.weather === "snow" ? 0.7 : d?.weather === "storm" ? 0.8 : 1);
}

/** Minutes a person stays at one spot before shifting a step or two. */
export const WANDER_MINUTES = 4;
/** Minutes two people keep at one exchange. */
export const CHAT_MINUTES = 3;

// ---------- hashing (the same on server and client) ----------

/** FNV-1a: a stable 32-bit hash of a string. */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mulberry32: a small seeded generator, 0..1. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mix = (...parts: Array<string | number>) => hashStr(parts.join("|"));

// ---------- the simulation ----------

const SOLID = new Set(["tree", "wall", "water", "door"]);
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Where the townsfolk of one map are. Distance fields (one per place people go) and
 * each person's plan for the day are worked out once and kept.
 */
export class CrowdSim {
  private readonly fields = new Map<string, Int16Array>();
  private readonly masks = new Map<string, Uint8Array>();
  private readonly tileLists = new Map<string, number[]>();
  private readonly plans = new Map<string, { key: string; plan: PlanEntry[] }>();
  private readonly byKind = new Map<string, number[]>();
  private readonly zoneIds = new Set<string>();
  readonly index = new Map<string, number>();

  constructor(
    readonly map: CrowdMap,
    /** Who's here; swapped for a fresh copy (new news, a new lord) when the people are the same. */
    public roster: CrowdRoster,
  ) {
    map.buildings.forEach((b, i) => {
      if (!b.kind || !b.front) return;
      const list = this.byKind.get(b.kind) ?? [];
      list.push(i);
      this.byKind.set(b.kind, list);
    });
    for (const z of map.zones) this.zoneIds.add(z.id);
    roster.people.forEach((p, i) => this.index.set(p.id, i));
  }

  private solid(x: number, y: number): boolean {
    const t = this.map.tiles[y]?.[x];
    return t === undefined || SOLID.has(t) || this.map.blocked?.has(y * this.map.w + x) === true;
  }

  /** Can someone stand on this tile? */
  stands(x: number, y: number): boolean {
    return !this.solid(x, y);
  }

  /** Buildings of a kind (with a door). */
  buildingsOf(kind: string): number[] {
    return this.byKind.get(kind) ?? [];
  }

  hasZone(id: string): boolean {
    return this.zoneIds.has(id);
  }

  private key(t: Target): string {
    return t.k === "ground" ? `g${t.x},${t.y},${t.w},${t.h}` : t.k === "spot" ? `s${t.x},${t.y}` : t.k === "in" || t.k === "front" ? `b${t.b}` : `z${t.z}`;
  }

  /** The tiles someone can stand on at a target (indices y*w+x). */
  private tilesOf(t: Target): number[] {
    const key = this.key(t);
    const hit = this.tileLists.get(key);
    if (hit) return hit;
    const { w } = this.map;
    const out: number[] = [];
    if (t.k === "in" || t.k === "front") {
      const f = this.map.buildings[t.b]?.front;
      if (f && !this.solid(f.x, f.y)) {
        out.push(f.y * w + f.x);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !this.solid(f.x + dx, f.y + dy)) out.push((f.y + dy) * w + f.x + dx);
      }
    } else if (t.k === "spot") {
      for (let r = 0; r <= 3 && out.length === 0; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !this.solid(t.x + dx, t.y + dy)) out.push((t.y + dy) * w + t.x + dx);
    } else if (t.k === "ground") {
      // The ground and a step round it.
      for (let y = t.y - 1; y <= t.y + t.h; y++) for (let x = t.x - 1; x <= t.x + t.w; x++) if (!this.solid(x, y)) out.push(y * w + x);
    } else {
      const z = this.map.zones.find((x) => x.id === t.z);
      if (z) for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++) if (!this.solid(x, y)) out.push(y * w + x);
    }
    // Nowhere to stand: the square, or anywhere open.
    if (out.length === 0) {
      const sq = this.map.zones.find((x) => x.kind === "square");
      if (sq && !(t.k === "zone" && t.z === sq.id)) out.push(...this.tilesOf({ k: "zone", z: sq.id }));
      else for (let i = 0; i < this.map.w * this.map.h && out.length === 0; i++) if (!this.solid(i % w, Math.floor(i / w))) out.push(i);
    }
    this.tileLists.set(key, out);
    const mask = new Uint8Array(this.map.w * this.map.h);
    for (const i of out) mask[i] = 1;
    this.masks.set(key, mask);
    return out;
  }

  /** Steps from every tile to a target (-1: no way there). */
  private field(t: Target): Int16Array {
    const key = this.key(t);
    const hit = this.fields.get(key);
    if (hit) return hit;
    const { w, h } = this.map;
    const f = new Int16Array(w * h).fill(-1);
    const queue: number[] = [];
    for (const i of this.tilesOf(t)) {
      f[i] = 0;
      queue.push(i);
    }
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head]!;
      const x = i % w;
      const y = (i - x) / w;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (f[n] !== -1 || this.solid(nx, ny)) continue;
        f[n] = f[i]! + 1;
        queue.push(n);
      }
    }
    this.fields.set(key, f);
    return f;
  }

  /** Where someone stands at a target at an absolute minute: their own spot there, shifting a step or two now and then. */
  private restAt(p: Townsperson, t: Target, abs: number): number {
    const tiles = this.tilesOf(t);
    const key = this.key(t);
    const anchor = tiles[mix(p.id, key) % tiles.length]!;
    const mask = this.masks.get(key)!;
    const { w } = this.map;
    const ax = anchor % w;
    const ay = (anchor - ax) / w;
    const cands: number[] = [anchor];
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = ax + dx;
        const y = ay + dy;
        if ((dx || dy) && x >= 0 && y >= 0 && x < w && y < this.map.h && mask[y * w + x]) cands.push(y * w + x);
      }
    }
    const k = Math.floor(abs / WANDER_MINUTES);
    // Half the time they're at their own spot; otherwise a step or two from it.
    const r = mix(p.id, k);
    return r % 2 === 0 ? anchor : cands[r % cands.length]!;
  }

  private tileOf(t: Target): number {
    return this.tilesOf(t)[0]!;
  }

  /** Walk for `minutes` at `pace` along the shortest way from `from` towards `t`. Returns the tile, whether they got there, and for how many whole minutes they have been there. */
  private walk(p: Townsperson, from: number, t: Target, minutes: number, pace: number): { at: number; arrived: boolean; left: number } {
    const f = this.field(t);
    const { w, h } = this.map;
    if (f[from] === undefined || f[from]! < 0) return { at: this.tileOf(t), arrived: true, left: minutes };
    const steps = Math.floor(minutes * pace + 1e-9);
    let cur = from;
    let s = 0;
    const seed = hashStr(p.id);
    while (s < steps && f[cur]! > 0) {
      const x = cur % w;
      const y = (cur - x) / w;
      const next: number[] = [];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (f[n] === f[cur]! - 1) next.push(n);
      }
      if (next.length === 0) break;
      cur = next[(seed + s) % next.length]!;
      s++;
    }
    return { at: cur, arrived: f[cur] === 0, left: Math.floor(minutes - s / pace + 1e-9) };
  }

  /** Their plan for a day (kept until the day or the weather changes). */
  plan(p: Townsperson, day: number, d: CrowdDay): PlanEntry[] {
    const key = `${day}|${d.weather}|${d.festival}|${d.rise ?? ""}|${d.season ?? ""}|${d.harvest ? 1 : 0}|${d.mood ?? ""}|${intentSig(d)}|${d.curfew ? 1 : 0}|${d.slaveHours ? 1 : 0}|${d.ill ?? 0}|${d.service ? 1 : 0}|${d.alarm ? `${d.alarm.from}-${d.alarm.to}` : ""}|${taskSig(d)}`;
    const hit = this.plans.get(p.id);
    if (hit && hit.key === key) return hit.plan;
    const plan = dayPlan(this, p, day, d);
    this.plans.set(p.id, { key, plan });
    return plan;
  }

  /** How they are at a minute of a day (N128): what the day so far has done to them. Null where needs are not followed. */
  needsAt(p: Townsperson, day: number, minute: number, d: CrowdDay): FolkNeeds | null {
    if (!d.homes || p.age < 1) return null;
    const plan = this.plan(p, day, d);
    const house = d.homes[p.home];
    const n = atMidnight(stretch(plan[0]!, p), d, house);
    for (let i = 0; i < plan.length && plan[i]!.at <= minute; i++) {
      const s = stretch(plan[i]!, p);
      if (i > 0) begins(n, s, asleep(plan[i - 1]!.doing) && !asleep(s.doing), house);
      const to = Math.min(minute, plan[i + 1]?.at ?? 1440);
      for (let m = plan[i]!.at; m < to; m += STEP) lives(n, s, m, Math.min(STEP, to - m), d, house);
    }
    return n;
  }

  private castKey: CrowdCast[] | undefined;
  private castBy = new Map<string, CrowdCast[]>();
  /** The part (or the parts, one after another) someone has in the day's scenes. */
  private partsOf(id: string, d: CrowdDay): CrowdCast[] | undefined {
    if (!d.cast) return undefined;
    if (this.castKey !== d.cast) {
      this.castKey = d.cast;
      this.castBy = new Map();
      for (const c of d.cast) (this.castBy.get(c.id) ?? this.castBy.set(c.id, []).get(c.id)!).push(c);
      // The scenes change with the days: only so many ways to them are kept.
      const spots = [...this.fields.keys()].filter((k) => k.startsWith("s"));
      for (const k of spots.slice(0, Math.max(0, spots.length - SPOT_FIELDS))) for (const m of [this.fields, this.masks, this.tileLists]) m.delete(k);
    }
    return this.castBy.get(id);
  }

  /** Where a person is at a minute of a day: at their part in a scene when they have one, else about their day. */
  at(p: Townsperson, day: number, minute: number, d: CrowdDay): CrowdPos {
    const parts = this.partsOf(p.id, d);
    if (!parts) return this.dayAt(p, day, minute, d);
    const { w } = this.map;
    const tile = (c: { x: number; y: number }) => c.y * w + c.x;
    // The last scene that has begun; before any, their own day.
    const c = parts.reduce<CrowdCast | undefined>((best, x) => (x.from <= minute && (!best || x.from > best.from) ? x : best), undefined);
    if (!c) return this.dayAt(p, day, minute, d);
    if (minute < c.to) {
      // One part straight after another is walked from where the last one was stood.
      const last = parts.reduce<CrowdCast | undefined>((best, x) => (x !== c && x.from < c.from && x.to >= c.from && (!best || x.from > best.from) ? x : best), undefined);
      const start = last ?? this.dayAt(p, day, c.from, d);
      if (last && last.x === c.x && last.y === c.y) return { x: c.x, y: c.y, visible: true, moving: false, doing: c.doing, cast: castOfPart(c) };
      const r = this.walk(p, tile(start), { k: "spot", x: c.via[0], y: c.via[1] }, minute - c.from, paceOf(p, d, c.hold));
      const extra = castOfPart(c);
      const ax = r.at % w;
      const ay = Math.floor(r.at / w);
      const { lying: _l, facing: _f, fight: _g, ...onTheWay } = extra;
      if (!r.arrived && Math.abs(ax - c.x) + Math.abs(ay - c.y) > 5) return { x: ax, y: ay, visible: true, moving: true, doing: `on the way: ${c.doing}`, cast: onTheWay };
      return { x: c.x, y: c.y, visible: true, moving: false, doing: c.doing, cast: extra };
    }
    const now = this.dayAt(p, day, minute, d);
    if (minute - c.to >= HOMEWARD) return now;
    // Back to wherever their day has them by now.
    const r = this.walk(p, tile(c), this.plan(p, day, d).reduce((best, e) => (e.at <= minute ? e : best)).t, minute - c.to, paceOf(p, d));
    const x = r.at % w;
    const y = Math.floor(r.at / w);
    if (r.arrived || Math.abs(x - now.x) + Math.abs(y - now.y) <= 4) return now;
    return { x, y, visible: true, moving: true, doing: "heading back" };
  }

  /**
   * Where someone starts a leg of their day from: where the last one took them, or, when they were still on the way there, wherever on
   * the road they had got to (they turn round; they don't start again from where they had set out). Kept on the plan, once worked out.
   */
  private setsOutFrom(p: Townsperson, plan: PlanEntry[], i: number, day: number, d: CrowdDay): number {
    const e = plan[i]!;
    if (e.from !== undefined) return e.from;
    const prev = i > 0 ? plan[i - 1]! : plan.at(-1)!;
    const there = prev.t.k === "in" || prev.t.k === "out" ? this.tileOf(prev.t.k === "in" ? { k: "front", b: prev.t.b } : { k: "zone", z: prev.t.z }) : this.restAt(p, prev.t, day * 1440 + e.at);
    if (i === 0) return (e.from = there);
    const way = this.walk(p, this.setsOutFrom(p, plan, i - 1, day, d), prev.t, e.at - prev.at, paceOf(p, d, prev.hold));
    return (e.from = way.arrived ? there : way.at);
  }

  private readonly outs = new WeakMap<PlanEntry[], OutSpell[]>();
  /**
   * When someone is off the map at work today (`out:` in their `work`, or a task beyond the edge): from the minute they are over the edge
   * until they are due back at it. Where on the land they are then is the server's to say (game/road/commute.ts).
   */
  outOn(p: Townsperson, day: number, d: CrowdDay): OutSpell[] {
    const plan = this.plan(p, day, d);
    const hit = this.outs.get(plan);
    if (hit) return hit;
    const out: OutSpell[] = [];
    plan.forEach((e, i) => {
      if (e.t.k !== "out") return;
      const walked = 1440 - this.walk(p, this.setsOutFrom(p, plan, i, day, d), e.t, 1440, paceOf(p, d, e.hold)).left;
      const from = e.at + walked;
      const to = plan[i + 1]?.at ?? 1440;
      if (to <= from) return;
      // One thing after another out there is one spell away, in parts.
      const last = out.at(-1);
      const part = { from, doing: e.doing, ...(e.hold ? { hold: e.hold } : {}) };
      if (last && last.to === e.at && walked === 0) {
        last.to = to;
        last.parts.push(part);
      } else out.push({ from, to, parts: [part] });
    });
    this.outs.set(plan, out);
    return out;
  }

  /** Where a person's own day has them at a minute. */
  private dayAt(p: Townsperson, day: number, minute: number, d: CrowdDay): CrowdPos {
    const plan = this.plan(p, day, d);
    let i = 0;
    for (let j = 0; j < plan.length; j++) if (plan[j]!.at <= minute) i = j;
    const e = plan[i]!;
    const abs = day * 1440 + minute;
    const prev = i > 0 ? plan[i - 1]! : plan.at(-1)!;
    const origin = this.setsOutFrom(p, plan, i, day, d);
    const r = this.walk(p, origin, e.t, minute - e.at, paceOf(p, d, e.hold));
    const { w } = this.map;
    const xy = (i: number) => ({ x: i % w, y: Math.floor(i / w) });
    if (!r.arrived) return { ...xy(r.at), visible: true, moving: true, doing: headingWords(this, e), ...carried(e) };
    if (e.t.k === "in") return { ...xy(r.at), visible: false, moving: false, doing: e.doing, inside: e.t.b };
    if (e.t.k === "out") return { ...xy(r.at), visible: false, moving: false, doing: e.doing };
    // Just got there this minute: where they arrived; after that, about their spot.
    const spot = r.left === 0 ? r.at : this.restAt(p, e.t, abs);
    return { ...xy(spot), visible: true, moving: false, doing: e.doing, ...carried(e) };
  }

  private homeKey: Townsperson[] | null = null;
  private homeBy = new Map<number, Townsperson[]>();
  /** Everyone who lives under a roof. */
  householdOf(home: number): Townsperson[] {
    if (this.homeKey !== this.roster.people) {
      this.homeKey = this.roster.people;
      this.homeBy = new Map();
      for (const p of this.roster.people) (this.homeBy.get(p.home) ?? this.homeBy.set(p.home, []).get(p.home)!).push(p);
    }
    return this.homeBy.get(home) ?? [];
  }

  private kinKey: Townsperson[] | null = null;
  private kinBy = new Map<string, string[]>();
  /** Their children in this place, by a parent's id. */
  private childrenOf(id: string): string[] {
    if (this.kinKey !== this.roster.people) {
      this.kinKey = this.roster.people;
      this.kinBy = new Map();
      for (const p of this.roster.people) for (const par of [p.mother, p.father]) if (par) (this.kinBy.get(par) ?? this.kinBy.set(par, []).get(par)!).push(p.id);
    }
    return this.kinBy.get(id) ?? [];
  }

  person(id: string | undefined): Townsperson | undefined {
    const i = id === undefined ? undefined : this.index.get(id);
    return i === undefined ? undefined : this.roster.people[i];
  }

  /** Their near family in this place: husband or wife, parents, children, brothers and sisters. */
  kinOf(p: Townsperson): Townsperson[] {
    const ids = new Set<string>([p.spouse, p.mother, p.father].filter((x): x is string => !!x));
    for (const id of this.childrenOf(p.id)) ids.add(id);
    for (const par of [p.mother, p.father]) if (par) for (const id of this.childrenOf(par)) ids.add(id);
    ids.delete(p.id);
    return [...ids].map((id) => this.person(id)).filter((x): x is Townsperson => !!x);
  }

  /** Everyone, at a minute. */
  all(day: number, minute: number, d: CrowdDay): CrowdPos[] {
    return this.roster.people.map((p) => this.at(p, day, minute, d));
  }

  /**
   * Who's talking to whom: people standing next to each other (not on their way
   * somewhere) strike up an exchange now and then. Only those inside `near` (a
   * box of tiles) if given, so the browser works out only what it shows.
   */
  chats(day: number, minute: number, d: CrowdDay, at: CrowdPos[], near?: { x0: number; y0: number; x1: number; y1: number }, marks?: ReadonlyMap<string, ChatterMark>): Chat[] {
    const { w } = this.map;
    const people = this.roster.people;
    const byTile = new Map<number, number[]>();
    at.forEach((pos, i) => {
      if (!pos.visible) return;
      if (near && (pos.x < near.x0 || pos.x > near.x1 || pos.y < near.y0 || pos.y > near.y1)) return;
      const k = pos.y * w + pos.x;
      const list = byTile.get(k) ?? [];
      list.push(i);
      byTile.set(k, list);
    });
    const k = Math.floor((day * 1440 + minute) / CHAT_MINUTES);
    const paired = new Set<number>();
    const out: Chat[] = [];
    for (const [tile, here] of byTile) {
      for (const i of here) {
        if (paired.has(i)) continue;
        const a = at[i]!;
        const x = tile % w;
        const y = (tile - x) / w;
        let best: number | null = null;
        for (let dy = -1; dy <= 1 && best === null; dy++) {
          for (let dx = -1; dx <= 1 && best === null; dx++) {
            for (const j of byTile.get((y + dy) * w + x + dx) ?? []) {
              if (j === i || paired.has(j)) continue;
              const b = at[j]!;
              const pa = people[i]!;
              const pb = people[j]!;
              // A noble passing by: the low-born bow, even mid-stride.
              const gap = Math.abs(CLASS_RANK[pa.cls] - CLASS_RANK[pb.cls]);
              const passing = (a.moving || b.moving) && gap >= 4 && Math.min(CLASS_RANK[pa.cls], CLASS_RANK[pb.cls]) <= 2;
              if ((a.moving || b.moving) && !passing) continue;
              const [lo, hi] = i < j ? [pa.id, pb.id] : [pb.id, pa.id];
              if (mix(lo, hi, k) % 100 >= (passing ? 70 : 40)) continue;
              best = j;
              break;
            }
          }
        }
        if (best === null) continue;
        paired.add(i);
        paired.add(best);
        const pa = people[i]!;
        const pb = people[best]!;
        // The one who speaks first: the lower to the higher (a greeting), else either.
        const first = CLASS_RANK[pa.cls] === CLASS_RANK[pb.cls] ? (mix(pa.id, k) % 2 === 0 ? i : best) : CLASS_RANK[pa.cls] < CLASS_RANK[pb.cls] ? i : best;
        const second = first === i ? best : i;
        const seed = mix(people[first]!.id, people[second]!.id, k);
        const mark = marks?.get(markKey(first, second, k));
        if (mark) {
          // The server says what really passed between them (N37): the words match it.
          const doer = mark.actor === first ? people[first]! : people[second]!;
          const other = doer === people[first]! ? people[second]! : people[first]!;
          const table = kindLines(mark.kind, doer, other, seed);
          const said: [string, string] | null = mark.line ? [mark.line, table?.[1] ?? ""] : table;
          if (said) {
            const lines: [string, string] = mark.actor === first ? [said[0], said[1]] : [said[1], said[0]];
            out.push({ a: first, b: second, lines, bow: mark.kind === "bow", kind: mark.kind, actor: mark.actor });
            continue;
          }
        }
        const lines = chatLines(this.roster, people[first]!, people[second]!, d, minute, seed);
        out.push({ a: first, b: second, lines, bow: CLASS_RANK[people[second]!.cls] - CLASS_RANK[people[first]!.cls] >= 3 });
      }
    }
    return out;
  }
}

const castOfPart = (c: CrowdCast): NonNullable<CrowdPos["cast"]> => ({ ...(c.hold ? { hold: c.hold } : {}), ...(c.mount ? { mount: true } : {}), ...(c.lying ? { lying: true } : {}), ...(c.fight ? { fight: true } : {}), ...(c.facing ? { facing: c.facing } : {}) });

const carried = (e: PlanEntry): Pick<CrowdPos, "cast"> => (e.hold ? { cast: { hold: e.hold } } : {});

/** "heading to the market". */
function headingWords(sim: CrowdSim, e: PlanEntry): string {
  if (e.doing === "asleep" || e.doing === "home for the night") return "heading home";
  if (e.doing === "on a break") return "off for a break";
  if (/^(eating|drinking) at (?!home)/.test(e.doing)) return `off to ${e.doing.replace(/^\w+ at /, "")}`;
  if (e.t.k === "ground") return `on the way: ${e.doing}`;
  if (e.t.k === "out") return "heading out of town";
  const b = e.t.k === "in" || e.t.k === "front" ? sim.map.buildings[e.t.b] : undefined;
  if (b?.kind === "house" || b?.kind === "manor") return "heading home";
  if (b) return `heading to the ${b.kind === "smithy" ? "smithy" : (b.kind ?? "door")}`;
  return `heading to the ${e.t.k === "zone" ? (sim.map.zones.find((z) => z.id === (e.t as { z: string }).z)?.kind ?? "square") : "square"}`;
}

// ---------- the day ----------

const H = 60;

/** Parse a roster `work` string to a target. */
function workTarget(sim: CrowdSim, p: Townsperson): Target | "streets" {
  const w = p.work;
  if (w === "streets") return "streets";
  if (w === "home") return { k: "front", b: p.home };
  // "zone:d:market" names a district's zone (N73: a guard's beat), so only the first colon splits.
  const at = w.indexOf(":");
  const kind = at < 0 ? w : w.slice(0, at);
  const rest = at < 0 ? undefined : w.slice(at + 1);
  if (kind === "front" && rest !== undefined && sim.map.buildings[Number(rest)]?.front) return { k: "front", b: Number(rest) };
  if (kind === "zone" && rest && sim.hasZone(rest)) return { k: "zone", z: rest };
  if (kind === "out" && rest && sim.hasZone(rest)) return { k: "out", z: rest };
  return square(sim);
}

function square(sim: CrowdSim): Target {
  const z = sim.map.zones.find((x) => x.kind === "square") ?? sim.map.zones[0];
  return z ? { k: "zone", z: z.id } : { k: "front", b: 0 };
}

/** A building of a kind's front, or the square. */
function frontOf(sim: CrowdSim, kind: string, r: () => number): Target {
  const list = sim.buildingsOf(kind);
  return list.length > 0 ? { k: "front", b: list[Math.floor(r() * list.length)]! } : square(sim);
}

function zoneOr(sim: CrowdSim, kind: string): Target {
  const z = sim.map.zones.find((x) => x.kind === kind);
  return z ? { k: "zone", z: z.id } : square(sim);
}

/** An inn or an eating place (N127): any of them, the dear ones for those who can pay. */
function tableOf(sim: CrowdSim, p: Townsperson, r: () => number, d: CrowdDay | undefined): Target {
  const at = d?.tables?.at.filter((t) => sim.map.buildings[t.b]?.front && (!t.dear || CLASS_RANK[p.cls] >= 3)) ?? [];
  if (at.length === 0) return frontOf(sim, "inn", r);
  const list = [...sim.buildingsOf("inn"), ...at.map((t) => t.b)];
  return { k: "front", b: list[Math.floor(r() * list.length)]! };
}

/** Sitting down at a table: half of them indoors (all of them in the wet and the cold), the rest at the benches outside. Anywhere else, as it was. */
function sitting(sim: CrowdSim, p: Townsperson, day: number, d: CrowdDay, t: Target, evening: boolean, otherwise: string): [Target, string, string?] {
  if (!d.tables || t.k !== "front") return [t, otherwise];
  const name = d.tables.at.find((x) => x.b === t.b)?.name ?? (sim.map.buildings[t.b]?.kind === "inn" ? sim.map.buildings[t.b]!.name : undefined);
  if (!name) return [t, otherwise];
  const within = d.season === "winter" || ["rain", "snow", "storm"].includes(d.weather) || mix(p.id, day, "seat", evening ? 1 : 0) % 2 === 0;
  return [within ? { k: "in", b: t.b } : t, evening ? `drinking at ${name}` : `eating at ${name}`, evening ? "mug" : "bowl"];
}

/** Somewhere to spend a break or an evening, by class. */
function leisure(sim: CrowdSim, p: Townsperson, r: () => number, evening: boolean, d?: CrowdDay): Target {
  const roll = r();
  const rank = CLASS_RANK[p.cls];
  // What a great place has besides (N135): a play or the baths of an evening, the shop windows by day for those who can pay. On the same roll.
  const part = (roll * 1000) % 1;
  const shows = [...sim.buildingsOf("theatre"), ...sim.buildingsOf("baths")];
  if (evening && shows.length > 0 && rank >= 2 && part < 0.3) return { k: "front", b: shows[Math.floor((part / 0.3) * shows.length)]! };
  const windows = evening ? [] : (d?.fine ?? []).filter((b) => sim.map.buildings[b]?.front);
  if (windows.length > 0 && (rank >= 4 || p.cls === "merchant") && part < 0.45) return { k: "front", b: windows[Math.floor((part / 0.45) * windows.length)]! };
  if (p.cls === "clergy") return frontOf(sim, "temple", r);
  if (rank >= 6) return roll < 0.4 ? frontOf(sim, "temple", r) : roll < 0.7 ? zoneOr(sim, "market") : frontOf(sim, sim.buildingsOf("palace").length > 0 ? "palace" : "hall", r);
  // More of them eat out where the food is good (N127).
  const fond = d?.tables ? 0.12 * d.tables.love : 0;
  if (evening) return roll < 0.55 + fond ? tableOf(sim, p, r, d) : roll < 0.85 ? square(sim) : frontOf(sim, "temple", r);
  return roll < 0.4 + fond ? tableOf(sim, p, r, d) : roll < 0.75 ? zoneOr(sim, "market") : square(sim);
}

/** Some fronts about town, for people whose work moves them from door to door. */
function rounds(sim: CrowdSim, r: () => number): Target {
  const kinds = ["market", "inn", "smithy", "hall", "temple", "granary", "guildhall", "house", "house"];
  const kind = kinds[Math.floor(r() * kinds.length)]!;
  if (kind === "market" && sim.hasZone("market")) return { k: "zone", z: "market" };
  return frontOf(sim, kind, r);
}

/**
 * A person's day, as a list of (minute, where, doing). Rolled from their id and the
 * day, so it's the same wherever it's worked out.
 */
/** How much more or less people go out of an evening in a mood (N36). */
const MOOD_OUT: Record<string, number> = { grief: 0.4, fear: 0.3, anger: 1, joy: 1.4, hope: 1.1, unease: 0.8 };

/** What people say in a mood (N36): quiet in grief, whispers in fear, complaints in anger, songs in joy. */
export const MOOD_TALK: Record<string, Array<[string, string]>> = {
  grief: [["So many graves.", "Don't. Not today."], ["I keep thinking of them.", "We all do."], ["How's your mother bearing it?", "Badly."], ["The bell's been ringing all morning.", "Let it ring."]],
  fear: [["Did you bar your door last night?", "Twice over."], ["Keep your voice down.", "Who's listening?"], ["They say they'll come back.", "Don't say that."], ["Stay off the road after dark.", "I'm not going anywhere."]],
  anger: [["Somebody has to answer for it.", "Somebody will."], ["And the lord sat in his hall.", "Careful who hears you."], ["I'm sick of it.", "We all are."], ["They'll pay, mark me.", "Aye."]],
  joy: [["Have you ever seen {place} so merry?", "Not in years!"], ["Another round!", "On you, then!"], ["Sing us the old one.", "Only if you dance."], ["What a day!", "What a year!"]],
  hope: [["Things are turning, I think.", "About time."], ["Next year we'll build.", "Next year."], ["My boy's to be apprenticed.", "Good for him."]],
  unease: [["Something's not right.", "You feel it too?"], ["Prices again.", "Don't start."], ["How long can it go on?", "Who knows."]],
};

function dayPlan(sim: CrowdSim, p: Townsperson, day: number, d: CrowdDay): PlanEntry[] {
  const r = seeded(mix(p.id, day));
  const roll = (lo: number, hi: number) => Math.round(lo + r() * (hi - lo));
  const home: Target = { k: "in", b: p.home };
  const homeFront: Target = { k: "front", b: p.home };
  const storm = d.weather === "storm";
  const wet = storm || d.weather === "rain" || d.weather === "snow";
  const info = JOB_INFO[p.job];
  const out: PlanEntry[] = [];
  const push = (at: number, t: Target, doing: string, hold?: string) => {
    if (out.length > 0 && at <= out.at(-1)!.at) at = out.at(-1)!.at + 1;
    if (at < 1440) out.push({ at, t, doing, ...(hold ? { hold } : {}) });
  };

  // Night watchmen and others who work the small hours start the day at their post.
  // The watches change round each week, so nobody has the night for life.
  const guardShift = p.job === "guard" ? (mix(p.id, "shift") + Math.floor(day / 7)) % 3 : -1;
  const farm = p.job === "farmer" && d.farm && d.farm.work.length > 0 ? d.farm : undefined;
  const post = workTarget(sim, p);
  // Farm work goes with the season, and in the dead of winter it is done at home. Whoever works beyond shut gates, or down a shut mine, has none.
  const idle = noWork(p, d);
  const target: Target | "streets" = farm?.yard || idle ? homeFront : post;
  const doingWork = idle ?? (farm ? farm.work[mix(p.home, day) % farm.work.length]! : workDoing(p.job));
  const chance = (key: string, share: number) => (mix(p.id, day, key) % 1000) / 1000 < share;

  const tool = idle ? undefined : farm ? farmTool(doingWork) : TOOLS[p.job];
  /** Work from `from` to `to`: at their post, in and out for indoor trades, door to door for rounds. */
  const work = (from: number, to: number) => {
    if (to <= from) return;
    if (target === "streets") {
      for (let t = from; t < to; t += roll(35, 70)) push(t, rounds(sim, r), doingWork, tool);
      return;
    }
    if (storm && info.outdoor && (target.k === "zone" || target.k === "out")) {
      push(from, home, "sheltering from the storm");
      return;
    }
    if (info.indoor && (target.k === "front" || target.k === "in")) {
      const b = target.k === "front" ? target.b : target.b;
      for (let t = from; t < to; ) {
        const inside = roll(25, 50);
        push(t, { k: "in", b }, doingWork, tool);
        t += inside;
        if (t >= to) break;
        push(t, { k: "front", b }, doingWork, tool);
        t += roll(12, 25);
      }
      return;
    }
    // Rain or snow drives those in the open under cover for a while, sooner or later.
    if (wet && info.outdoor && target.k === "zone" && to - from > 2 * H && chance(`wet${from}`, 0.7)) {
      const span = mix(p.id, day, "shelter", from);
      const at = from + 20 + (span % Math.max(1, to - from - 110));
      push(from, target, doingWork, tool);
      push(at, homeFront, `sheltering from the ${d.weather}`);
      push(at + 40 + (span % 50), target, doingWork, tool);
      return;
    }
    push(from, target, doingWork, tool);
    // Errands: a trip to the market or a neighbour's door for some (not for those out at the mine, the woods or the fields).
    if (to - from > 3 * H && r() < 0.3 && target.k !== "out") {
      const at = roll(from + H, to - H);
      push(at, rounds(sim, r), "on an errand");
      push(at + roll(15, 30), target, doingWork, tool);
    }
  };

  const sleepAt = (lo: number, hi: number) => Math.min(1439, roll(lo, hi));

  switch (p.job) {
    case "child": {
      push(0, home, "asleep");
      const wake = roll(6.5 * H, 7.5 * H);
      push(wake, homeFront, "up and about");
      if (storm) {
        push(wake + 20, home, "kept indoors");
        break;
      }
      push(wake + roll(20, 60), r() < 0.6 ? square(sim) : rounds(sim, r), "playing");
      push(roll(11.5 * H, 12.5 * H), home, "home for a meal");
      push(roll(13 * H, 13.5 * H), r() < 0.5 ? square(sim) : rounds(sim, r), "playing");
      push(roll(15 * H, 15.5 * H), r() < 0.5 ? square(sim) : zoneOr(sim, "market"), "running about");
      push(roll(17.5 * H, 18.5 * H), homeFront, "called in");
      push(sleepAt(19 * H, 20 * H), home, "asleep");
      break;
    }
    case "elder": {
      push(0, home, "asleep");
      push(roll(6 * H, 8 * H), homeFront, "up and about");
      if (!wet) push(roll(9 * H, 10 * H), r() < 0.6 ? square(sim) : frontOf(sim, "temple", r), "taking the air");
      push(roll(12 * H, 12.5 * H), home, "at home");
      if (!wet) push(roll(14 * H, 15 * H), r() < 0.5 ? frontOf(sim, "temple", r) : square(sim), "sitting in the sun");
      push(roll(17 * H, 18 * H), home, "at home");
      push(sleepAt(20 * H, 21 * H), home, "asleep");
      break;
    }
    case "beggar": {
      push(0, home, "asleep");
      push(roll(6 * H, 7 * H), r() < 0.5 ? square(sim) : zoneOr(sim, "gate"), "begging");
      push(roll(13 * H, 14 * H), frontOf(sim, "temple", r), "begging at the temple");
      push(roll(17 * H, 18 * H), frontOf(sim, "inn", r), "begging by the inn");
      push(sleepAt(21 * H, 23 * H), home, "asleep");
      break;
    }
    case "noble":
    case "royal":
    case "courtier": {
      push(0, home, "asleep");
      const wake = roll(7 * H, 9 * H);
      push(wake, home, "at home");
      const outings = storm ? 0 : wet ? 1 : roll(1, 3);
      let t = roll(9.5 * H, 11 * H);
      if (p.job === "courtier") {
        work(t, 12.5 * H);
        t = 12.5 * H;
      } else {
        for (let o = 0; o < outings && t < 12.5 * H; o++) {
          push(t, leisure(sim, p, r, false, d), o === 0 ? "out with their retinue" : "paying calls");
          t += roll(40, 75);
        }
      }
      push(Math.max(t, 12.5 * H), home, "dining at home");
      t = roll(14.5 * H, 15.5 * H);
      if (p.job === "courtier") work(t, 17.5 * H);
      else if (!storm && r() < 0.7) push(t, frontOf(sim, sim.buildingsOf("palace").length > 0 ? "palace" : "hall", r), "at court");
      push(roll(17.5 * H, 18.5 * H), home, "at home");
      if (!wet && r() < 0.35) {
        push(roll(19 * H, 20 * H), leisure(sim, p, r, true, d), "out for the evening");
        push(roll(21 * H, 22 * H), home, "at home");
      }
      push(sleepAt(22 * H, 23.5 * H), home, "asleep");
      break;
    }
    case "slave": {
      // Under a crackdown in a slave kingdom (N58) they are driven harder: up an hour earlier, a shorter rest, at work till late.
      const hard = !!d.slaveHours;
      push(0, home, "asleep");
      const wake = hard ? roll(3.75 * H, 4.25 * H) : roll(4.5 * H, 5.25 * H);
      push(wake, homeFront, "up before dawn");
      const brk = roll(12 * H, 13 * H);
      work(wake + 15, brk);
      push(brk, target === "streets" ? homeFront : target, "a short rest");
      work(brk + (hard ? roll(8, 12) : roll(15, 25)), hard ? roll(22 * H, 22.5 * H) : roll(20 * H, 21 * H));
      push(hard ? sleepAt(22.75 * H, 23 * H) : sleepAt(21 * H, 21.5 * H), home, "asleep");
      break;
    }
    case "innkeeper":
    case "server": {
      push(0, home, "asleep");
      const wake = roll(7.5 * H, 8.5 * H);
      push(wake, homeFront, "up and about");
      const brk = roll(15 * H, 16 * H);
      work(wake + 20, brk);
      push(brk, square(sim), "on a break");
      work(brk + roll(25, 40), roll(23 * H, 23.6 * H));
      push(sleepAt(23.6 * H, 23.9 * H), home, "asleep");
      break;
    }
    case "guard": {
      // Three watches: dawn to mid-afternoon, then to late evening, then through the night.
      const post = target === "streets" ? null : target;
      const watch = (from: number, to: number) => {
        for (let t = from; t < to; t += roll(45, 80)) push(t, post && r() < 0.6 ? post : rounds(sim, r), "on watch");
      };
      if (guardShift === 0) {
        push(0, home, "asleep");
        push(roll(5.5 * H, 6 * H), homeFront, "up and about");
        watch(6 * H, 14 * H);
        push(14 * H + roll(0, 20), leisure(sim, p, r, false, d), "off duty");
        push(roll(16 * H, 18 * H), home, "at home");
        if (!wet && r() < 0.4) {
          push(roll(18.5 * H, 19.5 * H), leisure(sim, p, r, true, d), "off duty");
          push(roll(20.5 * H, 21.5 * H), home, "at home");
        }
        push(sleepAt(21.5 * H, 22 * H), home, "asleep");
      } else if (guardShift === 1) {
        push(0, home, "asleep");
        push(roll(8 * H, 9 * H), homeFront, "up and about");
        push(roll(9.5 * H, 10.5 * H), leisure(sim, p, r, false, d), "off duty");
        push(roll(12 * H, 13 * H), home, "at home");
        watch(14 * H, 22 * H);
        push(22 * H + roll(5, 20), home, "asleep");
      } else {
        watch(0, 6 * H);
        push(6 * H + roll(5, 20), home, "asleep");
        push(roll(14 * H, 15 * H), homeFront, "up and about");
        push(roll(15 * H, 16 * H), leisure(sim, p, r, false, d), "off duty");
        push(roll(19 * H, 20 * H), home, "at home");
        watch(22 * H, 24 * H);
      }
      break;
    }
    default: {
      // A holy day is a day of rest (N122): the animals still want feeding, and then the day is their own.
      if (d.service && !storm && chance("rests", 0.85)) {
        push(0, home, "asleep");
        push(roll(6.5 * H, 8.25 * H), homeFront, p.job === "farmer" ? "feeding the animals" : "up and about");
        push(roll(8.5 * H, 9.5 * H), home, "at home, it being the day of rest");
        if (!wet) push(roll(10 * H, 11.5 * H), leisure(sim, p, r, false, d), "at their ease on the day of rest");
        push(roll(12 * H, 13 * H), home, "at dinner");
        if (!wet || r() < 0.4) push(roll(14 * H, 15.5 * H), leisure(sim, p, r, r() < 0.5, d), "at their ease on the day of rest");
        push(roll(17 * H, 18.5 * H), homeFront, "home for the evening");
        push(sleepAt(21 * H, 22.5 * H), home, "asleep");
        break;
      }
      // The working day: up at dawn, a break at midday, maybe an evening out.
      const early = p.cls === "serf" || p.job === "farmer" || p.job === "smith" || p.job === "baker";
      push(0, home, "asleep");
      // Up with the light (N30): work starts at sunrise, held between five and eight.
      const dawn = d.rise === undefined ? null : Math.max(5 * H, Math.min(8 * H, d.rise));
      const wake = dawn !== null ? (early ? roll(dawn - 30, dawn + 15) : roll(dawn + 30, dawn + 90)) : early ? roll(5 * H, 6 * H) : roll(6 * H, 7 * H);
      push(wake, homeFront, "up and about");
      const start = wake + roll(15, 45);
      const lunch = roll(11.5 * H, 13.5 * H);
      const lunchEnd = lunch + (p.cls === "serf" ? roll(20, 35) : roll(30, 60));
      let end = p.cls === "serf" ? roll(18.5 * H, 19.5 * H) : p.job === "baker" ? roll(15 * H, 16 * H) : roll(17 * H, 18.5 * H);
      // Outdoor work ends with the light; at harvest the farmers work on till dusk and after.
      if (info.outdoor && d.set !== undefined) end = d.harvest && p.job === "farmer" ? Math.max(end, roll(d.set, d.set + 45)) : Math.min(end, Math.max(lunch + 2 * H, d.set));
      // A short morning break at the well for some.
      // Whoever works out on the land stays there till evening, and eats what they brought where they are.
      const afield = target !== "streets" && target.k === "out" && !storm;
      if (r() < 0.3 && !storm && !afield) {
        const brk = roll(9.5 * H, 10.5 * H);
        work(start, brk);
        push(brk, square(sim), "a breather at the well");
        work(brk + roll(10, 20), lunch);
      } else work(start, lunch);
      if (afield) push(lunch, target, d.homes?.[p.home]?.bare ? "resting, with nothing to eat" : EATING_OUT);
      else if (storm) push(lunch, home, "eating at home");
      else push(lunch, ...sitting(sim, p, day, d, leisure(sim, p, r, false, d), false, "on a break"));
      work(lunchEnd, end);
      const outFor = (d.festival ? 1 : storm ? 0 : wet ? 0.15 : p.cls === "serf" ? 0.2 : 0.45) * (d.season === "winter" && !d.festival ? 0.5 : 1) * (d.festival ? 1 : (MOOD_OUT[d.mood ?? ""] ?? 1));
      if (r() < outFor) {
        const goes = end + roll(10, 40);
        if (d.festival) push(goes, square(sim), "at the festival");
        else push(goes, ...sitting(sim, p, day, d, leisure(sim, p, r, true, d), true, "taking their ease"));
        push(roll(21 * H, 22.5 * H), homeFront, "home for the night");
        push(sleepAt(22.5 * H, 23.5 * H), home, "asleep");
      } else {
        push(end + roll(5, 20), homeFront, "home from work");
        push(end + roll(40, 70), home, "at home");
        push(sleepAt(21 * H, 22.5 * H), home, "asleep");
      }
    }
  }
  const own = d.intents?.some((i) => i.id === p.id) ?? false;
  if (!own && unwell(p, day, d)) return [{ at: 0, t: home, doing: "asleep" }, { at: 7 * H, t: home, doing: "ill in bed" }, { at: 21 * H, t: home, doing: "asleep" }];
  familyDay(sim, p, day, d, out);
  if (d.homes) tend(sim, p, day, d, out);
  if (d.tasks) dayTasks(sim, p, day, d, out);
  // The festival: the evening in the square for everyone free to go.
  if (d.festival && !d.curfew && p.job !== "slave" && p.job !== "guard" && !out.some((e) => e.doing === "at the festival")) {
    const at = roll(18 * H, 19 * H);
    const kept = out.filter((e) => e.at < at);
    const sleep = out.find((e) => e.at >= at && e.doing === "asleep");
    out.length = 0;
    out.push(...kept, { at, t: square(sim), doing: "at the festival" });
    out.push({ at: Math.max(at + 60, Math.min(1439, sleep?.at ?? 22 * H)), t: home, doing: "asleep" });
  }
  // A holy day (N74): the devout go to the temple for the service in the morning and are back at what they were doing after.
  if (d.service && p.devout && !storm && p.job !== "slave" && p.job !== "guard" && p.job !== "child" && sim.buildingsOf("temple").length > 0) {
    const from = roll(8.5 * H, 9.5 * H);
    const to = from + roll(60, 90);
    const before = [...out].filter((e) => e.at <= to).sort((a, b) => a.at - b.at).at(-1);
    if (before && before.doing !== "asleep") {
      const kept = out.filter((e) => e.at < from || e.at > to);
      kept.push({ at: from, t: frontOf(sim, "temple", r), doing: "at the service" }, { at: to + 1, t: before.t, doing: before.doing });
      kept.sort((a, b) => a.at - b.at);
      out.length = 0;
      out.push(...kept);
    }
  }
  const intent = d.intents?.find((i) => i.id === p.id);
  if (intent) {
    const go = intentTarget(sim, intent);
    if (go) {
      // The morning is spent on it: they leave what they were doing mid-morning and take the long way round, back by the afternoon.
      const from = 10 * H + (mix(p.id, "intent") % 90);
      const to = from + 3 * H;
      const kept = out.filter((e) => e.at < from || e.at >= to);
      kept.push({ at: from, t: go.t, doing: go.doing });
      kept.sort((a, b) => a.at - b.at);
      out.length = 0;
      out.push(...kept);
    }
  }
  // A curfew (N58): from dusk only the watch is out; whatever else was planned after sunset is spent at home.
  if (d.curfew && p.job !== "guard") {
    // They set off home in time to be indoors by sunset (from the far fields that is a long walk).
    const dusk = (d.set ?? 19 * H) - 90;
    const kept = out.filter((e) => e.at < dusk || (e.t.k === "in" && e.t.b === p.home));
    const last = kept.filter((e) => e.at < dusk).at(-1);
    out.length = 0;
    out.push(...kept.filter((e) => e.at < dusk));
    if (!last || !(last.t.k === "in" && last.t.b === p.home)) out.push({ at: Math.max(dusk, (last?.at ?? 0) + 1), t: home, doing: "home for the curfew" });
    for (const e of kept) if (e.at >= dusk && e.at > out.at(-1)!.at) out.push(e);
  }
  // A battle outside (N110): everyone runs home and bars the door, and comes out again when it has been quiet a while.
  if (d.alarm) {
    const { from, to } = d.alarm;
    const before = [...out].filter((e) => e.at <= to).sort((a, b) => a.at - b.at).at(-1);
    if (before && !(before.doing === "asleep" && before.at <= from)) {
      const kept = out.filter((e) => e.at < from || e.at > to);
      kept.push({ at: from, t: home, doing: "behind a barred door" }, { at: to, t: before.t, doing: before.doing });
      kept.sort((a, b) => a.at - b.at);
      out.length = 0;
      out.push(...kept);
    }
  }
  if (out.length === 0) out.push({ at: 0, t: home, doing: "at home" });
  return out;
}

/** Needs are followed in steps of this many minutes. */
const STEP = 30;
/** How many times a day someone leaves what they are at to see to themselves, and minutes before they try the same again. */
const TENDS = 5;
const AGAIN = 3 * H;

function stretch(e: PlanEntry, p: Townsperson): Stretch {
  const athome = (e.t.k === "in" || e.t.k === "front") && e.t.b === p.home;
  return { doing: e.doing, indoors: e.t.k === "in", athome };
}

/** Things nobody walks away from for a bite to eat. */
const STAYS = /\b(baby|sickbed|supper|meal|eating|drinking|dining|behind)\b/;

/**
 * They see to themselves (N128). The day is lived through once with what it does to them, and where a need is felt they do what someone in
 * their place could: eat what they brought from a full larder where they stand, or go out for a meal when there is nothing at home and there
 * is coin, or to the church's table or a neighbour's door when there is none; drink at the well; sit by a fire when they are chilled through;
 * lie down when they are worn out. Whoever has nothing and nowhere to go goes hungry, and is seen to be.
 */
function tend(sim: CrowdSim, p: Townsperson, day: number, d: CrowdDay, out: PlanEntry[]): void {
  if (p.age < 6 || out.length === 0) return;
  const house = d.homes![p.home];
  const home: Target = { k: "in", b: p.home };
  const storm = d.weather === "storm";
  const bound = p.job === "slave";
  const n = atMidnight(stretch(out[0]!, p), d, house);
  const tried: Record<string, number> = {};
  let left = TENDS;
  const inns = sim.buildingsOf("inn");
  const temple = sim.buildingsOf("temple");
  type Visit = { t: Target; doing: string; hold?: string; stay: number };

  /** Somewhere to sit down and pay. */
  const table = (m: number): Visit | null => {
    if (house?.broke || p.age < 14) return null;
    const t = tableOf(sim, p, seeded(mix(p.id, day, "tend", m)), d);
    if (t.k !== "front" || (inns.length === 0 && !d.tables?.at.length)) return null;
    const [at, doing, hold] = sitting(sim, p, day, d, t, false, "eating at the inn");
    return { t: at, doing, ...(hold ? { hold } : {}), stay: 35 };
  };
  const charity = (m: number): Visit | null => {
    const near = [...new Set(sim.roster.people.length > 0 ? [mix(p.home, day, "near") % sim.roster.people.length].map((i) => sim.roster.people[i]!.home) : [])].filter((b) => b !== p.home && !d.homes![b]?.bare && sim.map.buildings[b]?.front);
    const church = temple.length > 0 && (near.length === 0 || mix(p.home, day, "alms") % 3 > 0);
    if (church) return { t: frontOf(sim, "temple", seeded(mix(p.id, day, m))), doing: "eating at the church's table", hold: "bowl", stay: 30 };
    return near.length > 0 ? { t: { k: "front", b: near[0]! }, doing: "eating what a neighbour could spare", hold: "bowl", stay: 25 } : null;
  };

  const see = (e: PlanEntry, m: number): Visit | null => {
    const s = stretch(e, p);
    // Off at the mine, in the woods, at a post or in chains: only what can be done there.
    const held = bound || e.t.k === "out" || e.doing === "on watch";
    const due = (key: string) => m - (tried[key] ?? -AGAIN) >= AGAIN && (tried[key] = m) >= 0;
    if (n.food < FELT && due("food")) {
      if (!house?.bare || bound) return s.athome && s.indoors ? { t: home, doing: "eating at home", hold: "bread", stay: 20 } : { t: e.t, doing: e.t.k === "out" ? EATING_OUT : "eating what they brought", hold: "bread", stay: 15 };
      if (!held && !storm) {
        const v = table(m) ?? charity(m);
        if (v) return v;
      }
    }
    if (n.water < FELT && due("water")) {
      if (held || storm || s.athome) return { t: e.t, doing: "drinking from a flask", hold: "mug", stay: 10 };
      return { t: square(sim), doing: "drinking at the well", hold: "mug", stay: 12 };
    }
    if (n.warm < FELT && !held && due("warm")) {
      if (!house?.cold) return s.athome && s.indoors ? null : { t: home, doing: "warming up by the fire at home", stay: 45 };
      if (!house.broke && p.age >= 14 && inns.length > 0) return { t: { k: "in", b: inns[mix(p.id, day, "fire") % inns.length]! }, doing: "warming up by the fire at the inn", hold: "mug", stay: 70 };
      if (temple.length > 0) return { t: { k: "in", b: temple[mix(p.home, day) % temple.length]! }, doing: "warming up by the fire in the church", stay: 60 };
    }
    if (n.rest < 12 && !held && m < 19 * H && due("rest")) return { t: home, doing: "resting at home", stay: 60 };
    return null;
  };

  for (let i = 0; i < out.length; i++) {
    const e = out[i]!;
    const s = stretch(e, p);
    if (i > 0) begins(n, s, asleep(out[i - 1]!.doing) && !asleep(s.doing), house);
    const to = out[i + 1]?.at ?? 1440;
    for (let m = e.at; m < to; m += STEP) {
      if (left > 0 && m > e.at && !asleep(e.doing) && !STAYS.test(e.doing)) {
        const v = see(e, m);
        if (v) {
          left--;
          // There and back again, if there is time before the next thing; else on to that.
          const back = m + v.stay;
          out.splice(i + 1, 0, { at: m, t: v.t, doing: v.doing, ...(v.hold ? { hold: v.hold } : {}) }, ...(back + 10 < to ? [{ ...e, at: back, from: undefined }] : []));
          break;
        }
      }
      lives(n, s, m, Math.min(STEP, to - m), d, house);
    }
  }
}

/** Why there is no work for someone today: the mine is shut, or their work is outside shut gates. */
function noWork(p: Townsperson, d: CrowdDay): string | null {
  if (!d.shut) return null;
  if (d.shut.includes("mine") && p.job === "miner") return "idle, the mine being shut";
  if (d.shut.includes("gate") && p.job !== "guard" && (p.work.startsWith("out:") || p.work === "zone:fields" || p.work === "zone:gate")) return "kept in by the shut gates";
  return null;
}

/** Could someone take this on at all? Who does, of those, is by lot (`share`, `one`). */
export function suits(p: Pick<Townsperson, "id" | "age" | "home" | "faction" | "job" | "cls" | "gender" | "devout">, t: CrowdTask): boolean {
  if (t.ids) return t.ids.includes(p.id);
  const [lo, hi] = t.ages ?? [14, 200];
  if (p.age < lo || p.age > hi) return false;
  if (t.homes && !t.homes.includes(p.home)) return false;
  if (t.faction && p.faction !== t.faction) return false;
  if (t.jobs ? !t.jobs.includes(p.job) : !t.post && AT_POST.has(p.job)) return false;
  if (p.job === "slave" && !t.jobs?.includes("slave") && !t.cls?.includes("slave")) return false;
  return !t.not?.includes(p.job) && (!t.cls || t.cls.includes(p.cls)) && (!t.gender || t.gender === p.gender) && (!t.devout || !!p.devout);
}

const lot = (day: number, ...key: Array<string | number>) => (mix(day, ...key) % 9973) / 9973;
/** Whether someone it suits is among those who do it today. */
export function takesOn(p: Parameters<typeof suits>[0], t: CrowdTask, day: number, d: Pick<CrowdDay, "weather">): boolean {
  if (!suits(p, t) || (d.weather === "storm" && !t.wet && t.at !== "in")) return false;
  return !!t.ids || t.share === undefined || lot(day, t.together === "home" ? p.home : p.id, t.key, "go") < t.share;
}
/** When they would be at it: from a minute of their own (or their household's, or everyone's), for as long as they stay. */
export function taskHours(p: Pick<Townsperson, "id" | "home">, t: CrowdTask, day: number): [number, number] {
  const whose = t.together === "all" ? t.key : t.together === "home" ? p.home : p.id;
  const from = Math.round(t.from + lot(day, whose, t.key, "from") * Math.max(0, t.to - t.from));
  return [from, Math.min(1439, from + Math.round(t.stay[0] + lot(day, whose, t.key, "stay") * (t.stay[1] - t.stay[0])))];
}

function taskTarget(sim: CrowdSim, p: Townsperson, t: CrowdTask): Target {
  if (t.spot) return { k: "ground", ...t.spot };
  const r = seeded(mix(p.id, t.key));
  switch (t.at) {
    case "home": return { k: "front", b: p.home };
    case "in": return { k: "in", b: p.home };
    case "work": {
      const w = workTarget(sim, p);
      return w === "streets" ? square(sim) : w;
    }
    case "market": return zoneOr(sim, "market");
    case "gate": return zoneOr(sim, "gate");
    case "fields": return zoneOr(sim, "fields");
    case "out": return sim.hasZone("exit_road") ? { k: "out", z: "exit_road" } : zoneOr(sim, "gate");
    case "temple": return frontOf(sim, "temple", r);
    case "hall": return sim.buildingsOf("hall").length > 0 ? frontOf(sim, "hall", r) : frontOf(sim, "manor", r);
    case "inn": return frontOf(sim, "inn", r);
    default: {
      const b = t.at.startsWith("b:") ? Number(t.at.slice(2)) : -1;
      return sim.map.buildings[b]?.front ? { k: "front", b } : square(sim);
    }
  }
}

/**
 * What the world asks of someone today (N122): each thing takes the place of whatever they would have been at then, at their own minute and
 * for as long as they stay, and they go on with their day after. The more pressing come first: a later one waits its turn or is left.
 */
function dayTasks(sim: CrowdSim, p: Townsperson, day: number, d: CrowdDay, out: PlanEntry[]): void {
  const taken: Array<[number, number]> = [];
  for (const t of d.tasks!) {
    if (!takesOn(p, t, day, d)) continue;
    if (t.one) {
      const able = sim.householdOf(p.home).filter((k) => suits(k, t) && !unwell(k, day, d));
      if (able[mix(p.home, day, t.key) % Math.max(1, able.length)] !== p) continue;
    }
    let [from, to] = taskHours(p, t, day);
    // Not out of their sleep: as soon as they are up. (One who works nights is left to sleep.)
    const at = (m: number) => out.filter((e) => e.at <= m).at(-1);
    // What has them from midnight (a cell, a deathbed) has them in their sleep too; what keeps to its minute (N123) is not put off, only come to late.
    const strict = t.from === t.to && t.stay[0] === t.stay[1];
    if (t.to > 0 && at(from)?.doing === "asleep") {
      const up = out.find((e) => e.at > from && e.doing !== "asleep");
      if (!up || (strict ? up.at >= to : up.at > t.to + 60)) continue;
      if (!strict) to = Math.min(1439, Math.max(to, up.at + t.stay[0]));
      from = up.at + 1;
    }
    for (const [a, b] of [...taken].sort((x, y) => x[0] - y[0])) if (from < b && to > a) from = b + 1;
    to = Math.min(to, ...taken.filter(([a]) => a > from).map(([a]) => a - 1));
    if (to - from < Math.min(20, t.stay[0])) continue;
    taken.push([from, to]);
    const back = at(to);
    const kept = out.filter((e) => e.at < from || e.at > to);
    kept.push({ at: from, t: taskTarget(sim, p, t), doing: t.doing, ...(t.hold ? { hold: t.hold } : {}) });
    if (back && !kept.some((e) => e.at === to + 1)) kept.push({ at: to + 1, t: back.t, doing: back.doing, ...(back.hold ? { hold: back.hold } : {}) });
    kept.sort((a, b) => a.at - b.at);
    out.splice(0, out.length, ...kept);
  }
}

/** Ill in bed: a few days at a time, the very young and the old more often. */
export function unwell(p: Pick<Townsperson, "id" | "age">, day: number, d: Pick<CrowdDay, "ill">): boolean {
  if (!d.ill) return false;
  const spell = Math.floor((day + (mix(p.id, "spell") % 5)) / 5);
  return (mix(p.id, "ill", spell) % 10000) / 10000 < d.ill * (p.age < 5 || p.age > 60 ? 1.6 : 0.9);
}

/** Work that can't be left for the house's errands. */
const AT_POST = new Set<Job>(["slave", "guard", "knight", "royal", "noble", "courtier", "innkeeper", "server", "priest", "acolyte", "stallholder", "merchant", "sellsword"]);
const childOf = (kid: Townsperson, p: Townsperson): boolean => kid.mother === p.id || kid.father === p.id;

/**
 * The part of a day that belongs to the household: small children kept at home, a baby in someone's arms, water from the well and bread
 * from the market fetched by one of them, supper at one table, a sickbed sat by, an older child at a parent's work, an evening with kin
 * across the town. Rolled apart from the day's work, which it only interrupts. People with no known family fetch and carry for themselves.
 */
function familyDay(sim: CrowdSim, p: Townsperson, day: number, d: CrowdDay, out: PlanEntry[]): void {
  const home: Target = { k: "in", b: p.home };
  const homeFront: Target = { k: "front", b: p.home };
  const storm = d.weather === "storm";
  const wet = storm || d.weather === "rain" || d.weather === "snow";
  const set = (plan: PlanEntry[]) => out.splice(0, out.length, ...plan);
  const chance = (key: string, share: number) => (mix(p.id, day, key) % 1000) / 1000 < share;
  const between = (key: string | number, tag: string, lo: number, hi: number) => Math.round(lo + ((mix(key, day, tag) % 1000) / 1000) * (hi - lo));
  /** Leave what they were at for a while, then go back to whatever the day has by then. */
  const visit = (from: number, to: number, t: Target, doing: string, hold?: string) => {
    const back = out.filter((e) => e.at <= to).at(-1);
    const was = out.filter((e) => e.at <= from).at(-1);
    if (!back || !was || back.doing === "asleep" || was.doing === "asleep") return;
    set([...out.filter((e) => e.at < from || e.at > to), { at: from, t, doing, ...(hold ? { hold } : {}) }, { at: to + 1, t: back.t, doing: back.doing, ...(back.hold ? { hold: back.hold } : {}) }].sort((a, b) => a.at - b.at));
  };

  const all = sim.kinOf(p);
  const kin = all.filter((k) => k.home === p.home);
  const parent = kin.find((k) => k.id === p.mother) ?? kin.find((k) => k.id === p.father);

  // The smallest are never out alone: a baby in the house or in arms, a small child by the door on a dry day.
  if (p.age < 6) {
    const minder = parent ? `with their ${parent.id === p.mother ? "mother" : "father"}` : "minded at home";
    if (p.age < 2 || wet || !parent) set([{ at: 0, t: home, doing: "asleep" }, { at: 7 * H, t: home, doing: minder }, { at: 19 * H, t: home, doing: "asleep" }]);
    else set([{ at: 0, t: home, doing: "asleep" }, { at: 7 * H, t: home, doing: minder }, { at: between(p.home, "door", 9 * H, 10 * H), t: homeFront, doing: "playing by the door" }, { at: 12 * H, t: home, doing: "at dinner" }, { at: 14 * H, t: homeFront, doing: "playing by the door" }, { at: 16 * H, t: home, doing: minder }, { at: 19 * H, t: home, doing: "asleep" }]);
    return;
  }

  const grown = [p, ...kin].filter((k) => k.age >= 14 && !unwell(k, day, d)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const free = grown.filter((k) => !AT_POST.has(k.job));

  // A baby's first year is one of the parents' work: the mother's when she is free, else the father's.
  const baby = kin.find((k) => k.age < 1 && childOf(k, p));
  if (baby && !AT_POST.has(p.job)) {
    const mother = kin.find((k) => k.id === baby.mother);
    if (baby.mother === p.id || !mother || AT_POST.has(mother.job)) {
      const plan: PlanEntry[] = [{ at: 0, t: home, doing: "asleep" }, { at: between(p.id, "wake", 5.5 * H, 6.5 * H), t: home, doing: "minding the baby" }];
      if (!wet) {
        const at = between(p.id, "air", 9.5 * H, 11 * H);
        plan.push({ at, t: zoneOr(sim, "market"), doing: "at the market with the baby", hold: "baby" }, { at: at + 45, t: home, doing: "minding the baby" });
        plan.push({ at: 14 * H, t: homeFront, doing: "out in the air with the baby", hold: "baby" }, { at: 16 * H, t: home, doing: "minding the baby" });
      }
      plan.push({ at: between(p.id, "bed", 20.5 * H, 21.5 * H), t: home, doing: "asleep" });
      set(plan);
    }
  }

  // A child old enough to be useful goes along to a parent's work, some mornings.
  if (p.age < 14 && p.age >= 8 && p.job === "child" && parent && !storm && chance("help", 0.5)) {
    const at = workTarget(sim, parent);
    if (at !== "streets" && at.k !== "out") visit(between(p.id, "help", 8.25 * H, 9 * H), 11.25 * H, at, `helping their ${parent.id === p.mother ? "mother" : "father"}`);
  }

  // One of the house fetches the water, one the bread. (Someone out in the fields goes only when there is nobody else.)
  if (free.includes(p) && !storm) {
    const near = free.filter((k) => !k.work.startsWith("out:"));
    const who = near.length > 0 ? near : free;
    const turn = (key: string) => who[mix(p.home, who[0]!.id, day, key) % who.length] === p;
    if (turn("water")) {
      const at = between(p.id, "water", 6.75 * H, 8 * H);
      visit(at, at + 20, square(sim), "fetching water", "bucket");
    }
    if (turn("bread") && sim.map.zones.some((z) => z.kind === "market") && chance("bread", kin.length > 0 ? 0.7 : 0.4)) {
      const at = between(p.id, "bread", 9 * H, 11 * H);
      visit(at, at + 35, zoneOr(sim, "market"), "buying food for the house", "basket");
    }
  }

  // Someone ill at home is sat with, by one of the house.
  const sick = kin.find((k) => unwell(k, day, d));
  if (sick && free.length > 0 && free[mix(sick.id, day, "nurse") % free.length] === p) visit(13.5 * H, 16 * H, home, `sitting by ${sick.name.split(" ")[0]}'s sickbed`);

  // Supper at one table, when the day's work lets them; whoever is going out goes after.
  if (kin.length > 0 && !AT_POST.has(p.job)) {
    const table = between(p.home, "supper", 17.5 * H, 18.5 * H);
    const done = out.filter((e) => e.at >= 16 * H).find((e) => (e.t.k === "in" || e.t.k === "front") && e.t.b === p.home)?.at ?? table;
    const at = Math.max(table, done);
    if (at <= table + 75) visit(at, at + 40, home, "at supper with the family");
  }

  // An evening now and then with a parent, a child or a brother who lives across the place.
  const across = all.filter((k) => k.home !== p.home && k.age >= 14);
  if (across.length > 0 && !wet && !d.festival && p.age >= 14 && !AT_POST.has(p.job) && chance("call", 0.12)) {
    const k = across[mix(p.id, day, "whom") % across.length]!;
    const at = between(p.id, "call", 19.25 * H, 19.75 * H);
    visit(at, at + 60, { k: "in", b: k.home }, `visiting ${k.name.split(" ")[0]}, their ${k.id === p.mother ? "mother" : k.id === p.father ? "father" : childOf(k, p) ? (k.gender === "female" ? "daughter" : "son") : k.gender === "female" ? "sister" : "brother"}`);
  }
}

const INTENT_WORDS: Record<string, string> = {
  confront: "gone to have it out with",
  insult: "gone to speak sharply to",
  attack: "gone after",
  steal: "prowling near",
  revenge: "gone to settle with",
  court: "gone to call on",
  recruit: "gone to talk to",
  flatter: "gone to pay their respects to",
  petition: "gone to ask a favour of",
  borrow: "gone to ask a loan of",
  give: "gone with a basket to",
  make_peace: "gone to make peace with",
};

/** Where an intent takes someone: the target's door, the square, or the gate. */
function intentTarget(sim: CrowdSim, i: CrowdIntent): { t: Target; doing: string } | null {
  if (i.target) {
    const idx = sim.index.get(i.target);
    const them = idx === undefined ? undefined : sim.roster.people[idx];
    const words = INTENT_WORDS[i.kind];
    return them && words ? { t: { k: "front", b: them.home }, doing: `${words} ${them.name}` } : null;
  }
  if (i.kind === "gossip") return { t: square(sim), doing: "gone to talk to whoever is about" };
  if (i.kind === "travel") return { t: zoneOr(sim, "gate"), doing: "gone to the gate, meaning to leave" };
  // Leisure (N41): a game at the inn, the contests and the dancing in the square.
  if (i.kind === "play") return { t: frontOf(sim, "inn", () => 0), doing: "gone to the inn for a game" };
  if (i.kind === "compete") return { t: square(sim), doing: "gone to try the contests" };
  if (i.kind === "dance") return { t: square(sim), doing: "gone to the dancing" };
  return null;
}

/** Dinner at work, for those who work out on the land. */
export const EATING_OUT = "eating the dinner they brought";

/** What each kind of farm work is done with. */
function farmTool(doing: string): string {
  if (/^(mowing|reaping)/.test(doing)) return "scythe";
  if (/hay|harrowing|dung/.test(doing)) return "rake";
  if (/sowing|gathering|feeding|binding|carting|birds|shearing/.test(doing)) return "basket";
  if (/hedges|tools|harness/.test(doing)) return "hammer";
  if (/ewes/.test(doing)) return "staff";
  return "hoe";
}

/** What people at their ordinary work have in their hands (N123). */
const TOOLS: Partial<Record<Job, string>> = {
  farmer: "hoe",
  labourer: "sack",
  porter: "sack",
  washer: "basket",
  weaver: "cloth",
  carpenter: "saw",
  cobbler: "hammer",
  tailor: "cloth",
  potter: "pot",
  smith: "hammer",
  apprentice: "hammer",
  baker: "tray",
  merchant: "ledger",
  innkeeper: "mug",
  server: "tray",
  guard: "spear",
  knight: "spear",
  sellsword: "spear",
  priest: "book",
  acolyte: "candle",
  clerk: "ledger",
  scholar: "book",
  courier: "scroll",
  servant: "broom",
  slave: "hoe",
  miner: "pick",
  hunter: "bow",
  herbalist: "basket",
  fisher: "net",
};

function workDoing(job: Job): string {
  switch (job) {
    case "farmer":
      return "working the fields";
    case "labourer":
    case "porter":
      return "hauling loads";
    case "washer":
      return "washing linen";
    case "smith":
    case "apprentice":
      return "at the forge";
    case "stallholder":
    case "merchant":
      return "minding the stall";
    case "innkeeper":
    case "server":
      return "serving at the inn";
    case "guard":
    case "knight":
    case "sellsword":
      return "on watch";
    case "priest":
    case "acolyte":
      return "tending the temple";
    case "clerk":
    case "scholar":
      return "at their books";
    case "courtier":
      return "at court";
    case "servant":
      return "about the household";
    case "slave":
      return "toiling";
    case "miner":
      return "down the mine";
    case "hunter":
      return "out hunting";
    case "herbalist":
      return "gathering simples";
    case "fisher":
      return "out fishing";
    case "adventurer":
      return "looking for work";
    case "baker":
      return "baking";
    case "weaver":
      return "at the loom";
    case "carpenter":
      return "sawing and planing";
    case "cobbler":
      return "mending shoes";
    case "tailor":
      return "stitching";
    case "potter":
      return "at the wheel";
    default:
      return "at work";
  }
}

// ---------- what they say ----------

/** What a lower-born calls someone above them. */
export function honorific(p: Pick<Townsperson, "cls" | "gender" | "job">, by: Pick<Townsperson, "cls">): string {
  const f = p.gender === "female";
  switch (p.cls) {
    case "royal":
      return "Your Highness";
    case "noble":
      return f ? "my lady" : "my lord";
    case "gentry":
      return f ? "madam" : "sir";
    case "clergy":
      return f ? "Mother" : "Father";
    case "merchant":
    case "artisan":
      return CLASS_RANK[by.cls] <= 1 ? (f ? "mistress" : "master") : f ? "goodwife" : "goodman";
    default:
      return "friend";
  }
}

const first = (name: string) => name.split(" ")[0]!;
/** "the Crown of Aldmar" → "Crown of Aldmar", for "your Crown of Aldmar friends". */
const bare = (name: string | null) => (name ?? "lot").replace(/^the /i, "");
/** "Crown of Aldmar" → "the Crown of Aldmar"; "the Ravens" stays. */
const the = (name: string | null) => `the ${bare(name)}`;

/** A pick from a list, by seed. */
const pickBy = <T>(list: readonly T[], seed: number): T => list[seed % list.length]!;

/**
 * Two lines for an exchange between `a` (who speaks first) and `b`. Code's words:
 * greetings up and down the pecking order, slaves and serfs among themselves,
 * faction grudges, gossip, the news, the weather and the hour.
 */
export function chatLines(roster: Pick<CrowdRoster, "place" | "lord" | "ruler" | "rivals" | "talk" | "laws"> & Partial<Pick<CrowdRoster, "scorn" | "street">>, a: Townsperson, b: Townsperson, d: CrowdDay, minute: number, seed: number): [string, string] {
  // The mood of the place (N36) is what most talk turns to.
  const moodTalk = d.mood ? MOOD_TALK[d.mood] : undefined;
  if (moodTalk && seed % 10 < (roster.street ? 4 : 7)) {
    const pair = moodTalk[seed % moodTalk.length]!;
    return [pair[0].replace("{place}", roster.place), pair[1].replace("{place}", roster.place)];
  }
  const ra = CLASS_RANK[a.cls];
  const rb = CLASS_RANK[b.cls];
  const s2 = Math.floor(seed / 7);
  const titleB = honorific(b, a);
  const lord = roster.lord ?? "the lord";
  const ruler = roster.ruler ?? "the crown";
  const rival = a.faction && b.faction && a.faction !== b.faction && roster.rivals.some(([x, y]) => (x === a.faction && y === b.faction) || (x === b.faction && y === a.faction));

  // A master and their own slave or servant.
  if (b.masterId === a.id || a.masterId === b.id) {
    const master = a.masterId === b.id ? b : a;
    const owned = master === a ? b : a;
    const word = master.gender === "female" ? "mistress" : "master";
    const order = pickBy(["Back to work.", "Fetch water, and be quick.", "I want the yard swept by noon.", "Don't let me catch you idling.", "Bring my cloak."], seed);
    const reply = pickBy([`Yes, ${word}.`, `At once, ${word}.`, `As you say, ${word}.`], s2);
    return master === a ? [order, reply] : [`${cap(word)}?`, owned.cls === "slave" ? "Did I say you could speak? Get on." : "Not now. Get on with it."];
  }

  // A grown-up and a child: no bowing to a noble's brat, just a word.
  if ((a.job === "child") !== (b.job === "child")) {
    const kid = a.job === "child" ? a : b;
    const adult = kid === a ? b : a;
    const young = kid.gender === "female" ? "young mistress" : "young master";
    const highKid = CLASS_RANK[kid.cls] >= 5 && CLASS_RANK[adult.cls] <= 3;
    if (kid === a) {
      return highKid
        ? [pickBy(["You there! Fetch my ball.", "My father owns this street.", "Bow when I pass."], seed), pickBy([`Yes, ${young}.`, `Of course, ${young}.`, "*bows stiffly*"], s2)]
        : [pickBy(["Mister, got a copper?", "Can I help carry that?", "Did you see the knight go by?", "Is it true there's a dragon?"], seed), pickBy(["Off with you.", "Not today, scamp.", "Maybe later.", "Ha! No dragons here."], s2)];
    }
    return highKid
      ? [pickBy([`Good day, ${young}.`, `Mind your step, ${young}.`], seed), pickBy(["Hmph.", "Out of my way.", "Do you know who my father is?"], s2)]
      : [pickBy(["Mind the carts, little one.", "Shouldn't you be at home?", "Run along now.", "Stop that racket!"], seed), pickBy(["Yes!", "Sorry!", "Can't catch me!", "I wasn't doing anything!"], s2)];
  }

  // Rival factions.
  if (rival && ra >= 2 && rb >= 2 && Math.abs(ra - rb) <= 3) {
    const lines: Array<[string, string]> = [
      [`Your ${bare(b.factionName)} friends are robbing this town blind.`, `Better than your ${bare(a.factionName)} lot, sucking it dry.`],
      [`Keep walking, ${bare(b.factionName)} scum.`, `Mind your tongue, or lose it.`],
      [`Heard what ${the(b.factionName)} did last week? Shameful.`, `Lies. ${cap(the(a.factionName))} spread them.`],
      [`*spits* ${bare(b.factionName)}.`, `Say that again. I dare you.`],
      [`There'll be a reckoning for ${the(b.factionName)} one day.`, `Not from the likes of you.`],
    ];
    return pickBy(lines, seed);
  }

  // One faction looking down on another.
  const scorns = a.faction && b.faction && a.faction !== b.faction ? (roster.scorn ?? []).find(([x, y]) => (x === a.faction && y === b.faction) || (x === b.faction && y === a.faction)) : undefined;
  if (scorns && Math.abs(ra - rb) <= 3 && ra >= 2 && rb >= 2 && r100(seed) < 60) {
    const haughty = scorns[0] === a.faction ? a : b;
    const low = haughty === a ? b : a;
    const lines: Array<[string, string]> = [
      [`${cap(the(low.factionName))} think they run this town.`, `Someone has to, while ${the(haughty.factionName)} sit on their hands.`],
      [`Still scraping by with ${the(low.factionName)}?`, `Better honest scraping than ${the(haughty.factionName)}'s airs.`],
      [`I wouldn't let ${the(low.factionName)} near my coin.`, `Nobody asked you to.`],
      [`${cap(the(low.factionName))}? Small folk with big ideas.`, `We'll see who's small when the dues come in.`],
    ];
    const pair = pickBy(lines, seed);
    return haughty === a ? pair : [pickBy([`Good day.`, `Fine weather.`, `Busy at the hall?`], s2), pickBy([`Hmph. ${cap(the(a.factionName))}.`, `I don't talk shop with ${the(a.factionName)}.`], seed)];
  }

  // Up and down the pecking order.
  if (rb - ra >= 3) {
    // a is far below b.
    if (b.cls === "royal") return [pickBy([`Your Highness!`, `Long live the crown!`, `Gods bless you, Your Highness.`], seed), pickBy(["Carry on.", "Hm.", "Make way, please.", "Thank you, good people."], s2)];
    if (a.cls === "slave") return [pickBy([`*bows low* ${cap(titleB)}.`, `Forgive me, ${titleB}.`, `*steps aside, eyes down*`], seed), b.cls === "clergy" ? pickBy(["The gods see you too, child.", "Bear it. The gods are watching.", "*makes a sign of blessing*"], s2) : pickBy(["Out of my way.", "Don't look at me.", "Filthy thing.", "Hm."], s2)];
    if (a.job === "beggar") return [pickBy([`Spare a copper, ${titleB}?`, `Alms, ${titleB}, for the love of the gods.`], seed), b.cls === "clergy" ? "Here, child. The gods keep you." : pickBy(["Begone.", "Get away from me.", "Ask the temple.", "*walks past*"], s2)];
    return [
      pickBy([`Good day, ${titleB}.`, `${cap(titleB)}. *bows*`, `Your servant, ${titleB}.`, `*tugs forelock* ${cap(titleB)}.`, `Fine morning, ${titleB}.`], seed),
      b.cls === "clergy"
        ? pickBy(["The gods keep you.", "Bless you, child.", "Come to the temple this week."], s2)
        : pickBy(["Mind your place.", "Hmph.", "Yes, yes.", "Carry on.", "Out of the way, you.", "Is the tithe paid this month?", "You smell of the midden. Stand back."], s2),
    ];
  }
  if (ra - rb >= 3) {
    // a is far above b: an order, or a word of scorn.
    return [
      pickBy(["You there. Out of my way.", "Stand aside.", "Is the road always this crowded with your sort?", "Fetch my steward.", "Look at me when I speak to you. No, don't."], seed),
      b.cls === "slave" ? pickBy([`Yes, ${titleFor(a)}.`, "*bows, says nothing*"], s2) : pickBy([`Yes, ${titleFor(a)}.`, `Begging your pardon, ${titleFor(a)}.`, `At once, ${titleFor(a)}.`], s2),
    ];
  }

  // Among slaves, serfs, nobles: their own talk.
  if (a.cls === "slave" && b.cls === "slave") {
    return pickBy<[string, string]>(
      [
        ["Keep your head down today.", "I always do. It's not enough."],
        ["They say the old master freed his slaves when he died.", "Stories. Don't let them hear you."],
        ["My back's raw.", "Mine too. Two more hours."],
        ["One day...", "Hush. Not here."],
        ["Did they feed you?", "Bread and water. Same as ever."],
      ],
      seed,
    );
  }
  if (a.cls === "serf" && b.cls === "serf") {
    return pickBy<[string, string]>(
      [
        [`${lord} wants three days' work on his fields again.`, "And when do we tend our own?"],
        ["The tithe's due Friday.", "Then we eat thin till spring."],
        ["My boy wants to leave for the city.", "He'll need the lord's leave. He won't get it."],
        ["Good soil this year.", "Good for him. We see little of it."],
      ],
      seed,
    );
  }
  if (ra >= 6 && rb >= 6) {
    return pickBy<[string, string]>(
      [
        [`Did you see what Lady ${first(a.name)} wore at court?`, "Positively provincial."],
        ["The commons grow insolent.", "A few hangings would settle them."],
        ["My steward robs me blind.", "They all do. Hang one, the rest behave."],
        [`${ruler} asked after you.`, "Did they now? Interesting."],
        ["Hunting tomorrow?", "If this weather holds."],
      ],
      seed,
    );
  }
  if (a.job === "child" && b.job === "child") {
    return pickBy<[string, string]>(
      [
        ["Tag! You're it!", "Not fair!"],
        ["Race you to the well!", "Go!"],
        ["I saw a knight today!", "Did not!"],
        ["My da says there's a dragon in the hills.", "Your da's a liar."],
      ],
      seed,
    );
  }
  if (a.job === "guard" && b.job !== "guard") return [pickBy(["Move along.", "Keep the way clear.", "Seen anything odd today?", "No trouble now."], seed), pickBy(["Yes, sir.", "Nothing, sir.", "Just going.", "Quiet as the grave."], s2)];
  if (b.cls === "clergy" && a.cls !== "clergy") return [pickBy([`Good day, ${titleB}.`, `Pray for me, ${titleB}.`], seed), pickBy(["The gods keep you.", "Come to prayers.", "Go in peace."], s2)];
  if (a.job === "beggar") return [pickBy(["Spare a copper?", "A crust, friend?"], seed), pickBy(["Sorry, friend.", "Here. Don't spend it on ale.", "Not today.", "I've nothing myself."], s2)];

  // Same faction.
  if (a.faction && a.faction === b.faction && r100(seed) < 40) {
    return pickBy<[string, string]>(
      [
        [`Meeting at ${the(a.factionName)} hall tonight?`, "Wouldn't miss it."],
        [`${cap(the(a.factionName))} looks after its own.`, "That it does."],
        ["Dues are up again.", "Worth every copper."],
      ],
      seed,
    );
  }

  // Grumbling about those above, when none are about.
  if (ra <= 3 && rb <= 3 && r100(seed) < 15) {
    return pickBy<[string, string]>(
      [
        [`${lord} raised the taxes again.`, roster.street?.lordIs === "she" ? "Of course she did. Someone's got to pay for her feasts." : "Of course he did. Someone's got to pay for his feasts."],
        ["The nobles don't know what bread costs.", "Or care."],
        [`They say ${ruler} wants more soldiers.`, "Then it's our sons again."],
        ["Saw a lady's carriage splash a child in the square.", "Didn't even stop, I'll wager."],
        ...(roster.laws.slavery ? ([["More slaves came in on the caravan.", "Poor devils. And less work for free folk."]] as Array<[string, string]>) : []),
      ],
      seed,
    );
  }

  // What is coming, or on, or just over (N122): it is on everyone's lips.
  if (d.say && d.say.length > 0 && r100(s2) < 30) return pickBy(d.say, seed);

  // What is really going on: their own family's news, a neighbour's, the place's.
  const street = roster.street ? streetLines(roster.street, a, b, seed) : null;
  if (street) return street;

  // News, weather, the hour, the day.
  const news = roster.talk.length > 0 && r100(seed) < 35 ? roster.talk[s2 % roster.talk.length] : null;
  if (news) return [`Heard the news? ${news}`, pickBy(["Gods. What next?", "I heard it different.", "Can't be true.", "Bad times.", "Good riddance, I say."], seed)];
  if (d.weather === "rain" || d.weather === "storm") return pickBy<[string, string]>([["This rain won't quit.", "Good for the crops, they say."], ["Soaked to the bone.", "Inn's warm."]], seed);
  if (d.weather === "snow") return pickBy<[string, string]>([["Cold enough to freeze an ale.", "Then drink it faster."], ["Snow on the roofs again.", "Winter's long this year."]], seed);
  if (minute < 5 * H || minute >= 22 * H) return pickBy<[string, string]>([["Quiet night.", "Too quiet."], ["Cold out.", "Colder in the barracks."], ["You hear that?", "Just a cat. Probably."], ["Long watch.", "Dawn can't come soon enough."]], seed);
  if (minute >= 18 * H) return pickBy<[string, string]>([["Long day.", "They're all long."], ["One for the road?", "Just the one."], [`To ${roster.place}!`, `To ${roster.place}!`]], seed);
  return pickBy<[string, string]>(
    [
      ...(roster.street?.bread === "cheap" ? ([["Bread's cheap this week.", "Buy it while it is."]] as Array<[string, string]>) : roster.street?.bread === "fair" ? [] : ([["Bread's gone up a copper.", "Everything has."]] as Array<[string, string]>)),
      [`Morning, ${first(b.name)}.`, `Morning, ${first(a.name)}.`],
      ["How's the family?", "Growing. Eating."],
      ["Busy today.", "Market day, near enough."],
      ...(roster.street ? [] : ([["Did you hear about the miller's daughter?", "Who hasn't!"]] as Array<[string, string]>)),
      ["My knees ache. Rain coming.", "Your knees are always wrong."],
      ["Fine day.", "For now."],
      [`Seen ${pickBy(["the smith", "the baker", "the priest", "the carter"], s2)} today?`, "Not since yesterday."],
    ],
    seed,
  );
}

/** What people say back to a piece of news, by what it is. */
const REPLIES: Record<string, string[]> = {
  birth: ["The gods keep them both.", "Another mouth. Good luck to them.", "I'll bring something round."],
  stillbirth: ["Poor soul.", "I'll look in on her.", "Say nothing till she does."],
  death: ["The gods rest them.", "I hadn't heard. When's the burying?", "We'll all go that way.", "They'll be missed."],
  marriage: ["About time.", "I never thought I'd see it.", "Was there ale?", "I give it a year."],
  "theft-caught": ["Serves them right.", "Nail your shutters, I say.", "Hunger makes thieves."],
  sentence: ["Harsh.", "Not harsh enough.", "The law's the law."],
  "npc-fight": ["Over what?", "Who won?", "Drink, I'll be bound."],
  quarrel: ["Those two! Again?", "I'd stay out of it.", "I know whose side I'm on."],
  affront: ["To their face?", "Someone had to say it.", "There'll be trouble over that."],
  built: ["It took them long enough.", "And who paid for it?", "The place is coming up."],
  apprenticed: ["A trade's a fine thing.", "They'll be sweeping floors for a year.", "Good hands, that one."],
  promoted: ["Well earned.", "It's who you know.", "They'll be too good for us now."],
  appointed: ["Well earned.", "It's who you know.", "We'll see how long that lasts."],
  conversion: ["To what?", "Each to their own gods.", "Their mother will weep."],
  contest: ["I had a copper on that.", "I saw it! What a day.", "Luck, that's all."],
};
const PLACE_REPLIES = ["Aye, so they say.", "Don't I know it.", "It'll get worse before it's better.", "What can the likes of us do?", "I saw it myself.", "Mind who hears you."];

/** An exchange about something true of the place: news of the speakers' own houses first, else a neighbour's, else the place's. */
function streetLines(s: StreetTalk, a: Townsperson, b: Townsperson, seed: number): [string, string] | null {
  const roll = r100(seed);
  const s2 = Math.floor(seed / 7);
  if (roll >= 80) return null;
  const near = (p: Townsperson, h: StreetTalk["heard"][number]) => h.about.some((id) => id === p.id || id === p.spouse || id === p.mother || id === p.father);
  const [mine, yours] = [s.heard.find((h) => near(a, h) && OWN_NEWS[h.kind]), s.heard.find((h) => near(b, h) && OWN_NEWS[h.kind])];
  if (yours) return pickBy(OWN_NEWS[yours.kind]!.asked, s2);
  if (mine) return pickBy(OWN_NEWS[mine.kind]!.told, s2);
  // (Nobody tells people their own business.)
  const others = s.heard.filter((h) => !h.about.includes(a.id) && !h.about.includes(b.id));
  if (others.length > 0 && (roll < 50 || s.place.length === 0)) {
    const h = others[s2 % others.length]!;
    return [pickBy([`${h.text}.`, `Did you hear? ${h.text}.`, `They say ${h.text}.`], seed), pickBy(REPLIES[h.kind] ?? PLACE_REPLIES, s2)];
  }
  if (s.place.length > 0) return [s.place[s2 % s.place.length]!, pickBy(PLACE_REPLIES, seed)];
  return null;
}

/** News of someone's own house: what is said to them of it, and what they say of it themselves. */
const OWN_NEWS: Record<string, { asked: Array<[string, string]>; told: Array<[string, string]> }> = {
  birth: {
    asked: [["How's the little one?", "Loud. And hungry."], ["Joy to your house!", "Thank you, neighbour. We've not slept."]],
    told: [["We've a new baby at home.", "So I hear! Bless it."], ["I've not slept since the baby came.", "You won't, for a year."]],
  },
  death: {
    asked: [["I'm sorry for your loss.", "Thank you. It's quiet in the house."], ["How are you bearing up?", "A day at a time."]],
    told: [["The house is too quiet now.", "Come and eat with us tonight."], ["I keep laying one bowl too many.", "It'll ease. Not soon."]],
  },
  marriage: {
    asked: [["Joy to you both!", "Thank you! My feet still ache from the dancing."], ["A wedding in the family, I hear.", "Aye, and a bill to go with it."]],
    told: [["There's been a wedding in the family.", "I heard the singing!"]],
  },
  apprenticed: { asked: [["A trade in the family, I hear.", "If they stick at it."]], told: [["We've one of ours bound to a trade now.", "Good. It's a living."]] },
};

const r100 = (seed: number) => (seed >>> 3) % 100;

/**
 * Two lines for an exchange of a known kind (N37): what `doer` says, then what `other` answers. Null for the kinds with no words of
 * their own (a greeting, a bow, an order, news shared), which use `chatLines`.
 */
export function kindLines(kind: InteractionKind, doer: Townsperson, other: Townsperson, seed: number): [string, string] | null {
  const s2 = Math.floor(seed / 7);
  const down = CLASS_RANK[doer.cls] > CLASS_RANK[other.cls];
  const title = honorific(doer, other);
  const you = down ? pickBy(["you wretch", "you worm", "you fool", "you lump"], s2) : pickBy(["you jumped-up lout", "you pampered fool", "my lord", "your grace"], s2);
  switch (kind) {
    case "sneer":
      return down
        ? [pickBy(["*looks you up and down* Still here?", "Out of my sight.", "You smell of the midden.", "Don't stand there gawping.", "*sniffs* The streets are full of riff-raff."], seed), pickBy([`*eyes down* Yes, ${title}.`, "*says nothing*", "*stiffens, then bows*"], s2)]
        : [pickBy(["*mutters* Look who thinks he's somebody.", "*snorts as you pass*", "Fine clothes. Whose purse paid for them?"], seed), pickBy(["Hmph.", "What was that?", "Mind your tongue."], s2)];
    case "insult":
      return [pickBy([`Get out of my way, ${you}.`, `Your kind spoils this street, ${you}.`, "You're a disgrace to your name.", "I've seen better sense in a goat.", `Were you born stupid, ${you}?`], seed), pickBy(["*glares*", "You'll answer for that.", "Say that again.", "*swallows it, face burning*"], s2)];
    case "humiliate":
      return [pickBy(["Look at this wretch! Kneel, or I'll have you whipped.", "Everyone, look! This one thinks he's a person.", "Down on your knees, and thank me for letting you breathe.", "Tell them what you are. Louder!"], seed), pickBy(["*stands, shaking*", "*eyes burning, says nothing*", "Please, not here...", "I'll remember this."], s2)];
    case "refuse_bow":
      return [pickBy(["*meets your eye and walks on*", "*keeps their head up*", "*pretends not to see you*"], seed), pickBy(["How dare you!", "Insolent!", "Bow when your betters pass!", "You'll learn your place."], s2)];
    case "refuse_order":
      return [pickBy(["Do it yourself.", "I'm not your dog.", "Not today.", "*folds their arms*"], seed), pickBy(["What did you say?", "You'll be sorry for that.", "Get back to work, or else.", "*stares, white with anger*"], s2)];
    case "complain":
      return [pickBy(["The prices are a scandal.", "The tithe is crushing us.", "Nothing is as it was.", "My back is breaking and for what?"], seed), pickBy(["Aye, hard times.", "Take it up with the lord.", "Don't I know it.", "Keep your voice down."], s2)];
    case "flatter":
      return [pickBy(["Your garden is the pride of the street.", "Everyone says you are the wisest here.", "That coat suits you wonderfully.", "Such a fine hand you have!"], seed), pickBy(["Kind of you.", "Hm, flattery.", "You're too generous.", "What do you want?"], s2)];
    case "threaten":
      return [pickBy(["You'll regret this. I know where you live.", "Cross me again and you'll see.", "One word and I break your teeth.", "Mind yourself. Accidents happen."], seed), pickBy(["Are you threatening me?", "*backs away*", "I'm not afraid of you.", "Leave me be."], s2)];
    case "apologise":
      return [pickBy(["I spoke out of turn. Forgive me.", "That was wrong of me. I'm sorry.", "Let's put the quarrel behind us.", "I was out of line."], seed), pickBy(["Hmph. Forgotten.", "Well. Thank you.", "It takes a bigger person to say it.", "...Very well."], s2)];
    default:
      return null;
  }
}

/** Does this kind get the red edge? */
export const isHostile = (kind: InteractionKind): boolean => HOSTILE.has(kind);
const cap = (t: string) => t.replace(/^./, (c) => c.toUpperCase());

/** How someone lower addresses this person. */
function titleFor(p: Townsperson): string {
  return honorific(p, { cls: "commoner" });
}

/**
 * The game as the server sees it for a view: `Snapshot` is what the view layer (server/src/view/) builds frames and
 * the UI model from (and GET /api/state returns). Clients don't read it any more: they get the view protocol (G5,
 * shared/src/view/).
 */
import type { ChatterMark } from "./chatter.js";
import type { CrowdDay, CrowdZone } from "./crowd.js";
import type { GameEvent } from "./events.js";
import type { NpcVoice } from "./voice.js";

export type TileKind = "grass" | "path" | "water" | "tree" | "wall" | "door" | "floor" | "stairs";

/** A way off the map's edge to the next area (N15): "To the mine road". */
export interface MapExit {
  x: number;
  y: number;
  label: string;
}

export interface MapBuilding {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** What it is (N16): "house", "manor", "inn", "smithy", "hall", "temple", "market", "palace"... */
  kind?: string;
  /** The tile outside its door (N16). */
  front?: Pos;
}

export interface Pos {
  x: number;
  y: number;
}

export interface NpcView {
  id: string;
  name: string;
  role: string;
  species: string;
  age: number;
  ageStage: string;
  rank: string;
  rankXp: number;
  rankXpNext: number;
  potential: string;
  atPeak: boolean;
  readyToBreakThrough: boolean;
  growth: string;
  titles: string[];
  deathCause: string | null | undefined;
  gear: { weapon: string | null; armor: string | null };
  stock: { used: number; slots: number; storage: string | null };
  repairs: boolean;
  x: number;
  y: number;
  color: string;
  place: string | null;
  doing: string;
  absent: string | null;
  look: string;
  friendship: string;
  fear: number;
  respect: number;
  affection: number;
  knowsYouAs: string | null;
  grudge: string | null;
  feeling: string | null;
  needs: Record<string, number>;
  makes: string[];
  commission: { item: string; status: string; late: boolean; balance: number } | null;
  loan: number | null;
  kept: boolean;
  services: Array<{ kind: string; price: number | undefined }>;
  hp: number;
  maxHp: number;
  mood: string;
  trust: number;
  dead: boolean;
  away: boolean;
  inCombat: boolean;
  busy: string | null;
  wares: Array<{ item: string; qty: number; price: number | null; reason: string | null | undefined }>;
  teaches: Array<{ skill: string; upTo: string; feePerHour: number; locked: string | null }>;
  pending: {
    quest: { title: string; tier: string; goal: string; qty: number; money: number } | null;
    training: { skill: string; hours: number; cost: number } | null;
    purchase: { item: string; price: number } | null;
    offer: { item: string; price: number } | null;
    favour: { kind: string; amount?: number; item?: string } | null;
    service: { kind: string; price: number } | null;
    amends: { fine: number } | null;
  };
  questCount: number;
  unconscious: boolean;
  statuses: string | null;
  health: string[];
  companion: { wage: number; loyalty: number; unpaidDays: number } | null;
  hire: number | null;
  factionView: string | null;
  arcs: string[];
  plan: string[] | null;
  revenge: string | null;
  dilemma: { offer: string; options: Array<{ id: string; label: string }> } | null;
  pendingHire: { wage: number } | null;
  pendingCommission: string | null;
  guard: boolean;
  /** How this NPC sounds (T14). */
  voice: NpcVoice;
  /** A child (design rule 7): never romance, never attacked. */
  minor: boolean;
  /** Their family in words (N11.3), or null. */
  family: string | null;
  /** The player may ask them to marry (romance on, open to it, together, both unmarried). */
  canPropose: boolean;
}

export interface CreatureView {
  uid: string;
  name: string;
  kind: string;
  x: number;
  y: number;
  color: string;
  hp: number;
  maxHp: number;
  rank: string;
  age: number;
  growth: string;
  titles: string[];
  aggressive: boolean;
  engaged: boolean;
  /** How many there are, for a herd or a flock that moves as one (N116). */
  herd?: number;
  /** A wild animal that can be hunted (N125): from how many tiles off. */
  reach?: number;
  /** Why hunting it is a crime, when it is. */
  warn?: string;
}

/** A patch of a plant on the land round the player (N125). */
export interface PlantView {
  id: string;
  species: string;
  name: string;
  /** herb, shrub, tree, grass, fungus, weed or moss. */
  cls: string;
  stage: string;
  x: number;
  y: number;
  /** There is something on it to pick. */
  ready: boolean;
}

export interface PlayerView {
  name: string;
  money: number;
  hp: number;
  maxHp: number;
  /** How fed, watered, rested and warm they are, 0 to 100 each (N113); null in a world without it. */
  body?: BodyView | null;
  /** There is blood on them from a fight not long ago. */
  bloodied?: boolean;
  level: number;
  rank: string;
  titles: string[];
  xp: number;
  xpNext: number;
  gear: Record<string, { item: string; broken: boolean; repairCost: number; enchant?: string } | null>;
  fightingWith: string;
  armorValue: number;
  gearTier: string;
  pack: { used: number; slots: number };
  items: Array<{ item: string; qty: number; slot: string | null; needs: string | null; repairCost: number; enchant?: string }>;
  attributes: Record<string, number>;
  inventory: Record<string, number>;
  skills: Array<{ skill: string; level: number; tier: string; progress: number; needed: number }>;
  quests: Array<{ title: string; tier: string; giver: string; item: string; qty: number; have: number; money: number }>;
  completed: number;
  journal: Array<{ who: string; lines: string[] }>;
  look: string;
  place: string | null;
  mp: number;
  maxMp: number;
  attributePoints: number;
  abilities: Array<{ id: string; name: string; mp: number; describe: string }>;
  statuses: string | null;
  health: string[];
  reputation: { trust: number; fear: number; respect: number; affection: number; words: string | null };
  bounty: number;
  crimes: string[];
  factions: Array<{ id: string; name: string; standing: number; rank: string; member: boolean }>;
  failed: number;
  party: string[];
  /** Fauna and flora (N28): the bestiary and herbarium, pets, how each gathered thing can be used, and what the place offers (a stray, a herbalist). */
  nature?: {
    entries: Array<{ name: string; kind: string; level: number; text: string }>;
    pets: string[];
    uses: Record<string, Array<"eat" | "brew" | "apply">>;
    stray: string | null;
    taming: string | null;
    herbalist: string | null;
  };
  /** Following people (N34): each, where the player last knew them to be (never the truth), the latest word, and letters. */
  follows?: Array<{ id: string; name: string; why: string; last: string; news: string[] }>;
  letters?: Array<{ from: string; day: number; text: string }>;
  /** The wilds (N27): how many places off the road they know, and the finds they could report to a place's head. */
  wilds?: { known: number; lost: boolean; finds: Array<{ id: string; name: string; kind: string }>; maps?: string[] };
}

/** The wider realm (N13): kingdoms, settlements, factions, treaties, wars, dungeons, beasts and news. */
export interface RealmView {
  day: number;
  size: { w: number; h: number };
  kingdoms: Array<{ id: string; name: string; color: string; ruler: string | null; capital: string; weariness: number }>;
  settlements: Array<{
    id: string;
    name: string;
    kind: string;
    kingdom: string | null;
    liege: string | null;
    x: number;
    y: number;
    population: number;
    prosperity: number;
    food: number;
    treasury: number;
    leader: string | null;
    buildings: Record<string, number>;
    project: string | null;
    roads: string[];
    /** The player is here. */
    here: boolean;
    abandoned: boolean;
    atWar: boolean;
    raided: boolean;
    arrears: number;
    taxRate: number;
    /** Founded in play (N63): the player's map shows it only once they have heard of it. */
    founded?: boolean;
    /** What it is known for (N104 B9): "Oakmere of the Horses", for the map label. */
    byname?: string;
    /** On the player's map (N65): been there, or only heard of it (then the numbers are blank). Absent on the admin's map. */
    known?: "visited" | "heard";
    /** On the player's map: the day what it shows of this place (crown, war, numbers) was last seen or heard. */
    asOf?: number;
  }>;
  factions: Array<{ id: string; name: string; kind: string; creed: string; leader: string | null; members: string[]; /** Everyone sworn: `named` realm figures plus `sworn` townsfolk. */ size: number; named: number; sworn: number; branches: string[]; wealth: number; parent: string | null; founded: number }>;
  treaties: Array<{ kind: string; a: string; b: string; until: number; why: string }>;
  wars: Array<{ id?: string; attackers: string[]; defenders: string[]; cause: string; start: number; score: number; battles: number; end: number | null; outcome: string | null }>;
  dungeons: Array<{ id: string; name: string; near: string; x: number; y: number; tier: string; depth: number; danger: number; bounty: number; cleared: boolean; /** Found in play: the day (N63). */ found?: number }>;
  packs: Array<{ species: string; near: string; count: number; cap: number; alpha: string | null; bounty: number }>;
  notables: Array<{ name: string; role: string; rank: string; renown: number; home: string | null; faction: string | null; superior: string | null; deeds: string[]; talks: boolean; rose: boolean }>;
  news: Array<{ day: number; text: string; importance: number; heard: boolean }>;
  director: Array<{ day: number; kind: string; target: string; reason: string; ok: boolean }>;
  stats: Record<string, number>;
  /** Armies in the field the player can see or has word of (N55): within sight of where they are, or of their own kingdom. */
  armies?: Array<{ id: string; name: string; x: number; y: number; target?: { x: number; y: number }; siege: boolean }>;
  /** Loads on the roads (N94): carts, guarded caravans, harvest hands walking and wrecks after a raid, where each is today. */
  carts?: Array<{ from: string; to: string; x: number; y: number; kind: string; size: number; label: string }>;
}

/** A news item: something that happened outside a request (the combat clock, the chronicle). */
export type NewsItem = StreamEvent & { id: number; npc?: string };

/** A walk to a place, in tiles and in words. */
export interface RoadLeg {
  id: string;
  name: string;
  tiles: number;
  walk: string;
}

/** Something to stop for on the road (N26): a situation waiting for a choice. */
/** Games and contests where the player is (N41): the inn's tables in the evening, today's contests, rivals who want a rematch. */
export interface LeisureView {
  inn: boolean;
  atInn: boolean;
  evening: boolean;
  tables: Array<{ id: string; name: string; stake: number; cheat: boolean }>;
  contest: Array<{ game: string; name: string; held: boolean; favourite: { id: string; name: string } | null }>;
  inSquare: boolean;
  rivals: Array<{ id: string; name: string; game: string; here: boolean }>;
  /** What putting on a contest day here costs, or null where nobody can. */
  organise: number | null;
}

/** What the player can do in the faith of the place's temple (N74): pray, attend the service on a holy day, confess to the priest. */
export interface FaithView {
  faith: string;
  priest: string | null;
  holyToday: boolean;
  devotion: number;
  prayed: boolean;
  attended: boolean;
  confessed: boolean;
}

/** The jobs board where the player is (N42): every job and who holds it, the player's grade, the parties who take jobs. */
export interface BoardView {
  grade: string;
  done: number;
  trial: string | null;
  jobs: Array<{ id: string; title: string; tier: string; reward: number; status: string; holder: string; mine: boolean; claimable: boolean; byGiver: boolean }>;
  recent: Array<{ title: string; by: string }>;
  parties: Array<{ id: string; leader: string; members: string[]; grade: string; job: string | null; here: boolean; record: { done: number; failed: number; deaths: number; earned: number } }>;
}

/** An item with a history the player carries (N43): what they know of it, and who has a claim on it. */
export interface NotableView {
  id: string;
  name: string;
  base: string;
  tier: string;
  history: string[];
  claims: Array<{ who: string; name: string; line: string; wants: boolean }>;
}

/** Something the player could make (the craft dialog): what one go takes and gives, whose design it is, and why not now (null: they can). */
export interface MakeRow {
  item: string;
  qty: number;
  hours: number;
  needs: Array<{ item: string; qty: number; have: number }>;
  why: string | null;
  /** An invented weapon type (N130): "your own design", or whose it is. */
  by?: string;
}

/** A base type a new weapon can be made from (N130), and what each material would make of it. */
export interface ForgeBase {
  id: string;
  label: string;
  /** The game's own weapon of the type, and its damage die. */
  like: string;
  die: number;
  /** `cost`: copper for the ore the player lacks, bought from the smith. `why`: why not now. */
  materials: Array<{ id: string; label: string; words: string; die: number; tier: string; durability: number; needs: Array<{ item: string; qty: number; have: number }>; cost: number; why: string | null }>;
}

/** The craft dialog's facts: what can be made, and (at a forge) what a new weapon type can be made from. */
export interface MakingView {
  rows: MakeRow[];
  bases: ForgeBase[];
}

/** A button of the society panels (N70): a `society` op with its arguments, offered only where it can be done. */
export interface SocietyAction {
  id: string;
  label: string;
  op: string;
  args?: Record<string, string | number>;
  enabled: boolean;
  /** Why it's offered, or why it's not (disabled). */
  why?: string;
  danger?: boolean;
  /** A box beside the button whose value goes in as this argument. */
  input?: { arg: string; placeholder: string };
}
export interface SocietyRow {
  text: string;
  actions?: SocietyAction[];
}
/**
 * Stages 4–5 for the player (N70): what they know of the place (customs and taboos, its faith, the den if known, the court's cases, the
 * war and its levy) and of themselves (tongues, spells, record, a chapter and its exits), what they know of each person about, and an
 * offer waiting to be confirmed. Built by the server (game/society/player.ts); the panels only lay it out.
 */
/** What two people say to each other in something going on live (N108): by id, over their heads while it lasts. */
export interface LiveLines {
  a: string;
  b: string;
  lines: [string, string];
  hot: boolean;
}

export interface SocietyView {
  offer: { text: string } | null;
  sections: Array<{ title: string; rows: SocietyRow[] }>;
  /** By talker id: lines for their sheet, and what can be done with them. */
  people: Record<string, { lines: string[]; tools: SocietyAction[] }>;
}

/**
 * Stage 7 for the player (N65–N68), built by the server from what the player knows (server/src/view/known/): the journal's pages (news
 * with its sources, stories, deeds, songs, the chronicle, people, places) and their own life (home, workshop, household, how each place sees
 * them, who is looking for them). Rows and buttons are the society panels' (`society` ops).
 */
export interface KnownView {
  journal: Array<{ title: string; rows: SocietyRow[] }>;
  life: Array<{ title: string; rows: SocietyRow[] }>;
}

export interface SituationView {
  id: string;
  title: string;
  text: string;
  choices: Array<{ id: string; label: string; hint?: string }>;
}

/** The player's supplies on the road (N26 D1): 0 is none, 100 is full. */
export interface RoadNeedsView {
  food: number;
  water: number;
  rest: number;
  /** "hungry", "parched"... or null when all is well. */
  words: string | null;
}

/** The player's body anywhere (N113): the same, with warmth, and whether their lantern is alight. */
export interface BodyView extends RoadNeedsView {
  warm: number;
  lit: boolean;
  /** In a place (N127): the table, the well or the bed the player is at and what they can have there; else the nearest table. */
  here?: { text: string; actions: SocietyAction[] };
}

/** A horse or a cart (N26 D2). */
export interface MountView {
  kind: string;
  name: string;
  fitness: number;
  fed: number;
  lame: boolean;
  /** Pace as a multiple of walking. */
  speed: number;
}

/** What is beside the road within reach: a place to use (E), with its kind and a line of what it offers. */
export interface RoadNearby {
  id: string;
  kind: string;
  name: string;
  x: number;
  y: number;
  /** What can be done here (E, or the buttons under the map): `op` goes to the server, `label` is what the button says. */
  offers: Array<{ op: string; label: string }>;
}

/** Inside a building (N32). `map` is its interior while this is set; never a hidden slot's contents before they're found. */
export interface InsideView {
  building: number;
  /** The floor the player is on (0 the ground floor; G7 Part B), and how many there are. */
  floor: number;
  floors: number;
  /** The building's kind: house, inn, smithy, temple, hall... */
  kind: string;
  name: string;
  owner: string | null;
  trespass: boolean;
  /** The people and furniture on the player's floor. */
  people: Array<{ id: string; name: string; doing: string; x: number; y: number }>;
  furniture: Array<{ id: string; kind: string; x: number; y: number; keeps: boolean }>;
  /** The rooms of the player's floor, by what each is for. */
  rooms?: Array<{ id: string; kind: string; x: number; y: number; w: number; h: number }>;
  /** What is underfoot: beaten earth in a hovel, a smithy or a barn, flagstones in a great house or a temple, else boards. */
  ground?: "earth" | "boards" | "stone";
  /** How it lives, for how it is furnished: a house's style, its household's trade, 0 poor .. 3 rich. */
  style?: string;
  trade?: string;
  wealth?: number;
  /** What's in the furniture beside the player that they can see. */
  takeable: Array<{ slot: string; item: string; words: string }>;
}

/** The player on the open road (N26): where, how far, what is near. The land itself goes to clients as frame patches (G5). */
export interface RoadView {
  where: string;
  off: number | null;
  ends: RoadLeg[];
  dest: RoadLeg | null;
  inn: { id: string; name: string; tiles: number } | null;
  ground: string;
  /** This stretch has been walked end to end before (fast travel runs on it). */
  walked: boolean;
  /** Fast travel to the destination is on offer (the whole way has been walked). */
  canFast: boolean;
  needs: RoadNeedsView | null;
  mount: MountView | null;
  pending: SituationView | null;
  nearby: RoadNearby[];
  /** Road steps in one game minute. */
  stepsPerMinute: number;
  /** Game minutes of daylight left to walk today (a walker rests at night), or null at night. */
  lightLeft: number | null;
  /** High roads near the player that are snowed in today (N30), in words, for the road bar. */
  closed?: string[];
  /** Lost in the wilds (N27): the road bar says so and steps drift (the minimap still shows where they are). */
  lost?: boolean;
  /** How thick the woods stand here (N60, 0.2..1; only sent when the land has been cut back): the browser draws fewer trees where it is low. Never changes what can be walked. */
  trees?: number;
  /** Quick walking (N26 Part C2): how many times faster the walk runs in real time now (1 when anything is in view). */
  quiet?: number;
  /** Tiles one press of a direction key walks here (N111): a minute's worth in open country, one where something is near. */
  stride?: number;
}

/** Something a townsperson of the player's place just passed on (N33): a bubble over their head, once (`seq` never repeats). */
export interface GossipTold {
  seq: number;
  /** The speaker's person id (a roster id). */
  who: string;
  /** What they said, in words: "Wenna Tanner died of an illness". */
  text: string;
}

export interface Snapshot {
  llm: { ready: boolean; error: string };
  /** The map the player is on: a village, or one of the localities around it (N15). Walk onto an exit to go there. */
  map: { id: string; name: string; w: number; h: number; tiles: TileKind[][]; buildings: MapBuilding[]; talkRange: number; exits: MapExit[]; zones: CrowdZone[] };
  /**
   * The townsfolk on this map (N16), or null where there are none (the localities, a world
   * without a realm). Where each of them is, the server's frame builder works out (G5, server/src/view/frame.ts)
   * where they are is worked out from it and the clock (crowd.ts), with today's conditions here.
   */
  crowd: { map: string; count: number; day: CrowdDay; told?: GossipTold[]; marks?: ChatterMark[]; scenes?: LiveLines[] } | null;
  /** What is going on beside the player that they can step into, and how (N108). */
  live?: { text: string; actions: SocietyAction[] } | null;
  /** N16: real seconds per game minute while the player stands about (the view session's clock), or 0 when time waits for the player. */
  timeFlowSeconds: number;
  /**
   * Where the player is (N14), and the places the roads lead to from here; `area` is
   * where around it (N15): its village or a locality, and the ways on from there.
   */
  site: {
    id: string;
    name: string;
    kind: string;
    kingdom: string | null;
    destinations: Array<{ id: string; name: string; kind: string; hours: number; dangers: string[] }>;
    area: { id: string; name: string; exits: string[] };
    /** The mood of the place (N36), in a line, when there is one: "Northmere is grieving (after the raid on day 12)." */
    mood?: string | null;
    /** The mood's numbers that are heard (N29, N36). */
    moodLevels?: { grief: number; fear: number; joy: number } | null;
  };
  time: {
    text: string;
    day: number;
    hour: number;
    minute: number;
    timeOfDay: string;
    today: string;
    weather: string;
    season: string;
    events: string[];
    daysPerYear: number;
    /** Snow on the ground where the player is (it snowed there today or yesterday: N30). */
    snow?: boolean;
    /** Today's festival, if any (N30): planting, midsummer, harvest home, midwinter. */
    festival?: string | null;
  };
  position: Pos;
  /** On the open road between places (N26), or null. While it is set, `position` is a global tile and `map` is a stand-in. */
  road: RoadView | null;
  /** Inside a building (N32), or null: whose it is, who's in, the furniture, and what's within reach to take. */
  inside?: InsideView | null;
  /** A building's door next to the player (N32), and whether it's locked to them now. */
  door?: { building: number; name: string; locked: boolean } | null;
  /** A new game's opening incident waiting for the player's choice (N39): shown like a choice on the road. */
  incident?: SituationView | null;
  /** Games and contests where the player is (N41). */
  leisure?: LeisureView | null;
  /** The faith of the place's temple, where there is one (N74). */
  faith?: FaithView | null;
  /** The jobs board where the player is, and the parties about (N42). */
  board?: BoardView | null;
  /** The player's things with a history, as far as they know them (N43). */
  items?: NotableView[];
  /** What the player can make and invent here (N9, N130). */
  making?: MakingView;
  /** Society for the player (N70): the place, themselves, the people about. */
  society?: SocietyView | null;
  /** The player's journal and own life (N65–N68). */
  known?: KnownView | null;
  player: PlayerView;
  chronicle: { lore: string[]; log: Array<{ day: number; kind: string; ok: boolean; reason: string; proposal: string; event?: string }> };
  /** Marriages, courtships, children on the way and children born in play (N11.3), in words. */
  family: string[];
  /** The wider realm (N13) in brief, or null in worlds without one; the whole of it goes to clients as `ui.realm` (RealmView). */
  realm: {
    day: number;
    latest: string | null;
    wars: number;
    /** N24: the news the player knows, by scope (here, this place's kingdom, everywhere), newest first, each above its scope's floor. */
    feed?: Record<"here" | "kingdom" | "everywhere", Array<{ day: number; learned: number; text: string; importance: number }>>;
  } | null;
  /**
   * The player's guild membership and the dungeons in reach (N13.6). One is delved
   * from its mouth (N15): `here` when the player stands there, else `mouth` says where it is.
   */
  adventurer: {
    member: boolean;
    fee: number;
    renown: number;
    rank: string | null;
    dungeons: Array<{ id: string; name: string; tier: string; depth: number; danger: number; cleared: boolean; bounty: number; here: boolean; mouth: string }>;
  };
  npcs: NpcView[];
  creatures: CreatureView[];
  /** Plants on the land in sight (N125); none in a room or a world with no land. */
  plants?: PlantView[];
  engaged: string | null;
  fight: { secondsLeft: number; tick: number } | null;
  news: NewsItem[];
  /** Requests waiting in the server's queue, not counting the one running. */
  queue: number;
}

/** Note colours in the chat log. */
export type NoteKind = "roll" | "combat" | "fail" | "quest" | "action" | "end" | "system";

/** One event of an action's stream (the server's `runAct`; the view session turns them into protocol messages). */
export type StreamEvent =
  | { t: "text"; npc: string; delta: string }
  | { t: "note"; kind: NoteKind | string; text: string; npc?: string }
  | { t: "system"; text: string; npc?: string }
  | { t: "error"; text: string }
  | { t: "ended"; npc: string; text: string }
  | { t: "opened"; npc: string }
  | { t: "quote"; kind: string; ok: boolean; text: string; item?: string }
  /** No first word from the model yet: a canned line to fill the wait (G2 timeout budget). */
  | { t: "filler"; npc: string; text: string }
  /** The request is waiting behind others in the server's queue. */
  | { t: "queued"; position: number }
  /** Something that happened, for the screen to animate (T13). */
  | { t: "event"; event: GameEvent }
  | { t: "done"; state: Snapshot };

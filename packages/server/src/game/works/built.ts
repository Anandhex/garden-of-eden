import type { BuildingId, Realm, Settlement } from "../realm/types.js";

/**
 * Everything is built by someone (N96). N91 made a place's defences into works that take hands, coin and time; N96 does the same for
 * everything else. A building is a site (`Site`): who is building it (a town, a guild, the church, a rich family, a lord, a council, or the
 * townsfolk clubbing together), its named hands by row id, the man-days it needs and has had, the coin it costs and has been paid as it
 * went, and why it is stopped (winter, war, sickness, no coin, no hands). The day is works/build.ts; sites works/sites.ts; who builds what
 * works/builders.ts; houses works/houses.ts; roads, bridges, inns and tolls works/roads.ts; charters, votes, beacons and drill
 * works/civic.ts.
 *
 * State: open sites and the roads and crossings in `realm.society.build`; what a place has built in `Settlement.built` (so the effects that
 * only see the place, a well against the flux and a cistern against fire, can read it).
 */

export type SiteKind =
  | "building"
  | "manor"
  | "keep"
  | "hall"
  | "bell"
  | "well"
  | "clean_well"
  | "drain"
  | "bath"
  | "cistern"
  | "mill"
  | "tower"
  | "butts"
  | "house"
  | "rebuild"
  | "bridge"
  | "road"
  | "mend_road";

export type BuilderKind = "town" | "guild" | "church" | "family" | "lord" | "council" | "townsfolk";

export interface Builder {
  /** The ledger holder who pays: `s:<place>`, `f:<faction>` or `p:<figure>`. */
  ref: string;
  name: string;
  kind: BuilderKind;
}

export interface Site {
  id: string;
  /** The place it is at (for a road or bridge, the end that builds it). */
  site: string;
  kind: SiteKind;
  /** The economy's building (kind "building"). */
  building?: BuildingId;
  road?: string;
  crossing?: string;
  by: Builder;
  why: string;
  start: number;
  /** Man-days needed and done. */
  need: number;
  done: number;
  /** The hands by row id (empty where the place's people are a number), and how many work. */
  crew: string[];
  count: number;
  /** Coin it costs in all, and paid so far. */
  cost: number;
  paid: number;
  /** Why no work was done this week, if none was. */
  stopped?: string;
  /** Since when it has had no coin (abandoned after two years of it). */
  broke?: number;
  dead: number;
  /** Worked by forced labour (G9) at least once. */
  corvee?: boolean;
}

/** What a place has built (the day each was finished). */
export type Thing = "well" | "drain" | "bath" | "cistern" | "mill" | "tower" | "butts" | "manor" | "keep" | "hall" | "bell";

export interface PlaceBuilt {
  things?: Partial<Record<Thing, number>>;
  /** The day its well was fouled (cleaned: gone). */
  fouled?: number;
  charter?: { day: number; from: string; fair?: number };
  asked?: number;
  voted?: number;
  pride?: number;
  houses?: { built: number; ruins: number; shacks: number; fallen: number; seenFire?: number };
  /** Militia practice (W9): 0..1, and the day last drilled. */
  drill?: number;
  drilled?: number;
  corvee?: number;
  /** A beacon lit here (W7), and the day the place was warned. */
  lit?: number;
  warned?: number;
  inn?: { busy: number; low?: number; shut?: number };
  log?: Array<{ day: number; text: string }>;
}

export interface RoadState {
  /** 0 overgrown, 1 track, 2 road, 3 paved. */
  q: number;
  cond: number;
  /** Travellers in a week, kept as a running mean. */
  use: number;
  /** The lord's toll, as a multiple of the old toll (1: as it was). */
  toll?: number;
}

export interface CrossState {
  /** A bridge that stands or was washed away; a ford or ferry that has had a bridge built over it (`bridged`). */
  broken?: number;
  bridged?: number;
}

export interface BuildState {
  sites: Site[];
  next: number;
  roads: Record<string, RoadState>;
  crossings: Record<string, CrossState>;
  seen: string[];
  beacons: Record<string, number>;
  log: Array<{ day: number; text: string }>;
}

export const BUILD = {
  /** Copper a man-day of a building is worth (the economy's cost over this is its labour). */
  copperPerDay: 25,
  maxNeed: 2500,
  /** A share of the cost in hand before the builder starts: a town more careful than a guild or a lord. */
  startShare: { town: 0.8, council: 0.8, townsfolk: 0.3, guild: 0.5, church: 0.5, family: 0.5, lord: 0.5 } as Record<BuilderKind, number>,
  /** Of the cost, the share that is wages (forced labour saves it). */
  wageShare: 0.4,
  /** Pace in winter, at war; none while raided or sick. */
  winterPace: 0.3,
  warPace: 0.5,
  /** A hand's chance a week of a fatal fall, and more on heavy stone work. */
  deathWeek: 0.0025,
  /** Years without coin before a site is given up. */
  brokeYears: 2,
} as const;

/** Labour (man-days) and cost (copper, before the place's steward, timber and stone) of each kind, by the place's scale. */
export const KIND_WORK: Record<Exclude<SiteKind, "building">, { need: number; cost: number; words: string; heavy?: boolean }> = {
  manor: { need: 160, cost: 900, words: "a manor house", heavy: true },
  keep: { need: 520, cost: 3000, words: "a stone keep", heavy: true },
  hall: { need: 140, cost: 700, words: "a town hall" },
  bell: { need: 90, cost: 500, words: "a bell tower", heavy: true },
  well: { need: 20, cost: 40, words: "a well" },
  clean_well: { need: 8, cost: 0, words: "the fouled well cleaned out" },
  drain: { need: 50, cost: 160, words: "drains" },
  bath: { need: 60, cost: 260, words: "a bathhouse" },
  cistern: { need: 45, cost: 180, words: "a cistern", heavy: true },
  mill: { need: 60, cost: 240, words: "a mill" },
  tower: { need: 45, cost: 160, words: "a watchtower and beacon", heavy: true },
  butts: { need: 6, cost: 10, words: "archery butts" },
  house: { need: 14, cost: 0, words: "a new house" },
  rebuild: { need: 10, cost: 0, words: "the burned houses rebuilt" },
  bridge: { need: 90, cost: 400, words: "a bridge", heavy: true },
  road: { need: 60, cost: 120, words: "the road improved" },
  mend_road: { need: 20, cost: 30, words: "the road mended" },
};

export const SCALE: Record<string, number> = { hamlet: 0.5, village: 1, town: 2, city: 3.5, capital: 5 };

/** Words for a site. */
export const siteWords = (s: Pick<Site, "kind" | "building">, buildingWords: (b: BuildingId) => string): string => (s.kind === "building" ? buildingWords(s.building!) : KIND_WORK[s.kind].words);

/** What a place has built, made on first need. */
export const builtOf = (s: Settlement): PlaceBuilt => (s.built ??= {}) as PlaceBuilt;
export const peekBuilt = (s: Pick<Settlement, "built">): PlaceBuilt | undefined => s.built as PlaceBuilt | undefined;
export const has = (s: Pick<Settlement, "built">, t: Thing): boolean => peekBuilt(s)?.things?.[t] !== undefined;

/** The realm's building state. */
export function buildOf(realm: Realm): BuildState {
  const soc = (realm.society ??= {}) as Record<string, unknown>;
  const st = (soc.build ??= { sites: [], next: 0, roads: {}, crossings: {}, seen: [], beacons: {}, log: [] }) as BuildState;
  st.beacons ??= {};
  return st;
}
export const peekBuild = (realm: Pick<Realm, "society">): BuildState | undefined => realm.society?.build as BuildState | undefined;

export function logBuilt(b: PlaceBuilt, day: number, text: string): void {
  const log = (b.log ??= []);
  log.push({ day, text });
  if (log.length > 8) log.splice(0, log.length - 8);
}

export function logRealm(st: BuildState, day: number, text: string): void {
  st.log.push({ day, text });
  if (st.log.length > 30) st.log.splice(0, st.log.length - 30);
}

/** A castle's level: 2 a keep, 1 a manor, else 0 (B7). */
export const castleOf = (s: Pick<Settlement, "built">): number => (has(s, "keep") ? 2 : has(s, "manor") ? 1 : 0);

// ---- Effects other systems read (kept to the place alone, so they need no realm) ----

/**
 * A disease's spread by the place's water (B5): a well cuts what spreads by water and rats, drains cut it more; a fouled well spreads it.
 * 1 for a place that has built none.
 */
export function waterWorksMod(s: Pick<Settlement, "built">, spreadsBy: readonly string[]): number {
  const b = peekBuilt(s);
  if (!b?.things) return 1;
  const wet = spreadsBy.some((x) => x === "water" || x === "rats");
  let m = 1;
  if (b.things.well !== undefined) m *= wet ? 0.8 : 0.95;
  if (b.things.drain !== undefined) m *= wet ? 0.88 : 0.97;
  if (b.things.bath !== undefined) m *= 0.95;
  if (b.fouled !== undefined) m *= wet ? 1.4 : 1.1;
  return m;
}

/** A cistern and a well (water at hand) make a fire likelier to be caught early (B5). */
export function fireWorksMod(s: Pick<Settlement, "built">): number {
  const b = peekBuilt(s);
  if (!b?.things) return 1;
  return (b.things.cistern !== undefined ? 0.7 : 1) * (b.things.well !== undefined ? 0.92 : 1);
}

/** Food a mill adds, as a share of what is eaten (B5). */
export const millFood = (s: Pick<Settlement, "built">): number => (has(s, "mill") ? 0.03 : 0);

/** What a castle, a watchtower and a beacon's warning add to a place's defence (B7, W7). */
export function builtDefence(s: Pick<Settlement, "built">, day: number): number {
  const b = peekBuilt(s);
  if (!b) return 0;
  const castle = castleOf(s);
  return (castle === 2 ? 0.3 : castle === 1 ? 0.1 : 0) + (b.things?.tower !== undefined ? 0.05 : 0) + (b.warned !== undefined && day - b.warned <= 3 ? 0.1 : 0);
}

/** A place that has drilled its militia fights better (W9): up to a fifth more. */
export const drillMod = (s: Pick<Settlement, "built">): number => 1 + 0.2 * (peekBuilt(s)?.drill ?? 0);

// ---- Roads (R1, R2) ----

export const ROAD_WORDS = ["overgrown", "track", "road", "paved road"] as const;
/** Hours on a road against an ordinary road, by quality. */
export const ROAD_PACE = [1.4, 1.15, 1, 0.85] as const;

/** The state of a road (by id either way round), if it has any. */
export function roadStateOf(realm: Pick<Realm, "society">, a: string, b: string): RoadState | undefined {
  const r = peekBuild(realm)?.roads;
  return r?.[`${a}~${b}`] ?? r?.[`${b}~${a}`];
}

/** A route's hours against an ordinary road (1 where nothing is known), by the quality of each leg. */
export function routePace(realm: Pick<Realm, "society">, path: readonly string[]): number {
  if (!peekBuild(realm) || path.length < 2) return 1;
  let sum = 0;
  for (let i = 1; i < path.length; i++) {
    const st = roadStateOf(realm, path[i - 1]!, path[i]!);
    sum += st ? (ROAD_PACE[st.q] ?? 1) + (st.cond < 30 ? 0.1 : 0) : 1;
  }
  return sum / (path.length - 1);
}

/** Roads cut by a bridge washed away and not yet rebuilt (R2). */
export function brokenRoads(realm: Pick<Realm, "society">): string[] {
  const st = peekBuild(realm);
  if (!st) return [];
  const out: string[] = [];
  for (const [id, c] of Object.entries(st.crossings)) if (c.broken !== undefined) out.push(crossingRoad(id));
  return [...new Set(out)].sort();
}

/** Crossings that have had a bridge built over a ford or ferry (no longer shut by a flood). */
export function bridgedCrossings(realm: Pick<Realm, "society">): Set<string> {
  const st = peekBuild(realm);
  if (!st) return new Set();
  return new Set(Object.entries(st.crossings).filter(([, c]) => c.bridged !== undefined && c.broken === undefined).map(([id]) => id));
}

/** A crossing id is `x:<road>:<river>:<t>`; the road id holds no colon. */
export const crossingRoad = (id: string): string => id.split(":")[1] ?? "";

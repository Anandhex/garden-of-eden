import { tileOf, landOfKind } from "@garden-of-eden/shared";
import { unitFor } from "../dice.js";
import type { Pack, Realm, Settlement, Terrain } from "../realm/types.js";
import { packsNear } from "../realm/packIndex.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Ecology (N60): every place's land keeps stocks of game, predators, fish, timber and herbs, and its mine a deposit of ore. Kept in
 * `realm.society.ecology`; the day's step is game/ecology/step.ts.
 *
 * A region is a place's catchment: the land its hunters, woodcutters and packs work (the first cut keeps one region a place, by its
 * terrain; the plan's Voronoi of chunks and the wild regions beyond a day's walk are left for later). Stocks are plain numbers, cheap to
 * step every day for the whole realm, and the same whether a place is lived or caught up (they are the realm's, not the people's).
 */

/** The grouped species and resources a region keeps (plan decision 2). */
export const PREY = ["deer", "small_game", "fish", "boar"] as const;
export const PREDATORS = ["wolves", "bears", "foxes"] as const;
export const RESOURCES = ["timber", "herbs"] as const;
export type Prey = (typeof PREY)[number];
export type Predator = (typeof PREDATORS)[number];
export type Resource = (typeof RESOURCES)[number];
export type Group = Prey | Predator | Resource;
export const GROUPS: readonly Group[] = [...PREY, ...PREDATORS, ...RESOURCES];

/**
 * What the land of each terrain carries at most (the stock's capacity `K`), for a region of an ordinary place. Wolves and bears are the
 * level the land settles to with its prey at half its capacity (their "carrying" number, see step.ts).
 */
export const CAPACITY: Record<Terrain, Record<Group, number>> = {
  forest: { deer: 160, small_game: 120, fish: 50, wolves: 12, bears: 4, boar: 40, foxes: 14, timber: 1000, herbs: 80 },
  valley: { deer: 100, small_game: 130, fish: 100, wolves: 9, bears: 1, boar: 20, foxes: 10, timber: 300, herbs: 50 },
  hills: { deer: 80, small_game: 100, fish: 40, wolves: 6, bears: 6, boar: 24, foxes: 8, timber: 400, herbs: 50 },
  plains: { deer: 70, small_game: 160, fish: 40, wolves: 4, bears: 1, boar: 14, foxes: 12, timber: 100, herbs: 40 },
  coast: { deer: 40, small_game: 100, fish: 200, wolves: 2, bears: 1, boar: 8, foxes: 6, timber: 100, herbs: 40 },
  marsh: { deer: 40, small_game: 90, fish: 120, wolves: 2, bears: 1, boar: 24, foxes: 5, timber: 200, herbs: 100 },
  desert: { deer: 45, small_game: 80, fish: 12, wolves: 2, bears: 0, boar: 0, foxes: 8, timber: 60, herbs: 25 },
  snow: { deer: 110, small_game: 100, fish: 60, wolves: 9, bears: 3, boar: 4, foxes: 9, timber: 600, herbs: 30 },
  mountain: { deer: 90, small_game: 90, fish: 30, wolves: 5, bears: 5, boar: 6, foxes: 7, timber: 250, herbs: 45 },
  steppe: { deer: 110, small_game: 150, fish: 20, wolves: 7, bears: 0, boar: 4, foxes: 12, timber: 50, herbs: 40 },
  moor: { deer: 70, small_game: 130, fish: 40, wolves: 3, bears: 1, boar: 4, foxes: 9, timber: 90, herbs: 50 },
  jungle: { deer: 90, small_game: 150, fish: 90, wolves: 4, bears: 1, boar: 40, foxes: 4, timber: 1100, herbs: 140 },
  volcanic: { deer: 60, small_game: 90, fish: 25, wolves: 4, bears: 3, boar: 16, foxes: 7, timber: 220, herbs: 55 },
  badlands: { deer: 50, small_game: 90, fish: 12, wolves: 4, bears: 2, boar: 2, foxes: 9, timber: 60, herbs: 30 },
  lakeland: { deer: 70, small_game: 110, fish: 260, wolves: 5, bears: 1, boar: 20, foxes: 7, timber: 260, herbs: 80 },
};

/** Which pack species is which predator stock (N13's packs are the part of the stock that lives by people). Boars are a prey stock whose pack follows it; spiders aren't in the model. */
export const PACK_GROUP: Record<string, Group | undefined> = { wolf: "wolves", bear: "bears", boar: "boar" };

export interface Region {
  /** The place whose land it is (a wild region's key, `wild:cx:cy`, when no place's catchment reaches it). */
  site: string;
  /** A wild region (no place's catchment): its terrain, and the cell it covers. Wild regions have no people, only nature and the player. */
  wild?: { terrain: Terrain; cx: number; cy: number };
  /** Stocks now. */
  stock: Record<Group, number>;
  /** Capacities, from the terrain and how much of the forest is left (timber cut lowers deer's). */
  cap: Record<Group, number>;
  /** How hard its people hunt (1: as usual; a hungry place hunts harder; tests force it). */
  pressure?: number;
  /** This season's draws by cause (`hunted`, `fished`, `logged`, `gathered`, `culled`, `eaten`), cleared at each season's turn. */
  draws: Record<string, number>;
  /** Pack attacks on the place, and those made hungry (prey short), counted for the admin and the tests. */
  attacks?: number;
  hungryAttacks?: number;
  /** Each pack's own cap when the land was first counted: the stock can shrink a pack's cap, never raise it past this. */
  packCaps?: Record<string, number>;
  /** All that people (and fights with packs) have taken of each stock since the region began: the cause a low stock needs (the bound). */
  taken?: Partial<Record<Group, number>>;
  /** The lowest each stock has been, as a share of its capacity, and the day (for the no-extinction bound). */
  low?: Partial<Record<Group, { share: number; day: number }>>;
}

export interface Deposit {
  /** The place whose mine it is. */
  site: string;
  /** Ore when found, and left. */
  start: number;
  ore: number;
  /** Day the place's prospectors went looking for more (decision 7), and the day the mine was worked out. */
  prospecting?: number;
  closed?: number;
  /** The miners of a closed mine have been moved on (done once): how many went to another mine and how many to other work here. */
  movedOn?: { elsewhere: number; here: number };
}

/** Prospectors sent out by a place whose mine runs low: N63's exploration takes these up. */
export interface Prospect {
  site: string;
  day: number;
  why: string;
  /** Taken up by an expedition (N63), on that day. */
  taken?: number;
}

export interface EcologyState {
  regions: Record<string, Region>;
  deposits: Record<string, Deposit>;
  prospects: Prospect[];
  /** Wild regions (land beyond a day's walk of any place), made when the player first draws on one and stepped daily after (nature only). */
  wild?: Record<string, Region>;
  /** Daily series kept for the admin and the cycles bound: the realm's total of each stock, one a season's turn (newest last, at most 80). */
  series: Array<{ day: number } & Partial<Record<Group, number>>>;
}

export function ecologyOf(realm: Realm): EcologyState {
  const soc = (realm.society ??= {});
  return (soc.ecology ??= { regions: {}, deposits: {}, prospects: [], series: [] }) as EcologyState;
}
export const peekEcology = (realm: Realm): EcologyState | undefined => realm.society?.ecology as EcologyState | undefined;

/** A place's land is in the model while it stands (not empty, not a camp that moves). */
export const hasLand = (s: Settlement): boolean => !s.abandoned && !s.nomadic;

/** The capacities of a place's land: its terrain's, a little more for a big catchment round a city. */
export function capacityOf(s: Settlement): Record<Group, number> {
  const base = CAPACITY[s.terrain] ?? CAPACITY.valley;
  // Bigger places sit in wider land, but they also crowd it: game is a touch less, timber more (more woodland held).
  const size = s.kind === "capital" || s.kind === "city" ? 1.2 : s.kind === "town" ? 1.1 : 1;
  const out = {} as Record<Group, number>;
  for (const g of GROUPS) out[g] = Math.round(base[g] * (g === "timber" ? size : PREY.includes(g as Prey) ? 2 - size : 1) * 10) / 10;
  return out;
}

/** A new region: prey and plants somewhere between half and nine tenths full, predators near where they'd settle. Seeded by the place. */
export function newRegion(realm: Realm, s: Settlement): Region {
  const cap = capacityOf(s);
  const stock = {} as Record<Group, number>;
  for (const g of GROUPS) {
    const u = unitFor(realm.seed, "eco-start", s.id, g);
    stock[g] = Math.round(cap[g] * (PREDATORS.includes(g as Predator) ? 0.6 + 0.6 * u : RESOURCES.includes(g as Resource) ? 0.8 + 0.2 * u : 0.5 + 0.4 * u) * 10) / 10;
  }
  // A pack already living there is part of its predator stock: never fewer in the stock than in the pack.
  for (const p of packsOf(realm, s.id)) {
    const g = PACK_GROUP[p.species];
    if (g) stock[g] = Math.max(stock[g], p.count);
  }
  return { site: s.id, stock, cap, draws: {} };
}

/** A region saved before a group was modelled (boar, foxes) gets that group's stock and capacity, seeded by the place. */
export function fillGroups(realm: Realm, r: Region, cap: Record<Group, number>): void {
  for (const g of GROUPS) {
    if (r.stock[g] !== undefined && r.cap[g] !== undefined) continue;
    r.cap[g] = cap[g];
    const u = unitFor(realm.seed, "eco-start", r.site, g);
    r.stock[g] = Math.round(cap[g] * (PREDATORS.includes(g as Predator) ? 0.6 + 0.6 * u : RESOURCES.includes(g as Resource) ? 0.8 + 0.2 * u : 0.5 + 0.4 * u) * 10) / 10;
  }
}

/** A mine's deposit: big enough that most last a few decades of work (a level-3 mine digs 3 a day), seeded by the place. Hills hold more. */
export function newDeposit(realm: Realm, s: Settlement): Deposit {
  const u = unitFor(realm.seed, "eco-ore", s.id);
  const start = Math.round((landOfKind(s.terrain).ore ? 12000 : 6000) * (0.6 + 0.8 * u));
  return { site: s.id, start, ore: start };
}

export const packsOf = (realm: Realm, site: string): Pack[] => [...packsNear(realm, site)];

/** The region of a place (undefined before the ecology's first day, or for a place without land). Read-only. */
export const regionAt = (realm: Realm, site: string): Region | undefined => peekEcology(realm)?.regions[site];

/** How full a stock is (0..1+), 1 where the ecology isn't running. */
export function fullness(realm: Realm, site: string, g: Group): number {
  const r = regionAt(realm, site);
  if (!r || r.cap[g] <= 0) return 1;
  return r.stock[g] / r.cap[g];
}

/** How much game is about, against the land's capacity (deer and small game together): 1 where the ecology isn't running. */
export function gameShare(realm: Realm, site: string): number {
  const r = regionAt(realm, site);
  if (!r) return 1;
  const cap = r.cap.deer + r.cap.small_game;
  return cap > 0 ? (r.stock.deer + r.stock.small_game) / cap : 1;
}

/**
 * How hungry a pack is (0..1): its predators against the prey there is for them. Prey at a quarter of the land's capacity or better feeds
 * them (0); prey near nothing starves them (1). (At a half, the deer round a busy town were short enough in the first days of a world to
 * send packs at the herds everywhere, and the raids emptied hamlets.) Bears live on plants too, so they're never more than half as hungry.
 */
export const HUNGRY_BELOW = knob("ecology.hungry_below", 0.25, [0, 1], "How hungry a pack is (0..1): its predators against the prey there is for them. Prey at a quarter of the land's capacity or better feeds them (0); prey near nothing starves them (1). (At a half, the deer round a busy town were short...");
export function packHunger(realm: Realm, p: Pack): number {
  const g = PACK_GROUP[p.species];
  const r = regionAt(realm, p.near);
  if (!g || !r) return 0;
  if (g === "boar" || g === "foxes") return 0;
  const prey = r.cap.deer > 0 ? r.stock.deer / r.cap.deer : 1;
  const h = Math.max(0, Math.min(1, 1 - prey / HUNGRY_BELOW()));
  return g === "bears" ? h / 2 : h;
}

/** A mine's yield (0..1): full while the ore is more than a fifth of the find, falling to nothing as it runs out. 1 with no deposit kept. */
export function oreYield(realm: Realm, site: string): number {
  const d = peekEcology(realm)?.deposits[site];
  if (!d) return 1;
  if (d.ore <= 0) return 0;
  return Math.min(1, d.ore / (d.start * 0.2));
}

/** A place whose mine is worked out doesn't dig another there. */
export const minedOut = (realm: Realm, site: string): boolean => (peekEcology(realm)?.deposits[site]?.ore ?? 1) <= 0;

/** Timber is short: building costs more (wood bought from away). 1 as usual, up to 1.25. */
export function timberCost(realm: Realm, site: string): number {
  const r = regionAt(realm, site);
  if (!r || r.cap.timber <= 0) return 1;
  const share = r.stock.timber / r.cap.timber;
  return share >= 0.3 ? 1 : 1 + (0.3 - share) / 1.2;
}

/** How far a place's land reaches (tiles): past it the country is wild (no one's catchment), kept as coarse cells. About a day's walk on the road map. */
export const CATCHMENT = knob("ecology.catchment", 1800, [0, 7200], "How far a place's land reaches (tiles): past it the country is wild (no one's catchment), kept as coarse cells. About a day's walk on the road map.", { int: true });
/** A wild region is a block of this many chunks a side (a chunk is 64 tiles). */
export const WILD_CELL = 32;
const wildKey = (cx: number, cy: number): string => `wild:${cx}:${cy}`;
const cellOf = (t: number): number => Math.floor(t / (WILD_CELL * 64));

/**
 * The region a point on the road map (tiles) falls in, by chunk: the place nearest it, if one stands within a day's walk (the Voronoi of
 * places, capped), else the wild cell of chunks it lies in. A pure function of the settlements, so nothing needs saving for it.
 */
export function regionIdAt(realm: Realm, x: number, y: number): string {
  const near = nearestPlace(realm, x, y);
  if (near) {
    const s = realm.settlements[near]!;
    if (Math.hypot(tileOf(s.pos.x) - x, tileOf(s.pos.y) - y) <= CATCHMENT()) return near;
  }
  return wildKey(cellOf(x), cellOf(y));
}

/** The region record at a point, if it has been made (a place's land from the ecology's first day, a wild cell once someone has drawn on it). Read-only. */
export function regionAtPoint(realm: Realm, x: number, y: number): Region | undefined {
  const eco = peekEcology(realm);
  if (!eco) return undefined;
  const id = regionIdAt(realm, x, y);
  return id.startsWith("wild:") ? eco.wild?.[id] : eco.regions[id];
}

/** A wild region: wide country no one hunts, so its stocks start nearer full than a place's, from its terrain. Seeded by its cell. */
export function newWildRegion(realm: Realm, cx: number, cy: number, terrain: Terrain, scale = 1.3): Region {
  const site = wildKey(cx, cy);
  const base = CAPACITY[terrain] ?? CAPACITY.valley;
  const cap = {} as Record<Group, number>;
  const stock = {} as Record<Group, number>;
  for (const g of GROUPS) {
    cap[g] = Math.round(base[g] * scale * 10) / 10;
    stock[g] = Math.round(cap[g] * (0.7 + 0.3 * unitFor(realm.seed, "eco-start", site, g)) * 10) / 10;
  }
  return { site, wild: { terrain, cx, cy }, stock, cap, draws: {} };
}

/** The nearest place to a point on the realm map (a region is a place's catchment). */
export function nearestPlace(realm: Realm, x: number, y: number): string | null {
  let best: string | null = null;
  let d = Infinity;
  for (const s of Object.values(realm.settlements)) {
    if (!hasLand(s)) continue;
    const e = (tileOf(s.pos.x) - x) ** 2 + (tileOf(s.pos.y) - y) ** 2;
    if (e < d || (e === d && best !== null && s.id < best)) {
      d = e;
      best = s.id;
    }
  }
  return best;
}

/**
 * How many of N28's light animals to draw at a point on the road map (tiles), as a share kept (plan decision 6): the stock of the land
 * there against its capacity, so emptied woods look empty. Birds and fish aren't thinned (fish are caught, not drawn). 1 without ecology.
 */
export function abundanceAt(realm: Realm, x: number, y: number, kind: { small?: boolean; class: string }): number {
  const eco = peekEcology(realm);
  if (!eco || kind.class !== "beast") return 1;
  const best = regionAtPoint(realm, x, y);
  if (!best) return 1;
  const g: Group = kind.small ? "small_game" : "deer";
  // Half full looks as N28 drew it before (its abundance is "an ordinary year"); fuller shows a little more of what's drawn, never more groups.
  return best.cap[g] > 0 ? Math.min(1, best.stock[g] / best.cap[g] / 0.5) : 1;
}

/**
 * How thick the woods stand at a point (0.2..1): the timber left in its region against what the land carries. Cleared land shows stumps
 * and fields in the browser's drawing of trees; it never changes what can be walked. 1 where the ecology isn't running or the land holds no wood.
 */
export function treeDensityAt(realm: Realm, x: number, y: number): number {
  const r = regionAtPoint(realm, x, y);
  if (!r || r.cap.timber <= 0) return 1;
  return Math.round(Math.max(0.2, Math.min(1, r.stock.timber / (r.cap.timber * 0.9))) * 100) / 100;
}

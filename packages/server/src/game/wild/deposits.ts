import { landOfKind } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { peekEcology } from "../ecology/model.js";
import type { Find } from "../explore/model.js";
import type { Realm, Settlement, Terrain } from "../realm/types.js";
import { tally } from "../realm/log.js";
import { cellsNear } from "./bands.js";
import { homeCell, type Cell } from "./cells.js";
import { cellsOfRegion } from "./herds.js";
import { note, peekWild, type WildState } from "./state.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Deposits and soil (N79 decisions 16–18): what the land holds under it, cell by cell, and the dirt of the fields.
 *
 * - **Deposits.** Every cell holds deposits by its country: stone and ores in the hills and peaks, clay and sand in valleys and by
 *   rivers, peat in marsh, salt and sand on the coast, coal in the hills, gems in caves, a little gold in the streams. Each has a size,
 *   what is left, a quality, a depth and whether it is known. The shallow stone, clay, sand and peat of a place's own land is known
 *   from the start; the rest is found by prospectors and explorers (N63), and a find is a real deposit in a real cell, with its finder.
 * - **Mines.** A place's mine (N60's `Deposit`) is one of these, known and worked by the place, its ore what is left of it.
 * - **Building.** A place builds from its own cells' stone and clay, which are drawn down by the load; with neither known on its land
 *   it buys them in, and building there costs more (`materialCost`).
 * - **Soil.** Every field (N26G plot) has a fertility, drawn down by each harvest by its crop and rebuilt each year by fallow and the
 *   muck of the place's beasts; tired soil yields less.
 */
export type DepositKind = "stone" | "clay" | "sand" | "peat" | "coal" | "iron" | "copper" | "tin" | "lead" | "silver" | "gold" | "salt" | "gems";

/** The item each deposit gives up (game/items.ts). */
export const DEPOSIT_ITEM: Record<DepositKind, string> = {
  stone: "building stone",
  clay: "clay",
  sand: "sand",
  peat: "peat",
  coal: "coal",
  iron: "iron ore",
  copper: "copper ore",
  tin: "tin ore",
  lead: "lead ore",
  silver: "silver ore",
  gold: "gold ore",
  salt: "salt",
  gems: "rough gem",
};

export const ORES: ReadonlySet<DepositKind> = new Set(["iron", "copper", "tin", "lead", "silver", "gold", "coal"]);

export interface LandDeposit {
  id: string;
  cell: string;
  kind: DepositKind;
  /** Loads when found, and left. */
  size: number;
  left: number;
  /** 0..1: how good it is. */
  quality: number;
  /** 1 at the surface, 3 deep. */
  depth: number;
  known: boolean;
  /** Who found it (a person's id, or `s:<place>` for what a place always knew), and when. */
  finder?: string;
  found?: number;
  /** The place whose mine it is (N60's deposit is its ore). */
  mine?: string;
}

interface LandState {
  deposits: Record<string, LandDeposit>;
  next: number;
  made?: number;
  /** Field fertility by plot id (0..1). */
  soil: Record<string, number>;
}

export function landStateOf(st: WildState): LandState {
  const x = st as WildState & { land?: LandState };
  return (x.land ??= { deposits: {}, next: 0, soil: {} });
}

/** A cell's chance of each deposit, by its country, waters and features: [chance, smallest, largest, depth]. */
type Roll = [number, number, number, number];
const BY_TERRAIN: Record<Terrain, Partial<Record<DepositKind, Roll>>> = {
  hills: { stone: [0.9, 20000, 60000, 1], iron: [0.3, 4000, 12000, 2], copper: [0.15, 3000, 8000, 2], tin: [0.08, 2000, 5000, 2], lead: [0.1, 2000, 6000, 2], coal: [0.15, 5000, 15000, 3], silver: [0.04, 500, 2000, 3], gold: [0.015, 100, 600, 3] },
  valley: { clay: [0.7, 10000, 30000, 1], sand: [0.3, 5000, 20000, 1], stone: [0.25, 15000, 40000, 1] },
  plains: { clay: [0.5, 10000, 30000, 1], stone: [0.3, 15000, 40000, 1], sand: [0.2, 5000, 15000, 1] },
  forest: { clay: [0.3, 8000, 20000, 1], stone: [0.2, 10000, 30000, 1], iron: [0.05, 2000, 6000, 2] },
  marsh: { peat: [0.9, 8000, 20000, 1], clay: [0.4, 8000, 20000, 1], iron: [0.1, 1500, 4000, 1] },
  coast: { salt: [0.6, 5000, 15000, 1], sand: [0.6, 5000, 20000, 1], stone: [0.2, 10000, 30000, 1] },
  desert: { sand: [1, 20000, 60000, 1], salt: [0.45, 5000, 15000, 1], stone: [0.35, 15000, 40000, 1], copper: [0.08, 2000, 6000, 2], gold: [0.02, 100, 500, 2] },
  snow: { stone: [0.3, 10000, 30000, 1], clay: [0.2, 6000, 15000, 1], iron: [0.08, 2000, 7000, 2], peat: [0.2, 4000, 12000, 1] },
  mountain: { stone: [1, 30000, 80000, 1], iron: [0.35, 4000, 14000, 2], copper: [0.15, 3000, 8000, 2], tin: [0.1, 2000, 5000, 2], lead: [0.12, 2000, 6000, 2], silver: [0.07, 500, 2500, 3], gold: [0.03, 100, 600, 3] },
  steppe: { clay: [0.5, 8000, 25000, 1], stone: [0.2, 10000, 30000, 1], salt: [0.2, 3000, 10000, 1] },
  moor: { peat: [0.8, 8000, 20000, 1], stone: [0.6, 15000, 40000, 1], tin: [0.1, 2000, 5000, 2], lead: [0.1, 2000, 6000, 2], iron: [0.1, 1500, 5000, 2] },
  jungle: { clay: [0.6, 10000, 30000, 1], stone: [0.2, 8000, 25000, 1], gold: [0.03, 100, 500, 1] },
  volcanic: { stone: [0.9, 20000, 60000, 1], iron: [0.2, 3000, 9000, 2], copper: [0.25, 3000, 9000, 2], silver: [0.05, 500, 2000, 3], gold: [0.03, 100, 600, 3] },
  badlands: { stone: [0.9, 20000, 60000, 1], clay: [0.4, 8000, 25000, 1], iron: [0.2, 3000, 9000, 2], copper: [0.25, 3000, 9000, 2], silver: [0.05, 500, 2000, 3], coal: [0.1, 4000, 12000, 3] },
  lakeland: { clay: [0.7, 10000, 30000, 1], sand: [0.4, 5000, 20000, 1], peat: [0.4, 5000, 15000, 1] },
};
const BY_FEATURE: Partial<Record<string, Partial<Record<DepositKind, Roll>>>> = {
  peaks: { stone: [1, 30000, 80000, 1], iron: [0.2, 4000, 12000, 2], silver: [0.04, 500, 2000, 3], gold: [0.02, 100, 600, 3] },
  caves: { gems: [0.15, 50, 200, 3], lead: [0.1, 2000, 6000, 2] },
  river: { sand: [0.2, 3000, 10000, 1], clay: [0.2, 5000, 15000, 1], gold: [0.01, 50, 200, 1] },
  stream: { gold: [0.005, 50, 150, 1] },
};
/** Known from the start in a place's own land: what lies at the surface and anyone can dig. */
const PLAIN_SIGHT: ReadonlySet<DepositKind> = new Set(["stone", "clay", "sand", "peat", "salt"]);

function rollCell(realm: Realm, ls: LandState, c: Cell, day: number): void {
  const rolls: Array<[DepositKind, Roll]> = [];
  for (const [k, r] of Object.entries(BY_TERRAIN[c.terrain] ?? {})) rolls.push([k as DepositKind, r!]);
  for (const f of [...c.features, ...c.waters]) for (const [k, r] of Object.entries(BY_FEATURE[f] ?? {})) rolls.push([k as DepositKind, r!]);
  const seen = new Set<DepositKind>();
  for (const [kind, [chance, lo, hi, depth]] of rolls) {
    if (seen.has(kind)) continue;
    const u = (w: string) => unitFor(realm.seed, "deposit", c.id, kind, w);
    if (u("is") >= chance) continue;
    seen.add(kind);
    const size = Math.round(lo + (hi - lo) * u("size"));
    const known = c.owner !== null && depth === 1 && PLAIN_SIGHT.has(kind);
    addDeposit(ls, { cell: c.id, kind, size, left: size, quality: Math.round((0.3 + 0.7 * u("q")) * 100) / 100, depth, known, ...(known ? { finder: `s:${c.owner}`, found: day } : {}) });
  }
}

function addDeposit(ls: LandState, d: Omit<LandDeposit, "id">): LandDeposit {
  const dp = { id: `dp${++ls.next}`, ...d };
  ls.deposits[dp.id] = dp;
  knownIdx.delete(ls);
  return dp;
}

/** Every cell's deposits, once. */
export function makeDeposits(realm: Realm, st: WildState, day: number): void {
  const ls = landStateOf(st);
  for (const c of Object.values(st.cells).sort((a, b) => a.cy - b.cy || a.cx - b.cx)) rollCell(realm, ls, c, day);
  ls.made = day;
}

/** One day of the land's deposits: mines' ore follows N60's deposits, and finds become the deposits they are. */
export function depositsDay(realm: Realm, st: WildState, day: number): void {
  const ls = landStateOf(st);
  if (ls.made === undefined) makeDeposits(realm, st, day);
  const eco = peekEcology(realm);
  if (!eco) return;
  const byMine = new Map<string, LandDeposit>();
  for (const d of Object.values(ls.deposits)) if (d.mine) byMine.set(d.mine, d);
  // A find's deposit: claimed, its surface ore went to the claiming place's mine; settled, it is the new hamlet's mine.
  const finds = (realm.society?.explore as { finds?: Record<string, Find & { deposit?: string }> } | undefined)?.finds ?? {};
  for (const f of Object.values(finds)) {
    const dp = f.deposit ? ls.deposits[f.deposit] : undefined;
    if (!dp) continue;
    if (f.hamlet && !dp.mine && eco.deposits[f.hamlet]) {
      dp.mine = f.hamlet;
      byMine.set(f.hamlet, dp);
    } else if (!dp.mine && f.claimed !== undefined) dp.left = Math.min(dp.left, Math.max(0, f.size));
  }
  for (const [site, d] of Object.entries(eco.deposits).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    let dp = byMine.get(site);
    if (!dp) {
      const s = realm.settlements[site];
      const c = s ? homeCell(st.cells, s.pos) : undefined;
      if (!c) continue;
      dp = addDeposit(ls, { cell: c.id, kind: "iron", size: d.start, left: d.ore, quality: 0.6, depth: 2, known: true, finder: `s:${site}`, found: day, mine: site });
    }
    dp.size = Math.max(dp.size, d.start);
    dp.left = Math.max(0, Math.round(d.ore));
  }
}

/** The kinds of deposit a find of each N63 kind can be. */
const FIND_DEPOSITS: Record<string, DepositKind[]> = { ore: ["iron", "copper", "tin", "lead", "silver", "gold", "coal"], peat: ["peat"], salt: ["salt"] };

/**
 * A find (N63) is a real deposit in a real cell: the biggest unknown one of its kind in the cell it was found in or round it, or, where
 * there is none, a new seam in that cell. It becomes known, with its finder. Returns it (null for finds that are not deposits).
 */
export function revealDeposit(realm: Realm, f: Find, finder: string | undefined, day: number): LandDeposit | null {
  const kinds = FIND_DEPOSITS[f.kind];
  if (!kinds || !config.society.wild) return null;
  const st = peekWild(realm);
  if (!st) return null;
  const ls = landStateOf(st);
  if (ls.made === undefined) return null;
  const c = homeCell(st.cells, f.pos);
  if (!c) return null;
  const near = new Set(cellsNear(st, c, 1).map((x) => x.id));
  let dp = Object.values(ls.deposits)
    .filter((d) => !d.known && near.has(d.cell) && kinds.includes(d.kind))
    .sort((a, b) => (a.cell === c.id ? 0 : 1) - (b.cell === c.id ? 0 : 1) || b.left - a.left || (a.id < b.id ? -1 : 1))[0];
  if (!dp) dp = addDeposit(ls, { cell: c.id, kind: kinds[0]!, size: f.size, left: f.size, quality: 0.5, depth: 2, known: false });
  dp.known = true;
  dp.finder = finder ?? `s:${f.near}`;
  knownIdx.delete(ls);
  dp.found = day;
  note(st, { day, ref: dp.id, kind: dp.kind, n: dp.left, how: `found by ${f.foundBy}`, by: dp.finder });
  tally(realm, "deposits_found");
  return dp;
}

/** The known deposits in a place's land of the given kinds, with something left, biggest first. */
export function knownIn(st: WildState, site: string, kinds: readonly DepositKind[]): LandDeposit[] {
  const byCell = knownByCell(landStateOf(st));
  const out: LandDeposit[] = [];
  for (const c of cellsOfRegion(st, site)) for (const d of byCell.get(c.id) ?? []) if (d.left > 0 && kinds.includes(d.kind)) out.push(d);
  return out.sort((a, b) => b.left - a.left || (a.id < b.id ? -1 : 1));
}

/** The known deposits by cell, kept while none is found or made (`forgetKnown`). Not saved. */
const knownIdx = new WeakMap<LandState, Map<string, LandDeposit[]>>();
function knownByCell(ls: LandState): Map<string, LandDeposit[]> {
  let m = knownIdx.get(ls);
  if (m) return m;
  m = new Map();
  for (const d of Object.values(ls.deposits)) if (d.known) (m.get(d.cell) ?? m.set(d.cell, []).get(d.cell)!).push(d);
  knownIdx.set(ls, m);
  return m;
}
/** A deposit was found, made or changed hands: the next ask builds the index again. */
export const forgetKnown = (st: WildState): void => {
  knownIdx.delete(landStateOf(st));
};

/** Building with stone and clay from the place's own land costs as usual; with neither, they are bought in (up to a sixth more). */
export const MATERIALS_BOUGHT = knob("wild.materials_bought", 1.15, [0, 4.6], "Building with stone and clay from the place's own land costs as usual; with neither, they are bought in (up to a sixth more).");
const BUILD_KINDS: readonly DepositKind[] = ["stone", "clay"];
export function materialCost(realm: Realm, site: string): number {
  if (!config.society.wild) return 1;
  const st = peekWild(realm);
  if (!st || landStateOf(st).made === undefined) return 1;
  return knownIn(st, site, BUILD_KINDS).length > 0 ? 1 : MATERIALS_BOUGHT();
}

/** Copper of building that a load of stone or clay goes into. */
export const COPPER_A_LOAD = knob("wild.copper_a_load", 25, [0, 100], "Copper of building that a load of stone or clay goes into.", { int: true });

/** Low lands that build in stone. */
const STONY: ReadonlySet<string> = new Set(["coast", "moor", "badlands"]);

/** A place builds: the stone (in the hills) or clay (elsewhere) is dug from its own deposits, by the load. Returns loads dug. */
export function digForBuilding(realm: Realm, s: Settlement, cost: number, what: string, day: number): number {
  if (!config.society.wild) return 0;
  const st = peekWild(realm);
  if (!st || landStateOf(st).made === undefined) return 0;
  const order: DepositKind[] = landOfKind(s.terrain).high || STONY.has(s.terrain) ? ["stone", "clay"] : ["clay", "stone"];
  let want = Math.max(1, Math.round(cost / COPPER_A_LOAD()));
  let dug = 0;
  for (const k of order) {
    for (const d of knownIn(st, s.id, [k])) {
      if (want <= 0) break;
      const n = Math.min(want, d.left);
      d.left -= n;
      want -= n;
      dug += n;
      note(st, { day, ref: d.id, kind: d.kind, n, how: `dug for ${what}`, by: s.id });
    }
  }
  if (dug > 0) tally(realm, "deposit_loads", dug);
  return dug;
}

/** Each deposit kind's known and unknown loads left in the realm. */
export function depositCounts(st: WildState): Record<string, { known: number; unknown: number; deposits: number }> {
  const out: Record<string, { known: number; unknown: number; deposits: number }> = {};
  for (const d of Object.values(landStateOf(st).deposits)) {
    const o = (out[d.kind] ??= { known: 0, unknown: 0, deposits: 0 });
    o.deposits++;
    if (d.known) o.known += d.left;
    else o.unknown += d.left;
  }
  return out;
}

// ---- Soil ----

/** A field's fertility to begin with, by the country. */
const SOIL_START: Record<Terrain, number> = { valley: 0.85, plains: 0.75, forest: 0.7, coast: 0.65, marsh: 0.65, hills: 0.6, volcanic: 0.95, lakeland: 0.8, steppe: 0.7, jungle: 0.6, moor: 0.5, mountain: 0.5, snow: 0.55, badlands: 0.45, desert: 0.5 };
/** What a harvest of each crop takes from the soil (beans give back). */
const SOIL_DRAW: Record<string, number> = { wheat: 0.06, rye: 0.04, barley: 0.05, oats: 0.04, beans: -0.03, turnips: 0.03, cabbages: 0.04, flax: 0.06, hay: 0.01, fruit: 0.01 };
/** What a year of fallow, stubble grazing and the beasts' muck gives back. */
export const SOIL_REST = knob("wild.soil_rest", 0.05, [0, 1], "What a year of fallow, stubble grazing and the beasts' muck gives back.");

/** A field's fertility now. */
export function soilOf(realm: Realm, s: Settlement, plot: string): number {
  const st = config.society.wild ? peekWild(realm) : undefined;
  return st ? (landStateOf(st).soil[plot] ?? SOIL_START[s.terrain] ?? 0.7) : (SOIL_START[s.terrain] ?? 0.7);
}

/** What the soil does to a harvest: full on good soil, three-quarters on soil worked to nothing. */
export function soilYield(realm: Realm, s: Settlement, plot: string): number {
  const base = SOIL_START[s.terrain] ?? 0.7;
  return 0.75 + 0.25 * Math.min(1, soilOf(realm, s, plot) / base);
}

/** Muck carted onto a field gives its soil back, up to what the land started with (N105: the place's beasts' dung). */
export function muckSoil(realm: Realm, s: Settlement, plot: string, amount: number): void {
  const st = peekWild(realm);
  if (!st || amount <= 0) return;
  const ls = landStateOf(st);
  const top = SOIL_START[s.terrain] ?? 0.7;
  const now = ls.soil[plot] ?? top;
  if (now >= top) return;
  ls.soil[plot] = Math.round(Math.min(top, now + amount) * 100) / 100;
}

/** A harvest draws the field's soil down by its crop. */
export function drawSoil(realm: Realm, s: Settlement, plot: string, crop: string): void {
  const st = config.society.wild ? peekWild(realm) : undefined;
  if (!st) return;
  const ls = landStateOf(st);
  const now = ls.soil[plot] ?? SOIL_START[s.terrain] ?? 0.7;
  ls.soil[plot] = Math.round(Math.max(0, Math.min(1, now - (SOIL_DRAW[crop] ?? 0.04))) * 100) / 100;
}

/** Each year's turn: fallow (the three-field course) and the muck of the beasts on the stubble give back to every field. */
export function restSoil(realm: Realm, st: WildState): void {
  const ls = landStateOf(st);
  for (const [plot, v] of Object.entries(ls.soil)) {
    const site = plot.split(":")[1] ?? "";
    const s = realm.settlements[site];
    const top = Math.min(1, (s ? (SOIL_START[s.terrain] ?? 0.7) : 0.7) + 0.1);
    ls.soil[plot] = Math.round(Math.min(top, v + SOIL_REST()) * 100) / 100;
  }
}

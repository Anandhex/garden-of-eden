import { config } from "../../config.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { peekEcology, type Group, type Region } from "../ecology/model.js";
import { tally } from "../realm/log.js";
import type { Realm, Terrain } from "../realm/types.js";
import type { Cell } from "./cells.js";
import { cellsOfRegion, dueToday, shareOut } from "./herds.js";
import { note, type WildState } from "./state.js";

/**
 * Stands and patches (N79 decisions 19–21): the woods by species and the herbs by species, named and counted where they grow.
 *
 * A region's timber stock (N60) is held in **stands** (a species of tree, an age, so much wood) across its cells, and its herbs stock in
 * **patches** (a herb, its potency, so many plants). Each day both are counted to the stocks, as the herds are: wood cut by a place's
 * woodcutters comes off its grown and old stands with the place's id, herbs gathered come off patches with the gatherer's (a place, or the
 * player), and growth goes to the young stands and the patches there are. Cut low, a stand starts again as young wood; burned, it comes
 * back as birch. Each year's turn the stands age. Rare herbs (kingsroot, mandrake) grow in a few patches of the realm, in old wood and
 * marsh far from people. A sick place's herb-gatherers strip the patches round it (N61): `ecology/step.ts` gathers more there.
 */
export type TreeKind = "oak" | "pine" | "ash" | "yew" | "willow" | "hazel" | "birch" | "beech" | "alder" | "fir" | "palm" | "acacia" | "teak";
export type Age = "young" | "grown" | "old" | "ancient";
const AGES: readonly Age[] = ["young", "grown", "old", "ancient"];

/** What each tree is cut for (the woodcutters' reasons, for the record). */
export const TREE_USE: Record<TreeKind, string> = {
  oak: "beams and ships",
  pine: "beams and pitch",
  ash: "tool hafts and spears",
  yew: "bows",
  willow: "baskets and hurdles",
  hazel: "hurdles and wattle",
  birch: "fuel and bark",
  beech: "fuel and furniture",
  alder: "piles and charcoal",
  fir: "masts and beams",
  palm: "rafters, mats and dates",
  acacia: "charcoal and tanning",
  teak: "ships and doors",
};

const TREES: Record<Terrain, Partial<Record<TreeKind, number>>> = {
  forest: { oak: 3, beech: 2, ash: 2, birch: 1, hazel: 1, pine: 1, yew: 0.3 },
  hills: { pine: 3, birch: 2, oak: 1, ash: 1, yew: 0.5 },
  valley: { oak: 2, ash: 2, willow: 2, alder: 2, hazel: 1 },
  plains: { oak: 1, ash: 1, hazel: 1, birch: 1 },
  coast: { pine: 2, birch: 1, willow: 1 },
  marsh: { willow: 3, alder: 3, birch: 1 },
  desert: { palm: 3, acacia: 2 },
  snow: { fir: 4, birch: 2, pine: 2 },
  mountain: { fir: 3, pine: 3, birch: 0.5 },
  steppe: { birch: 1, willow: 1, acacia: 0.5 },
  moor: { birch: 2, pine: 1, alder: 0.5, yew: 0.2 },
  jungle: { teak: 4, palm: 2 },
  volcanic: { pine: 2, birch: 1, oak: 1 },
  badlands: { pine: 2, acacia: 1 },
  lakeland: { willow: 3, alder: 3, ash: 1, oak: 1 },
};

/** Herbs, by item (game/items.ts), and where they grow. */
const HERBS: Record<Terrain, Record<string, number>> = {
  forest: { "wild herbs": 3, comfrey: 1, sage: 0.5, elderflower: 1, feverfew: 0.5 },
  hills: { "wild herbs": 2, yarrow: 1.5, sage: 1, feverfew: 0.5 },
  valley: { "wild herbs": 2, comfrey: 1.5, mint: 1, "willow bark": 1, feverfew: 1, yarrow: 1 },
  plains: { "wild herbs": 2, yarrow: 2, feverfew: 1, mint: 0.5 },
  coast: { "wild herbs": 2, sage: 1, yarrow: 1 },
  marsh: { "wild herbs": 1, "willow bark": 2, mint: 2, comfrey: 1 },
  desert: { "wild herbs": 1, sage: 2 },
  snow: { "wild herbs": 2, yarrow: 1, feverfew: 0.3 },
  mountain: { "wild herbs": 2, yarrow: 2, sage: 1, feverfew: 0.5 },
  steppe: { "wild herbs": 2, yarrow: 2, sage: 2 },
  moor: { "wild herbs": 2, yarrow: 1, comfrey: 0.5 },
  jungle: { "wild herbs": 4, mint: 1, feverfew: 1, comfrey: 1 },
  volcanic: { "wild herbs": 2, sage: 1.5, yarrow: 1.5 },
  badlands: { "wild herbs": 1, sage: 3 },
  lakeland: { "wild herbs": 2, mint: 2, "willow bark": 1.5, comfrey: 1 },
};
/** Herbs that grow in a few patches of the realm only, where they grow. */
const RARE: Record<string, { count: number; where: (c: Cell) => boolean }> = {
  kingsroot: { count: 12, where: (c) => c.owner === null && (c.features.includes("oldwood") || c.features.includes("deep")) },
  mandrake: { count: 6, where: (c) => c.owner === null && (c.terrain === "marsh" || c.features.includes("barrow")) },
};

export interface Stand {
  id: string;
  cell: string;
  species: TreeKind;
  age: Age;
  /** Wood standing (N60 timber units), and the most it has held. */
  n: number;
  peak: number;
  /** Who last cut it, and when. */
  cut?: { by: string; day: number };
}

export interface Patch {
  id: string;
  cell: string;
  herb: string;
  /** Plants, and how strong they are (0..1). */
  n: number;
  potency: number;
  picked?: { by: string; day: number };
}

interface PlantState {
  made?: number;
  next: number;
  stands: Record<string, Stand>;
  patches: Record<string, Patch>;
}

export function plantsOf(st: WildState): PlantState {
  const x = st as WildState & { plants?: PlantState };
  return (x.plants ??= { next: 0, stands: {}, patches: {} });
}

const regionOf = (realm: Realm, id: string): Region | undefined => {
  const eco = peekEcology(realm);
  return id.startsWith("wild:") ? eco?.wild?.[id] : eco?.regions[id];
};

/** The stands and patches of each region, made once a load. */
const idx = new WeakMap<PlantState, { stands: Map<string, Stand[]>; patches: Map<string, Patch[]> }>();
function indexOf(st: WildState) {
  const ps = plantsOf(st);
  let ix = idx.get(ps);
  if (ix) return ix;
  ix = { stands: new Map(), patches: new Map() };
  for (const s of Object.values(ps.stands)) {
    const r = st.cells[s.cell]?.region;
    if (r) (ix.stands.get(r) ?? ix.stands.set(r, []).get(r)!).push(s);
  }
  for (const p of Object.values(ps.patches)) {
    const r = st.cells[p.cell]?.region;
    if (r) (ix.patches.get(r) ?? ix.patches.set(r, []).get(r)!).push(p);
  }
  idx.set(ps, ix);
  return ix;
}
export const dropPlantIndex = (st: WildState): void => {
  idx.delete(plantsOf(st));
};
export const standsIn = (st: WildState, region: string): readonly Stand[] => indexOf(st).stands.get(region) ?? [];
export const patchesIn = (st: WildState, region: string): readonly Patch[] => indexOf(st).patches.get(region) ?? [];

const pick = <T>(xs: readonly T[], w: (x: T) => number, rng: Rng): T | undefined => {
  const total = xs.reduce((a, x) => a + w(x), 0);
  if (total <= 0) return undefined;
  let r = rng() * total;
  for (const x of xs) if ((r -= w(x)) < 0) return x;
  return xs[xs.length - 1];
};

function startAge(realm: Realm, c: Cell): Age {
  if (c.features.includes("oldwood")) return "ancient";
  const u = unitFor(realm.seed, "stand-age", c.id);
  if (c.owner) return u < 0.4 ? "young" : u < 0.9 ? "grown" : "old";
  return u < 0.2 ? "grown" : u < 0.8 ? "old" : "ancient";
}

/** The first count: each region's timber shared into stands and its herbs into patches over its cells. */
export function makePlants(realm: Realm, st: WildState, day: number): void {
  const ps = plantsOf(st);
  const regions = new Map<string, Cell[]>();
  for (const c of Object.values(st.cells).sort((a, b) => a.cy - b.cy || a.cx - b.cx)) (regions.get(c.region) ?? regions.set(c.region, []).get(c.region)!).push(c);
  // Rare herbs first: a few cells of the realm hold them.
  const rare = new Map<string, string>();
  for (const [herb, r] of Object.entries(RARE)) {
    const fit = [...st.cells ? Object.values(st.cells) : []].filter(r.where).sort((a, b) => unitFor(realm.seed, "rare-herb", herb, a.id) - unitFor(realm.seed, "rare-herb", herb, b.id));
    for (const c of fit.slice(0, r.count)) if (!rare.has(c.id)) rare.set(c.id, herb);
  }
  for (const [region, cells] of [...regions.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const r = regionOf(realm, region);
    if (!r) continue;
    // Stands: up to three species to a cell, by the country.
    const slots: Array<{ c: Cell; k: TreeKind; w: number }> = [];
    for (const c of cells) {
      const ranked = Object.entries(TREES[c.terrain] ?? {}).map(([k, w]) => ({ k: k as TreeKind, w: w! * (0.5 + unitFor(realm.seed, "stand", c.id, k)) })).sort((a, b) => b.w - a.w).slice(0, 3);
      for (const x of ranked) slots.push({ c, k: x.k, w: x.w * (c.features.includes("oldwood") ? 2 : 1) });
    }
    shareOut(Math.round(r.stock.timber), slots.map((s) => s.w)).forEach((n, i) => {
      if (n <= 0) return;
      const s = slots[i]!;
      const id = `t${++ps.next}`;
      ps.stands[id] = { id, cell: s.c.id, species: s.k, age: startAge(realm, s.c), n, peak: n };
    });
    const hs: Array<{ c: Cell; herb: string; w: number }> = [];
    for (const c of cells) {
      const ranked = Object.entries(HERBS[c.terrain] ?? {}).map(([h, w]) => ({ h, w: w * (0.5 + unitFor(realm.seed, "patch", c.id, h)) })).sort((a, b) => b.w - a.w).slice(0, 2);
      for (const x of ranked) hs.push({ c, herb: x.h, w: x.w });
      const rh = rare.get(c.id);
      if (rh) hs.push({ c, herb: rh, w: 0.3 });
    }
    shareOut(Math.round(r.stock.herbs), hs.map((h) => h.w)).forEach((n, i) => {
      const h = hs[i]!;
      if (n <= 0 && !RARE[h.herb]) return;
      const id = `g${++ps.next}`;
      ps.patches[id] = { id, cell: h.c.id, herb: h.herb, n: Math.max(n, RARE[h.herb] ? 1 : 0), potency: Math.round((0.5 + 0.5 * unitFor(realm.seed, "potency", h.c.id, h.herb)) * 100) / 100 };
    });
  }
  ps.made = day;
  dropPlantIndex(st);
}

/** The biggest owed takes of a region's wood or herbs, as [why, by, amount], biggest first. */
function owedOf(st: WildState, region: string, g: Group): Array<[string, string, number]> {
  const o = st.owed[region]?.[g];
  if (!o) return [];
  return Object.entries(o)
    .filter(([, v]) => v >= 0.5)
    .map(([k, v]) => {
      const [why, by] = k.split("|");
      return [why!, by ?? "", v] as [string, string, number];
    })
    .sort((a, b) => b[2] - a[2] || (a[1] < b[1] ? -1 : 1));
}
function payOwed(st: WildState, region: string, g: Group, why: string, by: string, n: number): void {
  const o = st.owed[region]?.[g];
  const k = `${why}|${by}`;
  if (!o || o[k] === undefined) return;
  o[k] -= n;
  if (o[k]! < 0.05) delete o[k];
}

/** One day: every region's stands and patches counted to its timber and herbs, losses by who took them. */
export function plantsDay(realm: Realm, st: WildState, day: number): void {
  const ps = plantsOf(st);
  if (ps.made === undefined) return makePlants(realm, st, day);
  const ix = indexOf(st);
  const regions = new Set([...ix.stands.keys(), ...ix.patches.keys()]);
  for (const region of [...regions].sort()) {
    const r = regionOf(realm, region);
    if (!r || !dueToday(region, day, !!st.owed[region]?.timber || !!st.owed[region]?.herbs)) continue;
    let rng: Rng | null = null;
    const dice = () => (rng ??= streamFor(realm.seed, "wild-plants", region, day));
    const stands = ix.stands.get(region) ?? [];
    const wood = Math.round(r.stock.timber);
    let have = 0;
    for (const s of stands) have += s.n;
    if (have > wood) cutStands(realm, st, region, stands, have - wood, day, dice());
    else if (have < wood) growStands(realm, st, region, stands, wood - have, day, dice());
    const patches = ix.patches.get(region) ?? [];
    const herbs = Math.round(r.stock.herbs);
    let plants = 0;
    for (const p of patches) plants += p.n;
    if (plants > herbs) pickPatches(st, region, patches, plants - herbs, day, dice());
    else if (plants < herbs) growPatches(patches, herbs - plants, dice());
  }
  if (day % config.daysPerYear === 0) ageStands(realm, ps, day);
}

function cutStands(realm: Realm, st: WildState, region: string, stands: readonly Stand[], n: number, day: number, rng: Rng): void {
  let left = n;
  // Who took it: the biggest takers first, then the land's own (windfall, rot, fire).
  for (const [why, by, amt] of owedOf(st, region, "timber")) {
    if (left <= 0) break;
    let k = Math.min(left, Math.round(amt));
    payOwed(st, region, "timber", why, by, k);
    left -= k;
    while (k > 0) {
      // Woodcutters fell grown and old wood first; fire takes whatever stands.
      const burn = why.includes("burn") || why.includes("fire");
      const s = pick(stands, (x) => (x.n > 0 ? x.n * (burn || x.age !== "young" ? 1 : 0.1) : 0), rng);
      if (!s) return;
      const d = Math.min(k, s.n);
      s.n -= d;
      k -= d;
      if (by) s.cut = { by, day };
      afterCut(realm, st, s, burn, by, day);
    }
  }
  while (left > 0) {
    const s = pick(stands, (x) => x.n, rng);
    if (!s) return;
    const d = Math.min(left, s.n, Math.max(1, Math.round(s.n * 0.1)));
    s.n -= d;
    left -= d;
    afterCut(realm, st, s, false, "", day);
  }
}

/** A stand cut to under a quarter of what it was starts again as young wood (birch first after a fire). */
function afterCut(realm: Realm, st: WildState, s: Stand, burned: boolean, by: string, day: number): void {
  if (s.age === "young" || s.n >= s.peak * 0.25) return;
  const was = `${s.age} ${s.species}`;
  s.age = "young";
  if (burned) s.species = "birch";
  s.peak = Math.max(1, s.n);
  note(st, { day, ref: s.id, kind: s.species, n: s.n, how: burned ? `the ${was} burned; birch is coming up` : `the ${was} was felled${by ? "" : " (windfall)"}`, ...(by ? { by } : {}) });
  tally(realm, burned ? "wild_stands_burned" : "wild_stands_felled");
}

function growStands(realm: Realm, st: WildState, region: string, stands: readonly Stand[], n: number, day: number, rng: Rng): void {
  const ps = plantsOf(st);
  if (stands.length === 0) {
    const c = cellsOfRegion(st, region)[0];
    if (!c) return;
    const k = (Object.keys(TREES[c.terrain] ?? { birch: 1 })[0] ?? "birch") as TreeKind;
    const id = `t${++ps.next}`;
    ps.stands[id] = { id, cell: c.id, species: k, age: "young", n, peak: n };
    dropPlantIndex(st);
    note(st, { day, ref: id, kind: k, n, how: "young wood came up" });
    return;
  }
  // Young wood puts on the most; a few loads a day to each, weighted.
  let left = n;
  while (left > 0) {
    const s = pick(stands, (x) => (x.age === "young" ? 3 : x.age === "grown" ? 2 : 1) * Math.max(1, x.n), rng)!;
    const d = Math.max(1, Math.min(left, Math.round(left / 3)));
    s.n += d;
    s.peak = Math.max(s.peak, s.n);
    left -= d;
  }
  void realm;
}

function pickPatches(st: WildState, region: string, patches: readonly Patch[], n: number, day: number, rng: Rng): void {
  let left = n;
  for (const [why, by, amt] of owedOf(st, region, "herbs")) {
    if (left <= 0) break;
    let k = Math.min(left, Math.round(amt));
    payOwed(st, region, "herbs", why, by, k);
    left -= k;
    while (k > 0) {
      // Gatherers go for the common herbs and the strong patches; the rare ones only when there's nothing else.
      const p = pick(patches, (x) => (x.n > 0 ? x.n * x.potency * (RARE[x.herb] ? 0.2 : 1) : 0), rng);
      if (!p) return;
      const d = Math.min(k, p.n);
      p.n -= d;
      k -= d;
      if (by) p.picked = { by, day };
      if (p.n === 0 && RARE[p.herb]) note(st, { day, ref: p.id, kind: p.herb, n: 0, how: `the last of the ${p.herb} was taken`, ...(by ? { by } : {}) });
    }
  }
  while (left > 0) {
    const p = pick(patches, (x) => x.n, rng);
    if (!p) return;
    const d = Math.min(left, p.n, Math.max(1, Math.round(p.n * 0.1)));
    p.n -= d;
    left -= d;
  }
}

function growPatches(patches: readonly Patch[], n: number, rng: Rng): void {
  if (patches.length === 0) return;
  let left = n;
  while (left > 0) {
    const p = pick(patches, (x) => Math.max(1, x.n) * (RARE[x.herb] ? 0.2 : 1), rng)!;
    const d = Math.max(1, Math.min(left, Math.round(left / 3)));
    p.n += d;
    left -= d;
  }
}

/** Each year's turn the stands grow older: young to grown in some ten years, grown to old in fifty, old to ancient in a hundred and more. */
function ageStands(realm: Realm, ps: PlantState, day: number): void {
  for (const s of Object.values(ps.stands).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const i = AGES.indexOf(s.age);
    const chance = [0.1, 0.02, 0.008, 0][i] ?? 0;
    if (chance > 0 && unitFor(realm.seed, "stand-ages", s.id, day) < chance) s.age = AGES[i + 1]!;
  }
}

/** Every species's wood and every herb's plants in the realm. */
export function plantCounts(st: WildState): { trees: Record<string, number>; herbs: Record<string, number>; stands: number; patches: number } {
  const ps = plantsOf(st);
  const trees: Record<string, number> = {};
  const herbs: Record<string, number> = {};
  for (const s of Object.values(ps.stands)) trees[s.species] = (trees[s.species] ?? 0) + s.n;
  for (const p of Object.values(ps.patches)) herbs[p.herb] = (herbs[p.herb] ?? 0) + p.n;
  return { trees, herbs, stands: Object.keys(ps.stands).length, patches: Object.keys(ps.patches).length };
}

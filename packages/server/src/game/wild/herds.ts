import { streamFor, unitFor, type Rng } from "../dice.js";
import { newWildRegion, peekEcology, type Group, type Region } from "../ecology/model.js";
import { takeNotes, type TakeNote } from "../ecology/step.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { neighbours, type Cell } from "./cells.js";
import { fitOf } from "./fit.js";
import { kindsList, type WildKind } from "./roster.js";
import { nextId, note, type Herd, type Water, type WildEvent, type WildState } from "./state.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Herds and waters (N79 decisions 2 and 9). N60 keeps each region's stocks as numbers and steps them by its tuned equations;
 * here those numbers are shared out into **named herds** (red deer, roe, elk, aurochs, wild goats, boar, hares, rabbits,
 * partridge and pheasant coveys, foxes) in the region's cells, and its fish into **waters** (rivers, brooks, lakes, marsh pools,
 * the coast) by kind. Each day the herds are counted to their stock: a rise is young born into the herds that are there, a fall
 * is head lost, each to a cause with a name: what people, packs and the player took (N60's takes, with who took them), wolves,
 * foxes and bears eating, the winter, old age. A herd grown too big splits into the next cell of its land; one too small joins
 * another of its kind; one at nothing is gone. So the numbers stay N60's, and who they are and who took them is known.
 *
 * Wild cells (no place's land) get their own N60 wild region on the first day, at WILD_CELL_CAP of a place's land (a cell is
 * smaller than a place's catchment), and N60 steps them with the places'.
 */
export const HERD_GROUPS = ["deer", "small_game", "boar", "foxes"] as const satisfies readonly Group[];
/** A wild cell carries this share of what a place's land of its terrain does (a cell is about two fifths of a catchment). */
export const WILD_CELL_CAP = knob("wild.wild_cell_cap", 0.6, [0, 1], "A wild cell carries this share of what a place's land of its terrain does (a cell is about two fifths of a catchment).");
/** Herds of a kind in one cell, at most, when they are first counted. */
const HERDS_PER_CELL = knob("wild.herds_per_cell", 2, [0, 8], "Herds of a kind in one cell, at most, when they are first counted.", { int: true });
/** How much of the water's fish each kind of water holds. */
const WATER_WEIGHT: Record<Water["kind"], number> = { river: 1.5, stream: 0.6, lake: 1.2, marsh: 0.8, coast: 3 };
/** Owed takes kept at most this many head (older ones fade into the herds' ordinary losses). */
const OWED_MAX = knob("wild.owed_max", 3, [0, 12], "Owed takes kept at most this many head (older ones fade into the herds' ordinary losses).", { int: true });

const regionOf = (realm: Realm, id: string): Region | undefined => {
  const eco = peekEcology(realm);
  if (!eco) return undefined;
  return id.startsWith("wild:") ? eco.wild?.[id] : eco.regions[id];
};

/** The records of each region, made once a load and kept in step as herds come and go. */
interface Index {
  cells: Map<string, Cell[]>;
  herds: Map<string, Herd[]>;
  waters: Map<string, Water[]>;
}
const indexes = new WeakMap<WildState, Index>();
const hk = (region: string, g: string) => `${region}|${g}`;

function indexOf(st: WildState): Index {
  let ix = indexes.get(st);
  if (ix) return ix;
  ix = { cells: new Map(), herds: new Map(), waters: new Map() };
  for (const c of Object.values(st.cells)) (ix.cells.get(c.region) ?? ix.cells.set(c.region, []).get(c.region)!).push(c);
  const kinds = rosterById();
  for (const h of Object.values(st.herds)) {
    const g = kinds.get(h.kind)?.stock;
    const c = st.cells[h.cell];
    if (g && c) (ix.herds.get(hk(c.region, g)) ?? ix.herds.set(hk(c.region, g), []).get(hk(c.region, g))!).push(h);
  }
  for (const w of Object.values(st.waters)) {
    const c = st.cells[w.cell];
    if (c) (ix.waters.get(c.region) ?? ix.waters.set(c.region, []).get(c.region)!).push(w);
  }
  indexes.set(st, ix);
  return ix;
}

/** Forget the index (after cells change hands). */
export const dropIndex = (st: WildState): boolean => indexes.delete(st);

let byId: Map<string, WildKind> | null = null;
function rosterById(): Map<string, WildKind> {
  return (byId ??= new Map(kindsList().map((k) => [k.id, k])));
}
const herdKinds = (g: Group): WildKind[] => kindsList().filter((k) => k.tracked === "herd" && k.stock === g);
const fishKinds = (): WildKind[] => kindsList().filter((k) => k.tracked === "water");

/** The herds of a region and group (read-only use). */
export const herdsIn = (st: WildState, region: string, g: Group): readonly Herd[] => indexOf(st).herds.get(hk(region, g)) ?? [];
export const watersIn = (st: WildState, region: string): readonly Water[] => indexOf(st).waters.get(region) ?? [];
export const cellsOfRegion = (st: WildState, region: string): readonly Cell[] => indexOf(st).cells.get(region) ?? [];
export const fishIn = (w: Water): number => Object.values(w.fish).reduce((a, n) => a + n, 0);

function addHerd(st: WildState, h: Herd, g: Group, region: string): void {
  st.herds[h.id] = h;
  const ix = indexOf(st);
  (ix.herds.get(hk(region, g)) ?? ix.herds.set(hk(region, g), []).get(hk(region, g))!).push(h);
}

function removeHerd(st: WildState, h: Herd, g: Group, region: string): void {
  delete st.herds[h.id];
  const list = indexOf(st).herds.get(hk(region, g));
  if (list) list.splice(list.indexOf(h), 1);
}

/** Split `total` among weights by largest remainder (whole numbers, summing to total). */
export function shareOut(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, w) => a + w, 0);
  if (total <= 0 || sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, n) => a + n, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) out[order[i]![1]]! += 1;
  return out;
}

/** The wild cells' N60 regions, made where missing (nature only, at a cell's share of a place's land). */
export function ensureWildRegions(realm: Realm, st: WildState): void {
  const eco = peekEcology(realm);
  if (!eco) return;
  const wild = (eco.wild ??= {});
  for (const c of Object.values(st.cells)) {
    if (!c.region.startsWith("wild:") || wild[c.region]) continue;
    const r = newWildRegion(realm, c.cx, c.cy, c.terrain, WILD_CELL_CAP());
    // Land no one hunts has settled near the model's balance (prey near half the land's capacity, predators near their carrying
    // number), so its first years don't swing from a glut of deer to a crash.
    for (const g of ["deer", "boar", "small_game"] as const) r.stock[g] = Math.round(r.cap[g] * (0.45 + 0.15 * unitFor(realm.seed, "wild-start", c.region, g)) * 10) / 10;
    for (const g of ["wolves", "foxes", "bears"] as const) r.stock[g] = Math.round(r.cap[g] * (0.75 + 0.2 * unitFor(realm.seed, "wild-start", c.region, g)) * 10) / 10;
    wild[c.region] = r;
  }
}

/** The first count: every region's stocks shared out into herds and waters across its cells. */
export function makeHerds(realm: Realm, st: WildState, day: number): void {
  for (const [region, cells] of [...indexOf(st).cells.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const r = regionOf(realm, region);
    if (!r) continue;
    for (const g of HERD_GROUPS) {
      const slots: Array<{ k: WildKind; c: Cell; w: number }> = [];
      for (const k of herdKinds(g)) for (const c of cells) {
        const f = fitOf(k, c);
        if (f > 0) slots.push({ k, c, w: k.perCell * f * (k.size[0] + k.size[1]) / 2 });
      }
      const shares = shareOut(Math.round(r.stock[g]), slots.map((s) => s.w));
      slots.forEach((s, i) => {
        const a = shares[i]!;
        if (a <= 0) return;
        const nh = Math.max(1, Math.min(HERDS_PER_CELL(), Math.round(a / s.k.size[1])));
        const each = shareOut(a, Array.from({ length: nh }, () => 1));
        for (const n of each) if (n > 0) addHerd(st, { id: nextId(st, "h"), kind: s.k.id, cell: s.c.id, n }, g, region);
      });
    }
    makeWaters(st, region, cells, Math.round(r.stock.fish));
  }
  st.herdsMade = day;
}

export function makeWaters(st: WildState, region: string, cells: readonly Cell[], fish: number): void {
  const ws: Water[] = [];
  for (const c of cells) for (const kind of c.waters) ws.push({ id: nextId(st, "w"), kind, cell: c.id, fish: {} });
  const slots: Array<{ w: Water; k: WildKind; wt: number }> = [];
  for (const w of ws) {
    const c = st.cells[w.cell]!;
    for (const k of fishKinds()) if (k.waters!.includes(w.kind)) {
      const t = k.terrains[c.terrain] ?? 0;
      if (t > 0) slots.push({ w, k, wt: WATER_WEIGHT[w.kind] * k.perCell * t });
    }
  }
  const shares = shareOut(fish, slots.map((s) => s.wt));
  slots.forEach((s, i) => {
    if (shares[i]! > 0) s.w.fish[s.k.id] = (s.w.fish[s.k.id] ?? 0) + shares[i]!;
  });
  const ix = indexOf(st);
  for (const w of ws) {
    st.waters[w.id] = w;
    (ix.waters.get(region) ?? ix.waters.set(region, []).get(region)!).push(w);
  }
}

/** What takes the region's head when no person, pack or player is owed them: who eats this group, or the season. */
function naturalCause(realm: Realm, st: WildState, region: string, r: Region, g: Group, day: number, rng: Rng): { how: string; by?: string } {
  if ((g === "deer" || g === "boar") && r.stock.wolves >= 1 && rng() < 0.6) {
    const pack = packsFor(realm, st, region, "wolf", rng);
    if (pack) return { how: "taken by wolves", by: pack };
  }
  if (g === "small_game" && r.stock.foxes >= 1 && rng() < 0.5) {
    const fox = herdsIn(st, region, "foxes");
    if (fox.length > 0) return { how: "taken by foxes", by: fox[Math.floor(rng() * fox.length)]!.id };
  }
  if (g === "deer" && r.stock.bears >= 1 && rng() < 0.15) {
    const pack = packsFor(realm, st, region, "bear", rng);
    if (pack) return { how: "taken by a bear", by: pack };
  }
  return seasonOf(day) === "winter" ? { how: "the winter" } : { how: rng() < 0.5 ? "old age" : "sickness and mischance" };
}

/** The day's packs by region and species (a place's packs by the place they live by, a band by its cell's region). */
let packIndex: Map<string, string[]> = new Map();
function indexPacks(realm: Realm, st: WildState): void {
  packIndex = new Map();
  for (const p of Object.values(realm.packs).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (p.count <= 0) continue;
    const region = p.cell !== undefined ? st.cells[p.cell]?.region : p.near;
    if (!region) continue;
    const k = `${region}|${p.species}`;
    (packIndex.get(k) ?? packIndex.set(k, []).get(k)!).push(p.id);
  }
}

/** A pack of a species living on a region's land. */
function packsFor(_realm: Realm, _st: WildState, region: string, species: string, rng: Rng): string | undefined {
  const ps = packIndex.get(`${region}|${species}`);
  return ps && ps.length > 0 ? ps[Math.floor(rng() * ps.length)] : undefined;
}

/** Collect today's takes into what is owed by cause, faded and capped. */
function owe(st: WildState, region: string, notes: readonly TakeNote[]): void {
  const mine = st.owed[region];
  if (mine) {
    for (const g of Object.keys(mine)) {
      const o = mine[g]!;
      for (const c of Object.keys(o)) {
        o[c] = Math.round(o[c]! * 0.95 * 1000) / 1000;
        if (o[c]! < 0.05) delete o[c];
      }
      if (Object.keys(o).length === 0) delete mine[g];
    }
    if (Object.keys(mine).length === 0) delete st.owed[region];
  }
  for (const t of notes) {
    const o = ((st.owed[region] ??= {})[t.g] ??= {});
    const key = `${t.why}|${t.by ?? ""}`;
    // Wood and herbs are taken by the load every day: their stands and patches keep a bigger tally (wild/plants.ts).
    o[key] = Math.min(t.g === "timber" || t.g === "herbs" ? OWED_MAX() * 100 : OWED_MAX(), Math.round(((o[key] ?? 0) + t.n) * 1000) / 1000);
  }
}

/** The cause a lost head goes to: the biggest owed take if it is half a head or more, else nature. */
function causeOfLoss(realm: Realm, st: WildState, region: string, r: Region, g: Group, day: number, rng: Rng): { how: string; by?: string } {
  const o = st.owed[region]?.[g];
  if (o) {
    let best: string | undefined;
    for (const [k, v] of Object.entries(o)) if (v >= 0.5 && (best === undefined || v > o[best]!)) best = k;
    if (best) {
      o[best]! -= 1;
      if (o[best]! <= 0.05) delete o[best];
      const [why, by] = best.split("|");
      return { how: why!, ...(by ? { by } : {}) };
    }
  }
  return naturalCause(realm, st, region, r, g, day, rng);
}

const pickWeighted = <T>(xs: readonly T[], w: (x: T) => number, rng: Rng): T | undefined => {
  const total = xs.reduce((a, x) => a + w(x), 0);
  if (total <= 0) return undefined;
  let r = rng() * total;
  for (const x of xs) if ((r -= w(x)) < 0) return x;
  return xs[xs.length - 1];
};

/**
 * A take with a taker: a band's kill is counted on the band (its `kills`, with the herd it came from as `lastKill`), as hundreds a day would
 * crowd out the wild's log; the others go in the log.
 */
function noteTake(realm: Realm, st: WildState, e: WildEvent): void {
  const p = e.by?.startsWith("band_") ? realm.packs[e.by] : undefined;
  if (p) {
    p.kills = (p.kills ?? 0) + 1;
    p.lastKill = e.ref;
    return;
  }
  note(st, e);
}

/** The first day: what was taken before the herds were counted is in their count already. */
export function clearNotes(realm: Realm, st: WildState): void {
  for (const region of indexOf(st).cells.keys()) {
    const r = regionOf(realm, region);
    if (r) takeNotes.delete(r);
  }
}

/**
 * The far wild is counted a week at a time (N79 decision 22): a wild region nobody took from today is stepped on its own day of the
 * week (by a hash of its id), so its herds, stands and bands catch up with its stocks then; a place's land, and wild land someone took
 * from, is stepped every day.
 */
export const WILD_EVERY = knob("wild.wild_every", 7, [0, 28], "The far wild is counted a week at a time (N79 decision 22): a wild region nobody took from today is stepped on its own day of the week (by a hash of its id), so its herds, stands and bands catch up with its stocks then; a place's land,...", { int: true });
const offsets = new Map<string, number>();
export function dueToday(region: string, day: number, busy: boolean): boolean {
  if (busy || !region.startsWith("wild:")) return true;
  let o = offsets.get(region);
  if (o === undefined) {
    o = 0;
    for (let i = 0; i < region.length; i++) o = (o * 31 + region.charCodeAt(i)) % 9973;
    offsets.set(region, o);
  }
  return (o + day) % WILD_EVERY() === 0;
}

/** One day: every region's herds and waters counted to its stocks, with every loss given its cause. */
export function herdsDay(realm: Realm, st: WildState, day: number): void {
  const ix = indexOf(st);
  indexPacks(realm, st);
  for (const region of [...ix.cells.keys()].sort()) {
    const r = regionOf(realm, region);
    if (!r) continue;
    const notes = takeNotes.get(r) ?? [];
    if (!dueToday(region, day, notes.length > 0)) continue;
    takeNotes.delete(r);
    owe(st, region, notes);
    let rng: Rng | null = null;
    const dice = () => (rng ??= streamFor(realm.seed, "wild-herds", region, day));
    for (const g of HERD_GROUPS) {
      // What someone took (a person, a band, the player) comes off the herds first, by name, even where the land grew more than
      // was taken since the herds were last counted (the far wild is counted a week at a time).
      const taken = Math.floor(Object.entries(st.owed[region]?.[g] ?? {}).reduce((a, [k, v]) => a + (k.endsWith("|") ? 0 : v), 0));
      if (taken > 0) lose(realm, st, region, r, g, taken, day, dice());
      const herds = ix.herds.get(hk(region, g)) ?? [];
      const target = Math.round(r.stock[g]);
      let have = 0;
      for (const h of herds) have += h.n;
      if (have === target) continue;
      if (have > target) lose(realm, st, region, r, g, have - target, day, dice());
      else gain(st, region, g, target - have, day, dice());
    }
    countFish(realm, st, region, r, day, dice);
  }
}

function lose(realm: Realm, st: WildState, region: string, r: Region, g: Group, n: number, day: number, rng: Rng): void {
  for (let i = 0; i < n; i++) {
    const herds = herdsIn(st, region, g);
    const h = pickWeighted(herds, (x) => x.n, rng);
    if (!h) return;
    const why = causeOfLoss(realm, st, region, r, g, day, rng);
    h.n -= 1;
    tally(realm, "wild_herd_losses");
    if (why.by) noteTake(realm, st, { day, ref: h.id, kind: h.kind, n: -1, how: why.how, by: why.by });
    if (h.n <= 0) {
      removeHerd(st, h, g, region);
      note(st, { day, ref: h.id, kind: h.kind, n: 0, how: `gone (${why.how})`, ...(why.by ? { by: why.by } : {}) });
      tally(realm, "wild_herds_gone");
    }
  }
  mergeSmall(st, region, g, day);
}

function gain(st: WildState, region: string, g: Group, n: number, day: number, rng: Rng): void {
  const kinds = rosterById();
  for (let i = 0; i < n; i++) {
    const herds = herdsIn(st, region, g);
    let h = pickWeighted(herds, (x) => x.n, rng);
    if (!h) {
      // None of this group left on the land: a herd comes in from the wild nearby, of the kind that suits it best.
      h = newHerdIn(st, region, g, day, rng, "came in from the wild");
      if (!h) return;
      continue;
    }
    h.n += 1;
    const k = kinds.get(h.kind)!;
    if (h.n > k.size[1] * 2) split(st, region, g, h, k, day, rng);
  }
}

function newHerdIn(st: WildState, region: string, g: Group, day: number, rng: Rng, how: string): Herd | undefined {
  const slots: Array<{ k: WildKind; c: Cell; w: number }> = [];
  for (const k of herdKinds(g)) for (const c of cellsOfRegion(st, region)) {
    const f = fitOf(k, c);
    if (f > 0) slots.push({ k, c, w: k.perCell * f });
  }
  const s = pickWeighted(slots, (x) => x.w, rng);
  if (!s) return undefined;
  const h: Herd = { id: nextId(st, "h"), kind: s.k.id, cell: s.c.id, n: 1 };
  addHerd(st, h, g, region);
  note(st, { day, ref: h.id, kind: h.kind, n: 1, how });
  return h;
}

/** A herd past twice its size splits: the young half goes to the cell of its land that suits it best and holds fewest of its kind. */
function split(st: WildState, region: string, g: Group, h: Herd, k: WildKind, day: number, rng: Rng): void {
  const here = st.cells[h.cell]!;
  const options = [here, ...neighbours(st.cells, here).filter((c) => c.region === region)].filter((c) => fitOf(k, c) > 0);
  const count = (c: Cell) => herdsIn(st, region, g).filter((x) => x.kind === k.id && x.cell === c.id).length;
  const to = options.sort((a, b) => count(a) - count(b) || fitOf(k, b) - fitOf(k, a) || (rng() < 0.5 ? -1 : 1))[0] ?? here;
  const half = Math.floor(h.n / 2);
  h.n -= half;
  const young: Herd = { id: nextId(st, "h"), kind: h.kind, cell: to.id, n: half };
  addHerd(st, young, g, region);
  note(st, { day, ref: young.id, kind: h.kind, n: half, how: `split from ${h.id}` });
}

/** A herd below its least joins another of its kind in the same cell. */
function mergeSmall(st: WildState, region: string, g: Group, day: number): void {
  const kinds = rosterById();
  for (const h of [...herdsIn(st, region, g)]) {
    const k = kinds.get(h.kind)!;
    if (h.n >= k.size[0] || !st.herds[h.id]) continue;
    const other = herdsIn(st, region, g).find((x) => x !== h && x.kind === h.kind && x.cell === h.cell);
    if (!other) continue;
    other.n += h.n;
    removeHerd(st, h, g, region);
    note(st, { day, ref: h.id, kind: h.kind, n: 0, how: `joined ${other.id}` });
  }
}

/** The fish of a region counted to its stock: losses to whoever fished (or nature), births to the waters that hold that kind. */
function countFish(realm: Realm, st: WildState, region: string, r: Region, day: number, dice: () => Rng): void {
  const ws = watersIn(st, region);
  if (ws.length === 0) return;
  const target = Math.round(r.stock.fish);
  let have = 0;
  for (const w of ws) have += fishIn(w);
  if (have === target) return;
  const rng = dice();
  const slots: Array<{ w: Water; k: string }> = [];
  for (const w of ws) for (const k of Object.keys(w.fish).sort()) slots.push({ w, k });
  if (have > target) {
    for (let i = have - target; i > 0; i--) {
      const s = pickWeighted(slots, (x) => x.w.fish[x.k] ?? 0, rng);
      if (!s) return;
      const why = causeOfLoss(realm, st, region, r, "fish", day, rng);
      s.w.fish[s.k]! -= 1;
      if (why.by) noteTake(realm, st, { day, ref: s.w.id, kind: s.k, n: -1, how: why.how, by: why.by });
      if (s.w.fish[s.k]! <= 0) delete s.w.fish[s.k];
    }
    return;
  }
  // Spawning: into the waters that hold each kind, or (an emptied water) back in from the waters round it.
  const live = slots.filter((s) => (s.w.fish[s.k] ?? 0) > 0);
  for (let i = target - have; i > 0; i--) {
    const s = pickWeighted(live.length > 0 ? live : slots, (x) => (x.w.fish[x.k] ?? 0) + 1, rng) ?? refill(st, ws, rng);
    if (!s) return;
    s.w.fish[s.k] = (s.w.fish[s.k] ?? 0) + 1;
  }
}

/** An emptied region's waters get the kind that suits the first of them back. */
function refill(st: WildState, ws: readonly Water[], rng: Rng): { w: Water; k: string } | undefined {
  const w = ws[Math.floor(rng() * ws.length)]!;
  const c = st.cells[w.cell]!;
  const k = fishKinds().find((x) => x.waters!.includes(w.kind) && (x.terrains[c.terrain] ?? 0) > 0);
  return k ? { w, k: k.id } : undefined;
}

/** Totals of each kind in the realm's herds and waters (head of game, fish). */
export function wildCounts(st: WildState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of Object.values(st.herds)) out[h.kind] = (out[h.kind] ?? 0) + h.n;
  for (const w of Object.values(st.waters)) for (const [k, n] of Object.entries(w.fish)) out[k] = (out[k] ?? 0) + n;
  return out;
}

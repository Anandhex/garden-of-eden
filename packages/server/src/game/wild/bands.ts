import { lapse } from "../realm/ledger.js";
import { knob } from "../../catalog/tuning.js";
import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { peekEcology, type Region } from "../ecology/model.js";
import { takeNotes } from "../ecology/step.js";
import { bear, lose } from "../realm/beasts.js";
import { realmNews, tally } from "../realm/log.js";
import type { Pack, Realm, Settlement } from "../realm/types.js";
import { seasonDays, seasonOf } from "../weather.js";
import { speciesOf } from "../../world/species.js";
import { cellKey, homeCell, neighbours, type Cell } from "./cells.js";
import { fitOf } from "./fit.js";
import { dueToday } from "./herds.js";
import { kindsList, kindOf, type WildKind } from "./roster.js";
import { note, type WildState } from "./state.js";
import { forgetPacks } from "../realm/packIndex.js";

/**
 * Bands (N79 decisions 2, 4–6 and 10–12): everything in the wild that hunts or raids lives in a band of beast rows with ids, kept as a
 * realm pack with a `cell` (so N26F's rows, names, kills and wounds work for them as for the packs by the places): wolf packs and
 * bears of the deep wild (their numbers N60's wolf and bear stocks of the wild cells), lynxes, giant spiders, great serpents, the
 * warbands of the peoples (goblins with a shaman and a hobgoblin chief, kobold clutches, orc and hobgoblin war parties, gnoll packs),
 * the undead (skeleton hosts and ghoul packs that rise from barrows, battlefields and a necromancer's rites, and crumble when nothing
 * feeds them), and the few mystical creatures (unicorns, griffons, wyverns, basilisks, wisps, kelpies, black dogs, dryads).
 *
 * Each day: the wild cells' wolves and bears are counted to their stocks; the other bands breed in season (or are joined from their
 * home), die of age, split when too many, and the bands at nothing are let go after a season. Each season: a people's homes and dens
 * send out new warbands where few are left, a band that has held a cell a year may dig a den there, and the undead rise where a source
 * still feeds them.
 */
const STOCK_BANDS: Record<string, "wolves" | "bears"> = { wolf: "wolves", bear: "bears" };
/** How far (cells) a people's warbands range from the home that sent them. */
export const SOURCE_REACH = knob("wild.source_reach", 8, [0, 32], "How far (cells) a people's warbands range from the home that sent them.", { int: true });
/** Warbands a home keeps out at most. */
export const BANDS_PER_HOME = knob("wild.bands_per_home", 5, [0, 20], "Warbands a home keeps out at most.", { int: true });
/** Dens a people may dig in the wild (homes of its bands beyond its settlements). */
export const DENS_PER_PEOPLE = knob("wild.dens_per_people", 10, [0, 40], "Dens a people may dig in the wild (homes of its bands beyond its settlements).", { int: true });
/** Dens each such people has in the wild when the bands are first placed. */
export const START_DENS = knob("wild.start_dens", 3, [0, 12], "Dens each such people has in the wild when the bands are first placed.", { int: true });
/** Breeding: a band in season adds one young about this often a day per pair. */
const BREED_DAILY = knob("wild.breed_daily", 0.012, [0, 1], "Breeding: a band in season adds one young about this often a day per pair.");
/** A band's young or joiners stop at this many times its largest size; past twice it, it splits. */
const CAP_TIMES = knob("wild.cap_times", 1.5, [0, 6], "A band's young or joiners stop at this many times its largest size; past twice it, it splits.");
/** Undead with nothing feeding them crumble: this share of a host a season. */
export const CRUMBLE_SEASON = knob("wild.crumble_season", 0.25, [0, 1], "Undead with nothing feeding them crumble: this share of a host a season.");
/** Bands at nothing are let go after this many days. */
const LET_GO = knob("wild.let_go", 24, [0, 96], "Bands at nothing are let go after this many days.", { int: true });

export interface Den {
  people: string;
  cell: string;
  since: number;
  /** The band that dug it. */
  band: string;
}

/** The wild's extra records for bands: dens, and when the bands were first placed. */
export interface BandsState {
  made?: number;
  dens: Record<string, Den>;
  next: number;
}

export function bandsOf(st: WildState): BandsState {
  const x = st as WildState & { bands?: BandsState };
  return (x.bands ??= { dens: {}, next: 0 });
}

export const STOCK_KINDS: ReadonlySet<string> = new Set(["wolf", "bear"]);
export const isBand = (p: Pack): boolean => p.cell !== undefined;
export const bandsList = (realm: Realm): Pack[] => Object.values(realm.packs).filter(isBand);

const regionOf = (realm: Realm, id: string): Region | undefined => (id.startsWith("wild:") ? peekEcology(realm)?.wild?.[id] : peekEcology(realm)?.regions[id]);

export function newBand(realm: Realm, st: WildState, k: WildKind, c: Cell, count: number, day: number, extra: Partial<Pack> = {}): Pack {
  const b = bandsOf(st);
  const id = `band_${k.id}_${++b.next}`;
  const cap = Math.max(count, Math.round(k.size[1] * CAP_TIMES()));
  const p: Pack = { id, species: k.species!, near: "", count, cap, tier: k.tier, alpha: null, bounty: 0, cell: c.id, kind: k.id, made: day, ...extra };
  // Goblins follow a hobgoblin (the first row), and many warbands carry a shaman (the second, or the first where there's no chief).
  if (k.roles?.chief && count >= 3) p.chief = k.roles.chief;
  if (k.roles?.shaman && unitFor(realm.seed, "band-shaman", id) < k.roles.shaman && count >= 2) p.shaman = `b-${id}-${p.chief ? 2 : 1}`;
  realm.packs[id] = p;
  forgetPacks(realm);
  tally(realm, "wild_bands_made");
  return p;
}

export const sizeOf = (realm: Realm, k: WildKind, key: string): number => k.size[0] + Math.floor(unitFor(realm.seed, "band-size", key) * (k.size[1] - k.size[0] + 1));

/** The cells a people's warbands are sent from: its settlements and its dens. */
function homesOf(realm: Realm, st: WildState, people: string): Array<{ cell: Cell; site?: Settlement }> {
  const out: Array<{ cell: Cell; site?: Settlement }> = [];
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (s.species !== people || s.abandoned) continue;
    const c = homeCell(st.cells, s.pos);
    if (c) out.push({ cell: c, site: s });
  }
  for (const d of Object.values(bandsOf(st).dens).sort((a, b) => (a.cell < b.cell ? -1 : 1))) if (d.people === people && st.cells[d.cell]) out.push({ cell: st.cells[d.cell]! });
  return out;
}

export const cellsNear = (st: WildState, c: Cell, reach: number): Cell[] => {
  const out: Cell[] = [];
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const n = st.cells[cellKey(c.cx + dx, c.cy + dy)];
    if (n) out.push(n);
  }
  return out;
};

/** The first placing: every band kind across the cells that suit it. */
export function makeBands(realm: Realm, st: WildState, day: number): void {
  const cells = Object.values(st.cells).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  // Each people that sends out warbands has a few dens in the wild already, a fair way from its homes and from each other.
  for (const k of kindsList().filter((x) => x.tracked === "band" && x.source).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const homes = homesOf(realm, st, k.source!);
    if (homes.length === 0) continue;
    const taken: Cell[] = homes.map((h) => h.cell);
    const far = (c: Cell) => taken.every((t) => Math.max(Math.abs(t.cx - c.cx), Math.abs(t.cy - c.cy)) >= 3);
    const ranked = homes
      .flatMap((h) => cellsNear(st, h.cell, 2 * SOURCE_REACH()))
      .filter((c) => c.owner === null && fitOf(k, c) > 0)
      .sort((a, b) => fitOf(k, b) * unitFor(realm.seed, "den-place", k.id, b.id) - fitOf(k, a) * unitFor(realm.seed, "den-place", k.id, a.id) || (a.id < b.id ? -1 : 1));
    let dug = 0;
    for (const c of ranked) {
      if (dug >= START_DENS()) break;
      if (!far(c) || bandsOf(st).dens[c.id]) continue;
      bandsOf(st).dens[c.id] = { people: k.source!, cell: c.id, since: day, band: "" };
      taken.push(c);
      dug++;
    }
  }
  for (const k of kindsList().filter((x) => x.tracked === "band").sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (STOCK_BANDS[k.id]) continue;
    if (k.source) {
      // A people's warbands round its homes: thicker near, none past their reach.
      for (const h of homesOf(realm, st, k.source)) {
        const near = cellsNear(st, h.cell, SOURCE_REACH()).filter((c) => fitOf(k, c) > 0);
        const want = Math.min(BANDS_PER_HOME(), Math.max(1, Math.round(near.length * k.perCell)));
        const ranked = near.map((c) => ({ c, s: fitOf(k, c) * unitFor(realm.seed, "band-place", k.id, c.id) })).sort((a, b) => b.s - a.s || (a.c.id < b.c.id ? -1 : 1));
        for (const { c } of ranked.slice(0, want)) newBand(realm, st, k, c, sizeOf(realm, k, `${k.id}:${c.id}`), day, { home: h.cell.id });
      }
      continue;
    }
    let placed = cells
      .map((c) => ({ c, f: fitOf(k, c) }))
      .filter((x) => x.f > 0 && unitFor(realm.seed, "band-place", k.id, x.c.id) < k.perCell * x.f)
      .map((x) => x.c);
    if (k.realmMax !== undefined && placed.length > k.realmMax) placed = placed.sort((a, b) => unitFor(realm.seed, "band-rank", k.id, a.id) - unitFor(realm.seed, "band-rank", k.id, b.id)).slice(0, k.realmMax);
    // A rare kind every realm has at least one of, where it can live.
    if (placed.length === 0) {
      const best = cells.filter((c) => fitOf(k, c) > 0).sort((a, b) => unitFor(realm.seed, "band-rank", k.id, a.id) - unitFor(realm.seed, "band-rank", k.id, b.id))[0];
      if (best) placed = [best];
    }
    for (const c of placed) newBand(realm, st, k, c, sizeOf(realm, k, `${k.id}:${c.id}`), day, k.group === "undead" ? { from: "barrow" } : {});
  }
  // The deep wild's wolves and bears: the stocks of each range of wild cells, in packs.
  for (const [rk, cs] of rangesOf(st)) syncStockBands(realm, st, rk, cs, day, true);
  bandsOf(st).made = day;
}

/** The wild's wolves and bears range over 2×2 cells: one pack of wolves (or the bears) to a range, as a pack's country is wide. */
export const RANGE = knob("wild.range", 2, [0, 8], "The wild's wolves and bears range over 2×2 cells: one pack of wolves (or the bears) to a range, as a pack's country is wide.", { int: true });
export const rangeOf = (c: Pick<Cell, "cx" | "cy">): string => `${Math.floor(c.cx / RANGE())}:${Math.floor(c.cy / RANGE())}`;

let ranges: { st: WildState; map: Map<string, Cell[]> } | null = null;
function rangesOf(st: WildState): Map<string, Cell[]> {
  if (ranges && ranges.st === st) return ranges.map;
  const map = new Map<string, Cell[]>();
  for (const c of Object.values(st.cells).sort((a, b) => a.cy - b.cy || a.cx - b.cx)) if (c.owner === null) (map.get(rangeOf(c)) ?? map.set(rangeOf(c), []).get(rangeOf(c))!).push(c);
  ranges = { st, map };
  return map;
}
export const forgetRanges = (): void => {
  ranges = null;
};

/** A range's wolves and bears counted to the N60 stocks of its wild cells: births and losses through the pack log (so rows follow). */
function syncStockBands(realm: Realm, st: WildState, rk: string, cells: readonly Cell[], day: number, first = false): void {
  const regions = cells.map((c) => regionOf(realm, c.region)).filter((r): r is Region => !!r);
  if (regions.length === 0) return;
  const byKind = new Map<string, Pack[]>();
  for (const c of cells) for (const p of bandsIn(realm, c.id)) if (p.range === rk && p.kind) (byKind.get(p.kind) ?? byKind.set(p.kind, []).get(p.kind)!).push(p);
  for (const [kid, g] of Object.entries(STOCK_BANDS)) {
    const k = kindOf(kid)!;
    const bands = byKind.get(kid) ?? [];
    let target = 0;
    for (const r of regions) target += Math.round(r.stock[g]);
    let have = 0;
    for (const p of bands) have += p.count;
    if (have === target) continue;
    if (have < target) {
      let left = target - have;
      // Young into the bands there are (to their cap), the rest a new band come down from the hills.
      for (const p of bands) {
        const n = Math.min(left, Math.max(0, p.cap - p.count));
        if (n > 0) {
          bear(p, n, day);
          left -= n;
        }
      }
      while (left > 0) {
        const n = Math.min(left, Math.round(k.size[1] * CAP_TIMES()));
        // Its den in the cell of the range with most of its kind's stock.
        const home = [...cells].sort((a, b) => (regionOf(realm, b.region)?.stock[g] ?? 0) - (regionOf(realm, a.region)?.stock[g] ?? 0) || (a.id < b.id ? -1 : 1))[0]!;
        const p = newBand(realm, st, k, home, n, day, { range: rk });
        reindexBands();
        if (!first) note(st, { day, ref: p.id, kind: kid, n, how: "came down from the hills" });
        left -= n;
      }
    } else {
      let left = have - target;
      const takes = regions.flatMap((r) => (takeNotes.get(r) ?? []).filter((t) => t.g === g && t.by));
      for (const p of [...bands].sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1))) {
        if (left <= 0) break;
        const n = Math.min(left, p.count);
        const t = takes.shift();
        lose(p, n, day, t ? `${t.why} by ${t.by}` : seasonOf(day) === "winter" ? "starved in the winter" : "starved", t?.by);
        left -= n;
      }
    }
  }
}

/** The bands whose home cell is this one. */
export function bandsIn(realm: Realm, cell: string): Pack[] {
  return bandIndex(realm).get(cell) ?? [];
}
let bandIdx: { realm: Realm; day: number; map: Map<string, Pack[]> } | null = null;
function bandIndex(realm: Realm): Map<string, Pack[]> {
  if (bandIdx && bandIdx.realm === realm && bandIdx.day === realm.day && bandIdx.map.size > 0) return bandIdx.map;
  const map = new Map<string, Pack[]>();
  for (const p of Object.values(realm.packs).sort((a, b) => (a.id < b.id ? -1 : 1))) if (p.cell !== undefined) (map.get(p.cell) ?? map.set(p.cell, []).get(p.cell)!).push(p);
  bandIdx = { realm, day: realm.day, map };
  return map;
}
const reindexBands = (): void => {
  bandIdx = null;
};

/** One day of every band. */
export function bandsDay(realm: Realm, st: WildState, day: number): void {
  reindexBands();
  const season = seasonOf(day);
  // A range's wolves and bears follow its stocks on its day of the week, or today if something there was killed or taken.
  for (const [rk, cs] of rangesOf(st)) {
    const busy = cs.some((c) => {
      const r = regionOf(realm, c.region);
      return !!r && (takeNotes.get(r)?.length ?? 0) > 0;
    });
    if (dueToday(`wild:${rk}`, day, busy)) syncStockBands(realm, st, rk, cs, day);
  }
  for (const p of bandsList(realm).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const k = p.kind ? kindOf(p.kind) : undefined;
    if (!k) continue;
    if (p.count <= 0) {
      p.emptied ??= day;
      if (day - p.emptied >= LET_GO()) letGo(realm, p);
      continue;
    }
    delete p.emptied;
    if (STOCK_BANDS[k.id]) continue;
    const def = speciesOf(p.species);
    const u = (what: string) => unitFor(realm.seed, "band-day", p.id, day, what);
    // Old age: a member's chance a day is its kind's share of a lifetime.
    if (u("age") < p.count / Math.max(1, def.maxAge * config.daysPerYear * 0.6)) lose(p, 1, day, k.group === "undead" ? "fell to pieces" : "old age");
    if (k.group === "undead") {
      // A host crumbles without a source feeding it; with one, more of the dead stand up to join it.
      const fed = undeadFed(realm, st, p, day);
      if (!fed && u("crumble") < (p.count * CRUMBLE_SEASON()) / seasonDays()) lose(p, 1, day, "crumbled to dust");
      if (fed && p.count < p.cap && u("rise") < 0.02) bear(p, 1, day, "joined");
      continue;
    }
    if (k.group === "mystical") continue;
    // Births in spring and summer; members joining a warband from its home.
    if ((season === "spring" || season === "summer") && p.count >= 2 && p.count < p.cap && u("breed") < BREED_DAILY() * Math.floor(p.count / 2)) bear(p, 1, day);
    if (k.source && p.home && p.count < p.cap && u("join") < 0.01) bear(p, 1, day, "joined");
    if (p.count > k.size[1] * 2) splitBand(realm, st, p, k, day);
  }
  if (day % seasonDays() === 0) seasonOfBands(realm, st, day);
}

/** Does something still raise this host: its barrow, the battle it came from (for two years), or its necromancer, while they live? */
function undeadFed(realm: Realm, st: WildState, p: Pack, day: number): boolean {
  const from = p.from ?? "barrow";
  if (from === "barrow") return (st.cells[p.cell!]?.features.includes("barrow") ?? false) && !(p.bounty > 0);
  if (from.startsWith("battle:")) return day - Number(from.split(":").at(-1)) < 2 * config.daysPerYear;
  if (from.startsWith("rogue:")) {
    const rg = (realm.society?.magic as { rogues?: Record<string, { ended?: unknown }> } | undefined)?.rogues?.[from.slice(6)];
    return !!rg && !rg.ended;
  }
  return false;
}

/** A band too big splits: a part goes to the next cell that suits its kind and holds none of it. */
function splitBand(realm: Realm, st: WildState, p: Pack, k: WildKind, day: number): void {
  const here = st.cells[p.cell!]!;
  const to = neighbours(st.cells, here)
    .filter((c) => fitOf(k, c) > 0 && !bandsIn(realm, c.id).some((b) => b.kind === k.id))
    .sort((a, b) => fitOf(k, b) - fitOf(k, a) || (a.id < b.id ? -1 : 1))[0];
  if (!to) return;
  const n = Math.floor(p.count / 2);
  lose(p, n, day, "left to find land of their own");
  const young = newBand(realm, st, k, to, n, day, { ...(p.home ? { home: p.home } : {}), ...(p.from ? { from: p.from } : {}) });
  reindexBands();
  note(st, { day, ref: young.id, kind: k.id, n, how: `split from ${p.id}` });
  tally(realm, "wild_bands_split");
}

function letGo(realm: Realm, p: Pack): void {
  // A bounty or a hoard on a band that is no more is never claimed: it leaves the books rather than vanishing from them.
  lapse(realm, p.bounty + Object.values(p.loot ?? {}).reduce((a, b) => a + b, 0), `pack ${p.id}`);
  delete realm.packs[p.id];
  forgetPacks(realm);
  reindexBands();
  tally(realm, "wild_bands_gone");
}

/** Each season: homes send out warbands where few are left, bands dig dens, the undead rise. */
function seasonOfBands(realm: Realm, st: WildState, day: number): void {
  const bs = bandsOf(st);
  for (const k of kindsList().filter((x) => x.tracked === "band" && x.source).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const homes = homesOf(realm, st, k.source!);
    for (const h of homes) {
      const out = bandsList(realm).filter((p) => p.kind === k.id && p.home === h.cell.id && p.count > 0).length;
      if (out >= BANDS_PER_HOME() || unitFor(realm.seed, "send-band", k.id, h.cell.id, day) >= 0.5) continue;
      const to = cellsNear(st, h.cell, 2)
        .filter((c) => fitOf(k, c) > 0)
        .sort((a, b) => bandsIn(realm, a.id).length - bandsIn(realm, b.id).length || unitFor(realm.seed, "send-to", k.id, a.id, day) - unitFor(realm.seed, "send-to", k.id, b.id, day))[0];
      if (!to) continue;
      const p = newBand(realm, st, k, to, sizeOf(realm, k, `${k.id}:${to.id}:${day}`), day, { home: h.cell.id });
      reindexBands();
      note(st, { day, ref: p.id, kind: k.id, n: p.count, how: `sent out from ${h.site?.name ?? "a den in the wild"}`, ...(h.site ? { by: h.site.id } : {}) });
    }
    // A warband that has held a wild cell a year, far enough from its homes, digs a den there.
    const dens = Object.values(bs.dens).filter((d) => d.people === k.source).length;
    if (dens >= DENS_PER_PEOPLE()) continue;
    const settler = bandsList(realm)
      .filter((p) => p.kind === k.id && p.count >= k.size[0] && day - (p.made ?? day) >= config.daysPerYear && st.cells[p.cell!]!.owner === null && !bs.dens[p.cell!] && homes.every((h) => Math.max(Math.abs(h.cell.cx - st.cells[p.cell!]!.cx), Math.abs(h.cell.cy - st.cells[p.cell!]!.cy)) >= 3))
      .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    if (settler && unitFor(realm.seed, "dig-den", settler.id, day) < 0.5) {
      bs.dens[settler.cell!] = { people: k.source!, cell: settler.cell!, since: day, band: settler.id };
      settler.home = settler.cell!;
      note(st, { day, ref: settler.id, kind: k.id, n: 0, how: `dug a den in the ${st.cells[settler.cell!]!.terrain}` });
      tally(realm, "wild_dens");
    }
  }
  undeadRise(realm, st, day);
}

/** The dead stand up: from barrows now and then, from great battles' fields, and round a necromancer's rites. */
function undeadRise(realm: Realm, st: WildState, day: number): void {
  const host = kindOf("skeleton_host");
  const ghouls = kindOf("ghoul_pack");
  if (!host || !ghouls) return;
  // Barrows: a quiet one sometimes stirs, while the realm's barrow dead are few (one host to five barrows at most).
  const barrows = Object.values(st.cells).filter((x) => x.features.includes("barrow")).sort((a, b) => (a.id < b.id ? -1 : 1));
  let risen = bandsList(realm).filter((p) => p.from === "barrow" && p.count > 0).length;
  for (const c of barrows) {
    if (risen >= Math.max(3, Math.round(barrows.length / 5))) break;
    if (bandsIn(realm, c.id).some((p) => kindOf(p.kind ?? "")?.group === "undead" && p.count > 0)) continue;
    if (unitFor(realm.seed, "barrow-stirs", c.id, day) >= 0.02) continue;
    risen++;
    const k = unitFor(realm.seed, "barrow-kind", c.id, day) < 0.7 ? host : ghouls;
    const p = newBand(realm, st, k, c, sizeOf(realm, k, `${c.id}:${day}`), day, { from: "barrow" });
    reindexBands();
    note(st, { day, ref: p.id, kind: k.id, n: p.count, how: "rose from a barrow" });
    if (c.owner) realmNews(realm, day, c.owner, "omen", `The old barrow near ${realm.settlements[c.owner]?.name ?? "the village"} has opened, and its dead walk.`, 3);
  }
  // Battlefields: a great battle in the last two years leaves dead enough to rise.
  for (const w of realm.wars) for (const b of w.battles) {
    if (b.losses < 15 || day - b.day > 2 * config.daysPerYear || day - b.day < seasonDays()) continue;
    const from = `battle:${w.id}:${b.day}`;
    if (bandsList(realm).some((p) => p.from === from)) continue;
    if (unitFor(realm.seed, "battle-rises", from, day) >= 0.15) continue;
    const s = realm.settlements[b.at];
    const c = s ? homeCell(st.cells, s.pos) : undefined;
    if (!c) continue;
    const n = Math.max(host.size[0], Math.min(host.size[1], Math.round(b.losses / 3)));
    const p = newBand(realm, st, host, c, n, day, { from });
    reindexBands();
    note(st, { day, ref: p.id, kind: host.id, n, how: `the dead of the battle at ${s!.name} rose` });
    realmNews(realm, day, s!.id, "omen", `The dead of the battle at ${s!.name} have risen from their graves.`, 4, [s!.name]);
  }
  // Necromancers: a rogue of the forbidden art raises a host near their place.
  const rogues = (realm.society?.magic as { rogues?: Record<string, { site: string; school: string; ended?: unknown; name: string }> } | undefined)?.rogues ?? {};
  for (const [id, rg] of Object.entries(rogues).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (rg.ended || rg.school !== "necromancy") continue;
    const from = `rogue:${id}`;
    if (bandsList(realm).some((p) => p.from === from && p.count > 0)) continue;
    if (unitFor(realm.seed, "rogue-raises", id, day) >= 0.3) continue;
    const s = realm.settlements[rg.site];
    const home = s ? homeCell(st.cells, s.pos) : undefined;
    if (!home) continue;
    const c = [home, ...neighbours(st.cells, home)].find((x) => x.features.includes("barrow")) ?? home;
    const p = newBand(realm, st, host, c, host.size[0], day, { from });
    reindexBands();
    note(st, { day, ref: p.id, kind: host.id, n: p.count, how: `raised by ${rg.name}`, by: id });
  }
}

/** How many of each band kind live in the realm. */
export function bandCounts(realm: Realm): Record<string, { bands: number; members: number }> {
  const out: Record<string, { bands: number; members: number }> = {};
  for (const p of bandsList(realm)) {
    if (p.count <= 0 || !p.kind) continue;
    const o = (out[p.kind] ??= { bands: 0, members: 0 });
    o.bands++;
    o.members += p.count;
  }
  return out;
}


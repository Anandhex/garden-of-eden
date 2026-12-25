import { landOfKind } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { outbreakAt } from "../epidemic/model.js";
import { peekEcology, type Region } from "../ecology/model.js";
import { cureHerb } from "../boardjobs/model.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import type { Candidate } from "../realm/director.js";
import { bandCounts, newBand, sizeOf } from "./bands.js";
import type { Cell } from "./cells.js";
import { forgetKnown, knownIn, landStateOf, type LandDeposit } from "./deposits.js";
import { fitOf } from "./fit.js";
import { cellsOfRegion } from "./herds.js";
import { plantsOf, dropPlantIndex, type TreeKind } from "./plants.js";
import { kindsList } from "./roster.js";
import { note, peekWild, type WildState } from "./state.js";
import { knob } from "../../catalog/tuning.js";

/**
 * When the world runs low, the director renews it (N79 decision 24, asked for by the user 2026-12-10). The director watches the wild's
 * totals beside its other crises, and when one is low it may spend a push on renewal; when one is near its end (the doom line) the push
 * scores above everything else, so it is always spent. Every renewal has a cause the world can tell:
 *
 * - `renew_game`: game or fish wander in from beyond the realm's edge into its emptiest wild cells (their herds and shoals are counted
 *   from the stock the next morning, as come in from the wild).
 * - `closed_season`: a crown whose land is hunted out proclaims a closed season: its people hunt half as much for a year.
 * - `renew_kind`: a beast or mystical kind near its end gets a new band in the wildest cell that suits it (wolves down from the
 *   mountains, a unicorn foal in the oldest wood). Monsters and undead have their own sources and are never renewed.
 * - `new_seam`: a kingdom with fewer than two known deposits of stone or clay left has a seam bared (a landslide, a flood cutting a
 *   bank): its nearest unknown one, or a new one in a hill or river cell of its land.
 * - `plant_wood`: a lord plants a wood where a place's timber is nearly gone, or a church a herb garden round a place stripped of herbs
 *   in a sickness.
 *
 * Renewals are rare: a season's cooldown for each kind in each kingdom, and what they add is counted (`wild_renewed_*` stats) so the
 * bounds can check it stays a small part of the wild's own growth.
 */
export const LOW = knob("wild.low", 0.3, [0, 1], "When the world runs low, the director renews it (N79 decision 24, asked for by the user 2026-12-10). The director watches the wild's totals beside its other crises, and when one is low it may spend a push on renewal; when one is near...");
export const DOOM = knob("wild.doom", 0.1, [0, 1], "DOOM in game/wild/renew.ts");
/** A roster kind is low below this share of its start. */
export const KIND_LOW = knob("wild.kind_low", 0.25, [0, 1], "A roster kind is low below this share of its start.");
export const RENEW_COOLDOWN = 12;
export const RENEW_KINDS = ["renew_game", "closed_season", "renew_kind", "new_seam", "plant_wood"] as const;

interface RenewState {
  /** Each band kind's members on the day the bands were placed. */
  start?: Record<string, number>;
  /** Closed seasons: kingdom → until day. */
  closed: Record<string, number>;
}
export function renewOf(st: WildState): RenewState {
  const x = st as WildState & { renew?: RenewState };
  return (x.renew ??= { closed: {} });
}

/** A crown's closed season halves its people's hunting (ecology/step.ts). */
export function closedSeason(realm: Realm, kingdom: string | null | undefined): boolean {
  if (!kingdom || !config.society.wild) return false;
  const st = peekWild(realm);
  const until = st ? renewOf(st).closed[kingdom] : undefined;
  return until !== undefined && realm.day < until;
}

const regionOf = (realm: Realm, id: string): Region | undefined => {
  const eco = peekEcology(realm);
  return id.startsWith("wild:") ? eco?.wild?.[id] : eco?.regions[id];
};

const GAME = ["deer", "boar", "small_game"] as const;

/** A share (stock / capacity) of some groups over some regions. */
function shareOf(regions: readonly Region[], groups: readonly ("deer" | "boar" | "small_game" | "fish" | "timber" | "herbs")[]): number {
  let s = 0;
  let c = 0;
  for (const r of regions) for (const g of groups) {
    s += r.stock[g];
    c += r.cap[g];
  }
  return c > 0 ? s / c : 1;
}

const placesOf = (realm: Realm, kingdom: string): Settlement[] => Object.values(realm.settlements).filter((s) => !s.abandoned && (s.kingdom ?? "") === kingdom).sort((a, b) => (a.id < b.id ? -1 : 1));

/** The director's renewal candidates for the day. */
export function renewalCandidates(realm: Realm, day: number): Candidate[] {
  if (!config.society.wild || !config.society.ecology) return [];
  const st = peekWild(realm);
  const eco = peekEcology(realm);
  if (!st || !eco || st.herdsMade === undefined) return [];
  const out: Candidate[] = [];
  const all = [...Object.values(eco.regions), ...Object.values(eco.wild ?? {})];
  const wildRegions = Object.values(eco.wild ?? {});
  const capital = Object.values(realm.kingdoms).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  const realmKingdom = capital?.id ?? "";
  const scoreOf = (share: number) => (share < DOOM() ? 20 : share < LOW() ? 4 + (LOW() - share) * 10 : 0);
  // Game and fish across the realm.
  for (const [what, groups] of [["game", GAME], ["fish", ["fish"]]] as const) {
    const sh = shareOf(all, groups);
    const score = scoreOf(sh);
    if (score <= 0 || wildRegions.length === 0) continue;
    out.push({ kind: "renew_game", target: `wild:${what}`, place: capital?.capital ?? null, kingdom: realmKingdom, reason: `the realm's ${what} is down to ${Math.round(sh * 100)}% of what the land can carry`, score, run: () => renewGame(realm, st, what === "fish" ? ["fish"] : [...GAME], day) });
  }
  for (const k of Object.values(realm.kingdoms).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const places = placesOf(realm, k.id);
    const regions = places.map((s) => eco.regions[s.id]).filter((r): r is Region => !!r);
    if (regions.length === 0) continue;
    // A closed season where the kingdom's own land is hunted out.
    const game = shareOf(regions, GAME);
    if (game < LOW() && !closedSeason(realm, k.id)) out.push({ kind: "closed_season", target: k.id, place: k.capital, kingdom: k.id, reason: `the game of ${k.name} is down to ${Math.round(game * 100)}%`, score: scoreOf(game), run: () => closeSeason(realm, st, k.id, day) });
    // Stone and clay for building.
    const known = places.reduce((n, s) => n + knownIn(st, s.id, ["stone", "clay"]).length, 0);
    if (known < 2) out.push({ kind: "new_seam", target: k.id, place: k.capital, kingdom: k.id, reason: `${k.name} has ${known} known pits of stone or clay left`, score: known === 0 ? 20 : 4, run: () => newSeam(realm, st, k.id, places, day) });
    // A wood planted where the timber is nearly gone; a herb garden where a sickness stripped the herbs.
    for (const s of places) {
      const r = eco.regions[s.id];
      if (!r) continue;
      const wood = r.cap.timber > 0 ? r.stock.timber / r.cap.timber : 1;
      if (wood < LOW()) out.push({ kind: "plant_wood", target: `wood:${s.id}`, place: s.id, kingdom: k.id, reason: `${s.name}'s woods are down to ${Math.round(wood * 100)}%`, score: scoreOf(wood), run: () => plant(realm, st, s, "wood", day) });
      const herbs = r.cap.herbs > 0 ? r.stock.herbs / r.cap.herbs : 1;
      if (herbs < LOW() && outbreakAt(realm, s.id)) out.push({ kind: "plant_wood", target: `herbs:${s.id}`, place: s.id, kingdom: k.id, reason: `the herbs round ${s.name} were stripped in its sickness`, score: scoreOf(herbs) + 2, run: () => plant(realm, st, s, "herbs", day) });
    }
  }
  // A beast or mystical kind near its end.
  const rs = renewOf(st);
  if (rs.start) {
    const now = bandCounts(realm);
    for (const kind of kindsList().filter((x) => x.tracked === "band" && (x.group === "predator" || x.group === "mystical" || x.group === "serpent")).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const start = rs.start[kind.id] ?? 0;
      if (start < 2) continue;
      const have = now[kind.id]?.members ?? 0;
      const bands = now[kind.id]?.bands ?? 0;
      if (have >= start * KIND_LOW() && bands > 1) continue;
      out.push({ kind: "renew_kind", target: kind.id, place: capital?.capital ?? null, kingdom: realmKingdom, reason: `the ${kind.plural} are down to ${have} of the ${start} there were`, score: bands <= 1 ? 20 : 4, run: () => renewKind(realm, st, kind.id, day) });
    }
  }
  return out;
}

/** Note each band kind's start, the first day the bands are out. */
export function noteStarts(realm: Realm, st: WildState): void {
  const rs = renewOf(st);
  if (rs.start) return;
  rs.start = Object.fromEntries(Object.entries(bandCounts(realm)).map(([k, v]) => [k, v.members]));
}

const edge = (st: WildState, c: Cell): number => {
  let maxX = 0;
  let maxY = 0;
  for (const x of Object.values(st.cells)) {
    if (x.cx > maxX) maxX = x.cx;
    if (x.cy > maxY) maxY = x.cy;
  }
  return Math.min(c.cx, c.cy, maxX - c.cx, maxY - c.cy);
};

function renewGame(realm: Realm, st: WildState, groups: Array<"deer" | "boar" | "small_game" | "fish">, day: number): boolean {
  const cells = Object.values(st.cells).filter((c) => c.owner === null && regionOf(realm, c.region));
  // The emptiest wild cells near the realm's edge: the beasts come down from beyond it.
  const ranked = cells
    .map((c) => ({ c, s: shareOf([regionOf(realm, c.region)!], groups), e: edge(st, c) }))
    .filter((x) => groups[0] !== "fish" || x.c.waters.length > 0)
    .sort((a, b) => a.e - b.e || a.s - b.s || (a.c.id < b.c.id ? -1 : 1))
    .slice(0, 6);
  let added = 0;
  for (const { c } of ranked) {
    const r = regionOf(realm, c.region)!;
    for (const g of groups) {
      const n = Math.round(Math.max(0, r.cap[g] * 0.5 - r.stock[g]) * 10) / 10;
      r.stock[g] += n;
      added += n;
    }
    note(st, { day, ref: c.id, kind: groups.join("+"), n: 0, how: groups[0] === "fish" ? "shoals came up the rivers from beyond the realm" : "game came down from beyond the realm's edge" });
  }
  if (added <= 0) return false;
  tally(realm, groups[0] === "fish" ? "wild_renewed_fish" : "wild_renewed_game", Math.round(added));
  const k = Object.values(realm.kingdoms)[0];
  if (k) realmNews(realm, day, k.capital, "omen", groups[0] === "fish" ? "Fishers say the shoals have come back up the rivers from the sea beyond the realm." : "Hunters say game has come down out of the far country into the empty woods at the realm's edge.", 2);
  return true;
}

function closeSeason(realm: Realm, st: WildState, kingdom: string, day: number): boolean {
  renewOf(st).closed[kingdom] = day + config.daysPerYear;
  const k = realm.kingdoms[kingdom]!;
  note(st, { day, ref: kingdom, kind: "game", n: 0, how: `${k.name} proclaimed a closed season`, by: kingdom });
  tally(realm, "wild_closed_seasons");
  realmNews(realm, day, k.capital, "law", `The crown of ${k.name} has proclaimed a closed season: for a year its people may hunt but half what they did, so the game can come back.`, 3, [k.name]);
  return true;
}

function newSeam(realm: Realm, st: WildState, kingdom: string, places: readonly Settlement[], day: number): boolean {
  const ls = landStateOf(st);
  const mine = new Set(places.flatMap((s) => cellsOfRegion(st, s.id).map((c) => c.id)));
  let dp: LandDeposit | undefined = Object.values(ls.deposits)
    .filter((d) => !d.known && mine.has(d.cell) && (d.kind === "stone" || d.kind === "clay"))
    .sort((a, b) => b.left - a.left || (a.id < b.id ? -1 : 1))[0];
  const cause = (c: Cell | undefined) => (c?.waters.includes("river") ? "a flood cut the river bank and bared" : "a landslide bared");
  if (!dp) {
    const c = [...mine].map((id) => st.cells[id]!).sort((a, b) => (landOfKind(b.terrain).high ? 1 : 0) - (landOfKind(a.terrain).high ? 1 : 0) || (b.waters.includes("river") ? 1 : 0) - (a.waters.includes("river") ? 1 : 0) || (a.id < b.id ? -1 : 1))[0];
    if (!c) return false;
    const kind = landOfKind(c.terrain).high || c.terrain === "badlands" ? "stone" : "clay";
    const size = Math.round(15000 + 20000 * unitFor(realm.seed, "seam", c.id, day));
    dp = { id: `dp${++ls.next}`, cell: c.id, kind, size, left: size, quality: 0.6, depth: 1, known: false };
    ls.deposits[dp.id] = dp;
  }
  const c = st.cells[dp.cell];
  const k = realm.kingdoms[kingdom]!;
  dp.known = true;
  dp.finder = `s:${c?.owner ?? k.capital}`;
  forgetKnown(st);
  dp.found = day;
  note(st, { day, ref: dp.id, kind: dp.kind, n: dp.left, how: `${cause(c)} a seam of ${dp.kind}`, by: dp.finder });
  tally(realm, "wild_new_seams");
  const s = realm.settlements[c?.owner ?? k.capital];
  if (s) realmNews(realm, day, s.id, "discovery", `${cap(cause(c))} good ${dp.kind} near ${s.name}; the builders of ${k.name} will have it.`, 3, [s.name]);
  return true;
}

/** What a lord has planted where the woods were cut; oak where nothing is said. */
const PLANTED: Partial<Record<string, TreeKind>> = { hills: "pine", marsh: "alder", snow: "fir", mountain: "fir", volcanic: "pine", badlands: "pine", moor: "birch", steppe: "birch", desert: "palm", jungle: "teak", lakeland: "alder" };

function plant(realm: Realm, st: WildState, s: Settlement, what: "wood" | "herbs", day: number): boolean {
  const r = regionOf(realm, s.id);
  const c = cellsOfRegion(st, s.id)[0];
  if (!r || !c) return false;
  const ps = plantsOf(st);
  if (what === "wood") {
    const n = Math.round(r.cap.timber * 0.15);
    if (n <= 0) return false;
    r.stock.timber += n;
    const species = PLANTED[s.terrain] ?? "oak";
    const id = `t${++ps.next}`;
    ps.stands[id] = { id, cell: c.id, species, age: "young", n, peak: n };
    const lord = s.leader ? realm.figures[s.leader] : undefined;
    note(st, { day, ref: id, kind: species, n, how: `planted by ${lord?.name ?? `the lord of ${s.name}`}`, by: lord?.id ?? s.id });
    tally(realm, "wild_renewed_timber", n);
    realmNews(realm, day, s.id, "building", `${lord?.name ?? `The lord of ${s.name}`} has had young ${species} planted where ${s.name}'s woods were cut.`, 2, [s.name, ...(lord ? [lord.name] : [])]);
  } else {
    const n = Math.round(r.cap.herbs * 0.25);
    if (n <= 0) return false;
    r.stock.herbs += n;
    const o = outbreakAt(realm, s.id);
    const herb = o ? cureHerb(o.disease) : "wild herbs";
    const id = `g${++ps.next}`;
    ps.patches[id] = { id, cell: c.id, herb, n, potency: 0.8 };
    note(st, { day, ref: id, kind: herb, n, how: `a herb garden planted by the church of ${s.name}`, by: s.id });
    tally(realm, "wild_renewed_herbs", n);
    realmNews(realm, day, s.id, "faith", `The church of ${s.name} has planted a herb garden of ${herb} for the sick.`, 2, [s.name]);
  }
  dropPlantIndex(st);
  return true;
}

function renewKind(realm: Realm, st: WildState, kindId: string, day: number): boolean {
  const k = kindsList().find((x) => x.id === kindId);
  if (!k) return false;
  const c = Object.values(st.cells)
    .filter((x) => x.owner === null && fitOf(k, x) > 0)
    .sort((a, b) => fitOf(k, b) - fitOf(k, a) || edge(st, a) - edge(st, b) || (a.id < b.id ? -1 : 1))[0];
  if (!c) return false;
  const n = k.group === "mystical" ? 1 : sizeOf(realm, k, `renew:${c.id}:${day}`);
  const p = newBand(realm, st, k, c, n, day, {});
  const how = k.group === "mystical" ? `a young ${k.name} was born in the ${c.features.includes("oldwood") ? "oldest wood" : c.terrain}` : `came down from the far country into the ${c.terrain}`;
  note(st, { day, ref: p.id, kind: k.id, n, how });
  tally(realm, "wild_renewed_kinds");
  return true;
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

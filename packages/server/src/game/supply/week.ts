import { landOfKind } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { regionAt } from "../ecology/model.js";
import { peekEstates, type Purse } from "../estates/state.js";
import { animalsAt } from "../husbandry/animals.js";
import { loseCattle } from "../husbandry/herd.js";
import { coldDecade } from "../husbandry/climate.js";
import { peekHusbandry } from "../husbandry/state.js";
import { cultureAt } from "../culture/model.js";
import { mageLight } from "../magic/light.js";
import { grown } from "../liveness/common.js";
import { recordLifeEvent } from "../people/events.js";
import { realmNews } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { addStock, stockOf, takeStock, tradeOn } from "../trade/model.js";
import { seasonOf, weatherAtSite } from "../weather.js";
import { careOf } from "../upkeep/model.js";
import { band, buildHome, LAMPS, MEND_GOOD, MENDER, missing, UNIT, WEARS } from "./model.js";
import { clamp, count, NE, neUnit, note, PARTS, placeNeeds, r1, r2, type Home, type Material, type PlaceNeeds } from "./state.js";

/**
 * One place's week of needs (N105): what it makes (wood cut, charcoal burned, oil pressed, tallow rendered, hay stacked), what its things
 * use up (hearths, street lamps, the forge, horses, oxen and cattle), how its homes wear, who mends them, what falls in, and what a short
 * week does to the place (cold and dark lanes lower its care, N71; a cold forge makes no tools, N94; hungry beasts die, N102).
 */

interface Household {
  key: string;
  lot: number;
  rows: PersonRow[];
  head: PersonRow;
}

export interface NeedsCtx {
  realm: Realm;
  store: WorldStore;
  s: Settlement;
  rows: PersonRow[];
  adults: PersonRow[];
  households: Household[];
  day: number;
  pl: PlaceNeeds;
  purse(hh: string): Purse | undefined;
}

const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);

/**
 * A place first counted has laid by what a place like it keeps (it did not start the world with nothing): half its woodpile, a winter's hay
 * for its beasts, some charcoal for its forge and oil and tallow for its lamps.
 */
function laidBy(realm: Realm, s: Settlement, pl: PlaceNeeds, households: number): void {
  if (pl.week > 0) return;
  const beasts = config.society.husbandry ? animalsAt(realm, s.id).filter((a) => a.kind === "horse" || a.kind === "ox").length : 0;
  const cattle = Math.max(0, peekHusbandry(realm)?.places[s.id]?.cattle ?? 0);
  pl.wood = r1(households * NE.hearth() * NE.woodpile() * 0.5);
  pl.hay = r1((beasts + cattle / 3) * NE.horseFeed() * 16);
  pl.charcoal = (s.buildings.smithy ?? 0) > 0 ? NE.charcoal() * 4 : 0;
  pl.oil = LAMPS[s.kind] * NE.lampOil() * 8;
  pl.tallow = LAMPS[s.kind] * NE.lampOil() * 8;
  // Fourth cut: leather in hand for re-soling, a few weeks of soap, ash in the barrel.
  pl.leather = r1(households * 0.3);
  pl.soap = r1(households * NE.soapUse() * 3);
  pl.ash = households;
}

export function needsCtx(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): NeedsCtx {
  const purses = peekEstates(realm)?.purses ?? {};
  const adults = rows.filter((r) => grown(r, day) && r.job !== "child");
  const homes = new Map<number, PersonRow[]>();
  for (const r of rows) if (r.home !== null) (homes.get(r.home) ?? homes.set(r.home, []).get(r.home)!).push(r);
  const households = [...homes.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([lot, rs]) => {
      const head = rs.filter((r) => grown(r, day)).sort((a, b) => a.born_day - b.born_day || byId(a, b))[0];
      return head ? { key: `hh:${s.id}:${lot}`, lot, rows: rs, head } : null;
    })
    .filter((h): h is Household => h !== null);
  const pl = placeNeeds(realm, s.id);
  laidBy(realm, s, pl, households.length);
  return { realm, store, s, rows, adults, households, day, pl, purse: (hh) => purses[hh] };
}

/** Lands with a cold of their own, against the plains (the hills are 1.2). */
const LAND_COLD: Partial<Record<string, number>> = { snow: 1.45, mountain: 1.35, moor: 1.2, steppe: 1.15, volcanic: 0.9, desert: 0.6, badlands: 0.85, jungle: 0.35 };
/** Lands where the wet gets into roof and wall. */
const DAMP_HOMES: ReadonlySet<string> = new Set(["coast", "marsh", "moor", "jungle", "lakeland"]);

/** How cold the week is, 0..1.3: the season (cooking all year), high or northern land, a cold decade, snow lying. */
export function coldOf(realm: Realm, s: Settlement, day: number): number {
  const season = seasonOf(day);
  let c = season === "winter" ? 1 : season === "autumn" ? 0.45 : season === "spring" ? 0.4 : 0.2;
  if (LAND_COLD[s.terrain]) c = Math.max(0.1, c * LAND_COLD[s.terrain]!);
  else if (s.terrain === "hills" || cultureAt(realm, s.id)?.template === "highland") c *= 1.2;
  const lean = peekHusbandry(realm)?.climate.lean ?? 0;
  if (coldDecade(lean) && season !== "summer") c *= 1.15;
  const snow = [1, 2, 3, 4, 5, 6, 7].filter((k) => weatherAtSite(realm, s.id, day - k) === "snow").length;
  return Math.min(1.3, c + snow * 0.03);
}

/** Wet days last week (rain, storm, snow), 0..7. */
export const wetDays = (realm: Realm, s: Settlement, day: number): number => [1, 2, 3, 4, 5, 6, 7].filter((k) => ["rain", "storm", "snow"].includes(weatherAtSite(realm, s.id, day - k))).length;

/** How wooded the country round a place still is (N60/N79), 0.15..1: thin woods mean longer walks for less. */
export function woodiness(realm: Realm, site: string): number {
  const r = regionAt(realm, site);
  if (!r || r.cap.timber <= 0) return 0.5;
  return clamp(r.stock.timber / r.cap.timber / 0.3, 0.15, 1);
}

/** A household's home, made on first sight from its land and how well off it is. */
export function homeFor(c: NeedsCtx, h: Household): Home {
  const key = String(h.lot);
  const had = c.pl.homes[key];
  if (had) return had;
  const coin = c.purse(h.key)?.coin ?? 0;
  const rich = clamp(coin / 300 * 0.6 + c.s.prosperity / 100 * 0.4);
  return (c.pl.homes[key] = buildHome(c.realm, c.s, rich, neUnit(c.realm, "home", c.s.id, h.lot)));
}

/** Pay a craftsman of the place: coin moves from one household's purse to theirs (or leaves the place, when it has none). */
export function pay(c: NeedsCtx, from: Purse, to: string | undefined, coin: number): void {
  from.coin -= coin;
  from.out += coin;
  const p = to ? c.purse(to) : undefined;
  if (p) {
    p.coin += coin;
    p.inc += coin;
  }
}

/** The household of the first grown row doing a trade (by id), to pay for work. */
export function craftHousehold(c: NeedsCtx, job: string): { hh: string; row: PersonRow } | null {
  const row = c.adults.filter((r) => r.job === job && r.home !== null).sort(byId)[0] ?? c.adults.filter((r) => r.job === "labourer" && r.home !== null).sort(byId)[0];
  return row ? { hh: `hh:${c.s.id}:${row.home}`, row } : null;
}

export function evt(c: NeedsCtx, kind: Parameters<typeof recordLifeEvent>[2]["kind"], actor: string, key: string, details: string, importance: number, why?: string): void {
  recordLifeEvent(c.realm, c.store, { kind, actor, site: c.s.id, day: c.day, key, details, importance, ...(why ? { why } : {}) });
}

// ---------------------------------------------------------------- fuel, light and the forge

/** Wood cut and stacked, charcoal burned, oil pressed and tallow rendered; then hearths, lamps and the forge take theirs. */
export function fuelWeek(c: NeedsCtx, leaking: Set<number>): void {
  const { realm, s, day, pl } = c;
  const season = seasonOf(day);
  const cold = coldOf(realm, s, day);
  const n = c.households.length;
  const target = n * NE.hearth() * NE.woodpile();
  // Out for wood: more hands before winter while the woodpiles are short; less done in the frost and snow.
  const keen = season === "autumn" && pl.wood < target ? 2 : season === "winter" ? 0.6 : 1;
  const cutters = Math.round(c.adults.filter((r) => r.cls !== "noble" && r.cls !== "royal" && r.cls !== "clergy").length * NE.cutters() * keen);
  pl.wood += cutters * NE.cut() * woodiness(realm, s.id) * (season === "winter" ? 0.6 : 1);
  // Hearths: every household burns, a leaking roof lets the warmth out.
  let need = 0;
  for (const h of c.households) need += NE.hearth() * cold * (leaking.has(h.lot) ? 1.3 : 1);
  const burned = Math.min(pl.wood, need);
  pl.wood -= burned;
  pl.warm = need > 0 ? r2(burned / need) : 1;
  pl.burned = r1(burned);
  pl.coaled = 0;
  pl.wood = Math.min(pl.wood, Math.max(10, target * 1.5));
  // The forge: a smithy burns charcoal, burned from wood the hearths can spare (three loads a sack).
  if ((s.buildings.smithy ?? 0) > 0) {
    const want = NE.charcoal() * (s.buildings.smithy ?? 1);
    const spare = Math.max(0, pl.wood - (season === "autumn" || season === "winter" ? target * 0.5 : 0));
    const burn = Math.min(Math.max(0, want * 2 - pl.charcoal), spare / 3);
    pl.wood -= burn * 3;
    pl.charcoal += burn;
    pl.coaled = r1(burn);
    const used = Math.min(pl.charcoal, want);
    pl.charcoal -= used;
    pl.forge = used >= want * 0.6;
    if (!pl.forge && tradeOn()) takeStock(realm, s.id, "tools", NE.coldForge());
  } else pl.forge = true;
  // Light: oil where the sea or the olive gives it; tallow from the cattle, most at autumn's slaughter.
  const oily = s.terrain === "coast" || ["coastal", "imperial"].includes(cultureAt(realm, s.id)?.template ?? "");
  if (oily) pl.oil += NE.oilMake() * Math.max(5, s.population) * 0.1;
  const cattle = Math.max(0, peekHusbandry(realm)?.places[s.id]?.cattle ?? Math.round(s.population / 12));
  pl.tallow += cattle * NE.tallowHead() * (season === "autumn" ? 1 : 0.15);
  // Where the mages light the streets, the lamps burn no oil (N135).
  const lamps = mageLight(realm, s.id) > 0 ? 0 : LAMPS[s.kind];
  if (lamps > 0) {
    const want = lamps * NE.lampOil();
    const fromOil = Math.min(pl.oil, want);
    pl.oil -= fromOil;
    const fromTallow = Math.min(pl.tallow, want - fromOil);
    pl.tallow -= fromTallow;
    pl.lit = r2((fromOil + fromTallow) / want);
  } else pl.lit = 1;
  pl.oil = Math.min(pl.oil, 40 + lamps * 6);
  pl.tallow = Math.min(pl.tallow, 60 + lamps * 6);
  pl.charcoal = Math.min(pl.charcoal, 30);
  pl.wood = r1(pl.wood);
  pl.charcoal = r1(pl.charcoal);
  pl.oil = r1(pl.oil);
  pl.tallow = r1(pl.tallow);
}

// ---------------------------------------------------------------- fodder

/** Hay cut and stacked in summer; horses, oxen and (in winter) the cattle eat; underfed beasts die. */
export function fodderWeek(c: NeedsCtx): number {
  const { realm, s, day, pl } = c;
  const season = seasonOf(day);
  if (season === "summer" || (season === "autumn" && pl.hay < 1)) {
    const hands = c.adults.filter((r) => r.job === "farmer" || r.job === "labourer" || r.job === "herder" || r.job === "farmhand").length;
    pl.hay += hands * 0.3 * NE.hayMake() * (wetDays(realm, s, day) >= 4 ? 0.5 : 1);
  }
  const beasts = config.society.husbandry ? animalsAt(realm, s.id).filter((a) => a.kind === "horse" || a.kind === "ox") : [];
  const hu = peekHusbandry(realm)?.places[s.id];
  const cattle = Math.max(0, hu?.cattle ?? 0);
  // Grazing in summer: horses and oxen still want oats for work; cattle eat hay only when the grass is gone.
  const grazing = season === "summer" ? 0.4 : season === "winter" ? 1 : 0.7;
  const need = beasts.length * NE.horseFeed() * grazing + cattle * (NE.horseFeed() / 3) * (season === "winter" ? 1 : season === "summer" ? 0 : 0.3);
  pl.hayWeek = r1(need);
  const eaten = Math.min(pl.hay, need);
  pl.hay -= eaten;
  pl.fed = need > 0 ? r2(eaten / need) : 1;
  pl.hay = r1(Math.min(pl.hay, Math.max(20, (beasts.length + cattle / 3) * NE.horseFeed() * 30)));
  if (pl.fed >= 0.6) return 0;
  let starved = 0;
  // Underfed: a beast may die of it, the poorest-fed first (by id, so a lived and a caught-up place agree).
  const chance = NE.hungry() * (1 - pl.fed);
  for (const a of beasts) {
    if (neUnit(realm, "starve", a.id, day) >= chance) continue;
    a.died = day;
    a.how = "starved for want of hay";
    starved++;
    count(realm, "beast-starved");
    const owner = c.households.find((h) => h.key === a.hh);
    if (owner) evt(c, "beast-starved", owner.head.id, `starve:${a.id}`, `${owner.head.name}'s ${a.kind} ${a.name} starved for want of hay`, 2, "the hay ran out");
  }
  if (hu && cattle > 0 && neUnit(realm, "starve-cattle", s.id, day) < chance) {
    loseCattle(realm, s.id, 1, day, "starved for want of hay");
    count(realm, "cattle-starved");
    starved++;
  }
  return starved;
}

// ---------------------------------------------------------------- homes

/** Every home wears; a household that can pays a craftsman to mend its worst part; a part worn through falls in. */
export function homesWeek(c: NeedsCtx): Set<number> {
  const { realm, s, day, pl } = c;
  const wet = wetDays(realm, s, day);
  const damp = DAMP_HOMES.has(s.terrain) ? 1.3 : landOfKind(s.terrain).dry ? 0.75 : 1;
  const weather = 0.7 + wet * 0.12 + (seasonOf(day) === "winter" ? 0.2 : 0);
  const leaking = new Set<number>();
  const seen = new Set<string>();
  for (const h of c.households) {
    const home = homeFor(c, h);
    seen.add(String(h.lot));
    // Wear: stuff, weather, salt and marsh air for wood and reed, a crowded house.
    const crowd = h.rows.length > 6 ? 1.2 : 1;
    PARTS.forEach((_, k) => {
      if (home.fell !== undefined && home.fellPart === k) return;
      const m = home.mat[k]!;
      const rot = m === "timber" || m === "wattle" || m === "thatch" || m === "shingle" ? damp : 1;
      home.c[k] = Math.max(0, r1(home.c[k]! - NE.wear() * WEARS[m] * weather * rot * crowd));
    });
    const purse = c.purse(h.key);
    // A fallen part is put back when the household can find the coin; till then it lives in what is left.
    if (home.fell !== undefined) {
      const k = home.fellPart ?? 2;
      const cost = NE.rebuild() + NE.mendCost();
      if (purse && purse.coin >= cost * 2 && takeStuff(c, home, k, home.n[k]!)) {
        const crafter = craftHousehold(c, MENDER[home.mat[k]!]);
        pay(c, purse, crafter?.hh, cost);
        home.c[k] = 80;
        delete home.fell;
        delete home.fellPart;
        home.mended = { day, part: k };
        count(realm, "home-rebuilt");
        evt(c, "home-rebuilt", h.head.id, `rebuilt:${s.id}:${h.lot}:${day}`, `${h.head.name}'s household put back the ${PARTS[k]} of their home${crafter ? ` with ${crafter.row.name}'s help` : ""}`, 2);
      }
      if (home.fell !== undefined && (home.fellPart ?? 2) === 2) leaking.add(h.lot);
      continue;
    }
    // Mend the worst part under the line, if the household can pay (a careful one sooner: N98 temper not read here; coin decides).
    const worst = [0, 1, 2].filter((k) => home.c[k]! < NE.mendBelow()).sort((a, b) => home.c[a]! - home.c[b]!)[0];
    if (worst !== undefined && purse) {
      const pieces = missing(home, worst);
      const cost = Math.round(NE.mendCost() * (1 + pieces / 20));
      if (purse.coin >= cost * 3 && takeStuff(c, home, worst, pieces)) {
        const crafter = craftHousehold(c, MENDER[home.mat[worst]!]);
        pay(c, purse, crafter?.hh, cost);
        home.c[worst] = Math.min(95, home.c[worst]! + 45);
        home.mended = { day, part: worst };
        count(realm, "home-mended");
      }
    }
    if (home.c[2]! < NE.leak()) leaking.add(h.lot);
    // Worn through: it falls in.
    const gone = [0, 1, 2].find((k) => band(home.c[k]!) === 3);
    if (gone !== undefined) {
      home.fell = day;
      home.fellPart = gone;
      count(realm, "home-fell");
      const what = gone === 2 ? "roof" : gone === 1 ? `${home.mat[1]} wall` : "frame";
      evt(c, "home-fell", h.head.id, `fell:${s.id}:${h.lot}:${day}`, `The ${what} of ${h.head.name}'s home fell in, worn through${purse && purse.coin < NE.rebuild() ? "; they cannot pay to put it back" : ""}`, 3, "nobody mended it in time");
      realmNews(realm, day, s.id, "building", `The ${what} of ${h.head.name}'s house in ${s.name} fell in: it had not been mended in years.`, 2, [s.name], { why: "worn through and never mended" });
      note(realm, day, s.id, `${h.head.name}'s ${what} fell in`);
    }
  }
  // Homes nobody lives in any more are forgotten (a household moved or died out); N96 B3 handles houses falling in when a place empties.
  // An empty house (its household moved on or died out) is stripped by the neighbours: beams and stone go back to the market, and it
  // stands a roofless shell until someone moves in. The player's own house is kept by the player's week, not here.
  for (const key of Object.keys(pl.homes)) {
    if (seen.has(key) || Number(key) === pl.player) continue;
    const gone = pl.homes[key]!;
    salvage(c, gone);
    delete pl.homes[key];
    (pl.stripped ??= []).push(Number(key));
  }
  if (pl.stripped) {
    pl.stripped = pl.stripped.filter((lot) => !seen.has(String(lot))).slice(-40);
    if (pl.stripped.length === 0) delete pl.stripped;
  }
  return leaking;
}

/** What is taken from an empty house: a share of its timber and stone, back into the market (thatch and wattle rot where they stand). */
function salvage(c: NeedsCtx, h: Home): void {
  if (!tradeOn()) return;
  let timber = 0;
  let stone = 0;
  h.mat.forEach((m, k) => {
    const g = MEND_GOOD[m];
    const units = h.n[k]! * (h.c[k]! / 100) * g.per * NE.salvage();
    if (g.good === "timber") timber += units;
    else if (g.good === "stone") stone += units;
  });
  if (timber > 0) addStock(c.realm, c.s.id, "timber", timber);
  if (stone > 0) addStock(c.realm, c.s.id, "stone", stone);
  if (timber + stone > 0) count(c.realm, "salvaged");
}

/** The stuff for a mend of `pieces` of a part: timber or stone from the market (N94), thatch from the place's own reed and straw (hay). */
function takeStuff(c: NeedsCtx, home: Home, k: number, pieces: number): boolean {
  return takeMaterial(c, home.mat[k]!, pieces);
}

/** The stuff for `pieces` of a material, from the market or (thatch) the place's own straw; false when it can't be had. */
export function takeMaterial(c: NeedsCtx, m: Material, pieces: number): boolean {
  const g = MEND_GOOD[m];
  if (g.good === null) {
    const straw = pieces * 0.1;
    if (c.pl.hay < straw) return seasonOf(c.day) === "summer" || seasonOf(c.day) === "autumn";
    c.pl.hay -= straw;
    return true;
  }
  if (!tradeOn()) return true;
  const units = pieces * g.per;
  if (stockOf(c.realm, c.s.id, g.good) < units) return false;
  takeStock(c.realm, c.s.id, g.good, units);
  return true;
}

// ---------------------------------------------------------------- what a short week does

/** Cold hearths and dark lanes lower the place's care (N71), and the first short week of a season is news. */
export function shortWeek(c: NeedsCtx): void {
  const { realm, s, day, pl } = c;
  const season = seasonOf(day);
  const coldness = (1 - pl.warm) * (season === "winter" ? 1 : 0.4);
  const dark = 1 - pl.lit;
  const loss = NE.coldCare() * coldness + NE.darkCare() * dark;
  if (loss > 0 && config.society.upkeep) s.care = Math.max(0, Math.min(100, r1(careOf(s) - loss)));
  pl.short ??= {};
  const sh = pl.short;
  const fresh = (last: number | undefined) => last === undefined || day - last > 60;
  if (season === "winter" && pl.warm < 0.6 && fresh(sh.cold)) {
    sh.cold = day;
    count(realm, "cold-week");
    realmNews(realm, day, s.id, "life", `The woodpiles of ${s.name} are running out in the cold; ${pl.warm < 0.3 ? "families are burning their benches and doors" : "families sit in the dark round cold hearths"}.`, 2, [s.name], { why: "not enough wood was cut before winter" });
    note(realm, day, s.id, `cold: ${Math.round(pl.warm * 100)}% of hearths warm`);
  }
  if (pl.lit < 0.5 && LAMPS[s.kind] > 0 && fresh(sh.dark)) {
    sh.dark = day;
    count(realm, "dark-week");
    realmNews(realm, day, s.id, "life", `The street lamps of ${s.name} have gone dark: there is no oil or tallow to burn.`, 2, [s.name], { why: "the lamp oil ran out" });
    note(realm, day, s.id, "the lamps are out");
  }
  if (pl.fed < 0.6 && fresh(sh.hungry)) {
    sh.hungry = day;
    count(realm, "hungry-week");
    realmNews(realm, day, s.id, "life", `The horses and oxen of ${s.name} are going hungry: the hay is nearly gone.`, 2, [s.name], { why: "too little hay was stacked" });
    note(realm, day, s.id, `hungry beasts: ${Math.round(pl.fed * 100)}% fed`);
  }
  if (!pl.forge && fresh(sh.forge)) {
    sh.forge = day;
    count(realm, "cold-forge");
    const smith = c.adults.filter((r) => r.job === "smith").sort(byId)[0];
    if (smith) evt(c, "forge-cold", smith.id, `forge:${s.id}:${day}`, `${smith.name}'s forge stood cold: there was no charcoal`, 2, "no charcoal to be had");
    realmNews(realm, day, s.id, "life", `The forge at ${s.name} stands cold for want of charcoal; no tools are being made.`, 2, [s.name], { why: "no charcoal" });
  }
}

/** For the hover tip: what a building's stuff is called, by part ("beams", "boards", "bundles"). */
export const unitOf = (home: Home, k: number): string => UNIT[home.mat[k]!][1];

import { config } from "../../config.js";
import { plotsOf } from "../farm/fields.js";
import { peekHusbandry } from "../husbandry/state.js";
import { stockOf, takeStock, tradeOn } from "../trade/model.js";
import { seasonOf } from "../weather.js";
import { careOf } from "../upkeep/model.js";
import { muckSoil } from "../wild/deposits.js";
import { LAMPS } from "./model.js";
import { clamp, count, NE, neUnit, note, r1, r2, type Home } from "./state.js";
import { craftHousehold, homeFor, pay, wetDays, woodiness, type NeedsCtx } from "./week.js";

/**
 * N105 fourth cut: nothing is wasted.
 *
 * - **Hides and leather.** Cattle slaughtered in autumn (and a few all year from the butcher) give hides, and so does a beast that starved.
 *   The place's cobblers, or its labourers, lay them in the tan pits with oak bark and water. They come out as leather after `tanWeeks`
 *   (twice as long where the woods are thin and there is little bark). Leather re-soles the households' shoes. A household that can't
 *   re-sole goes barefoot, and a barefoot winter costs the place care (N71). Spare leather and hides go to the market (N94), and a place
 *   with no leather buys it.
 * - **Ash and soap.** Every load burned on a hearth leaves ash. Households boil lye from the ash and soap from lye and spare tallow (what the
 *   lamps don't need). Soap washes the household; a washerwoman uses four times as much. A place that can't wash gets fleas, lice, sores
 *   and fevers, and loses care (N71, which N61 reads). Ash beyond what the soap-boiling wants is spread on the fields as potash (N79 soil).
 *
 * Shown: hides stretched on frames by the tan pits, washing on lines between homes where people can wash, an ash heap by the soap kettle.
 */

/** A household's shoes, made on first sight. */
export function shoesOf(c: NeedsCtx, lot: number, home: Home): number {
  if (home.shoes === undefined) home.shoes = Math.round(45 + neUnit(c.realm, "shoes", c.s.id, lot) * 50);
  return home.shoes;
}

/** Hides from the slaughter into the pits; leather out of them; shoes worn and re-soled. */
export function hidesWeek(c: NeedsCtx, deadBeasts: number): void {
  const { realm, s, day, pl } = c;
  const season = seasonOf(day);
  const cattle = Math.max(0, peekHusbandry(realm)?.places[s.id]?.cattle ?? Math.round(s.population / 12));
  pl.hides = r1((pl.hides ?? 0) + cattle * NE.hides() * (season === "autumn" ? 1 : 1 / 6) + deadBeasts);
  // Into the pits: as many as the hands can lay in this week.
  const hands = c.adults.filter((r) => r.job === "cobbler" || r.job === "tanner").length || Math.min(1, c.adults.filter((r) => r.job === "labourer").length);
  const lay = Math.min(Math.floor(pl.hides), hands * NE.tanHands());
  if (lay > 0) {
    (pl.pits ??= []).push({ day, n: lay });
    pl.hides = r1(pl.hides - lay);
    count(realm, "hides-laid", lay);
  }
  // Out of the pits: tanned hides become leather.
  const weeks = NE.tanWeeks() * (woodiness(realm, s.id) < 0.3 ? 2 : 1);
  if (pl.pits?.length) {
    const done = pl.pits.filter((p) => day - p.day >= weeks * 7);
    if (done.length) {
      const n = done.reduce((a, p) => a + p.n, 0);
      pl.leather = r1((pl.leather ?? 0) + n);
      pl.pits = pl.pits.filter((p) => day - p.day < weeks * 7);
      count(realm, "leather-tanned", n);
    }
    if (pl.pits.length === 0) delete pl.pits;
  }
  // Shoes: worn by walking, faster in the wet; re-soled with half a hide of leather by the cobbler.
  const wet = wetDays(realm, s, day);
  let shod = 0;
  for (const h of c.households) {
    const home = homeFor(c, h);
    let sh = Math.max(0, r1(shoesOf(c, h.lot, home) - NE.shoeWear() * (1 + wet * 0.08)));
    if (sh < 30) {
      const purse = c.purse(h.key);
      const cost = 4;
      if (purse && purse.coin >= cost * 2 && takeLeather(c, 0.5)) {
        pay(c, purse, craftHousehold(c, "cobbler")?.hh, cost);
        sh = 90;
        count(realm, "shoes-soled");
      }
    }
    home.shoes = sh;
    if (sh >= 15) shod++;
  }
  pl.shod = c.households.length ? r2(shod / c.households.length) : 1;
  if (season === "winter" && pl.shod < 1 && config.society.upkeep) s.care = Math.max(0, r1(careOf(s) - NE.barefootCare() * (1 - pl.shod)));
  pl.hides = r1(Math.min(pl.hides, 60));
  pl.leather = r1(Math.min(pl.leather ?? 0, 60));
}

/** Leather for a mend: the place's own, then the market's. */
function takeLeather(c: NeedsCtx, n: number): boolean {
  const pl = c.pl;
  if ((pl.leather ?? 0) >= n) {
    pl.leather = r1(pl.leather! - n);
    return true;
  }
  if (!tradeOn()) return false;
  if (stockOf(c.realm, c.s.id, "leather") < n) return false;
  takeStock(c.realm, c.s.id, "leather", n);
  return true;
}

/** Ash from the hearths; lye and soap boiled from ash and spare tallow; the households wash, or don't; spare ash on the fields. */
export function soapWeek(c: NeedsCtx): void {
  const { realm, s, day, pl } = c;
  pl.ash = r1((pl.ash ?? 0) + (pl.burned ?? 0) * NE.ashPer());
  const n = c.households.length;
  // Boil: two bushels of ash and half a block of tallow a cake... a household boils at most `soapMake` cakes a week, and only with
  // tallow the lamps can spare (four weeks of light kept back).
  const keep = LAMPS[s.kind] * NE.lampOil() * 4;
  const spareTallow = Math.max(0, pl.tallow - keep);
  const want = Math.max(0, n * NE.soapUse() * 4 - (pl.soap ?? 0));
  const boil = Math.min(want, n * NE.soapMake(), pl.ash / 2, spareTallow / 0.5);
  if (boil > 0.05) {
    pl.ash = r1(pl.ash - boil * 2);
    pl.tallow = r1(pl.tallow - boil * 0.5);
    pl.soap = r1((pl.soap ?? 0) + boil);
    count(realm, "soap-boiled", Math.max(1, Math.round(boil)));
  }
  // Wash.
  const washers = c.adults.filter((r) => r.job === "washer").length;
  const need = n * NE.soapUse() + washers * NE.soapUse() * 4;
  const used = Math.min(pl.soap ?? 0, need);
  pl.soap = r1((pl.soap ?? 0) - used);
  pl.washed = need > 0 ? r2(used / need) : 1;
  const dirt = clamp(1 - pl.washed);
  if (dirt > 0 && config.society.upkeep) s.care = Math.max(0, r1(careOf(s) - NE.dirtCare() * dirt));
  pl.short ??= {};
  if (pl.washed < 0.3 && n > 4 && (pl.short.dirty === undefined || day - pl.short.dirty > 90)) {
    pl.short.dirty = day;
    count(realm, "dirty-week");
    note(realm, day, s.id, `no soap: ${Math.round(pl.washed * 100)}% can wash; fleas and lice`);
  }
  // Spare ash: spread on the fields as potash.
  const cap = Math.max(8, n * 3);
  if (pl.ash > cap) {
    const spare = pl.ash - cap;
    pl.ash = r1(cap);
    const plots = plotsOf(realm, s, day);
    if (plots.length) {
      for (const p of plots) muckSoil(realm, s, p.id, (spare * NE.ashSoil()) / plots.length);
      count(realm, "ash-spread");
    }
  }
  pl.soap = r1(Math.min(pl.soap, Math.max(10, n * 3)));
}

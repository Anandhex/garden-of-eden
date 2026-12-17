import type { Purse } from "../estates/state.js";
import { mint, sink } from "../realm/ledger.js";
import { seasonOf } from "../weather.js";
import type { Good } from "../trade/goods.js";
import { addStock, priceOf, stockOf, takeStock, tradeOn } from "../trade/model.js";
import { LAMPS } from "./model.js";
import { count, NE, r1, type PlaceNeeds } from "./state.js";
import type { NeedsCtx } from "./week.js";

/**
 * N105 second cut: a place's stores meet the market (N94). After its week of cutting, burning, rendering and haymaking, a place buys what
 * it is short of and sells what it has spare. Firewood and hay are the households' own, so they pay for them and are paid for them. Lamp
 * oil, tallow and the forge's charcoal are the town's, so its treasury pays and is paid. Each purchase takes from the market's stock and
 * each sale adds to it, so prices follow (a thin wood makes firewood dear), and merchants carry wood, hay and oil from where they are
 * cheap to where they are dear, like any other good.
 */

type Store = "wood" | "charcoal" | "oil" | "tallow" | "hay";
const GOOD_OF: Record<Store, Good> = { wood: "firewood", charcoal: "charcoal", oil: "oil", tallow: "tallow", hay: "hay" };

/** What a place wants in store (`low`: it buys up to this) and holds before it sells (`high`), by store, this season. */
export function storeLevels(c: NeedsCtx): Record<Store, { low: number; high: number }> {
  const { s, day, pl } = c;
  const season = seasonOf(day);
  const cold = season === "autumn" || season === "winter";
  const pile = c.households.length * NE.hearth() * NE.woodpile();
  const forge = (s.buildings.smithy ?? 0) > 0 ? NE.charcoal() * (s.buildings.smithy ?? 1) : 0;
  const lamps = LAMPS[s.kind] * NE.lampOil();
  const hayWeek = pl.hayWeek ?? 0;
  return {
    wood: { low: pile * (cold ? 0.5 : 0.15), high: pile * 1.2 },
    charcoal: { low: forge * 2, high: forge * 4 + 4 },
    // Lamps burn oil first, then tallow: the place keeps four weeks of light between them, and buys the cheaper.
    oil: { low: lamps * 4, high: 32 + LAMPS[s.kind] * 5 },
    tallow: { low: lamps * 4, high: 48 + LAMPS[s.kind] * 5 },
    hay: { low: hayWeek * (cold ? 8 : 2), high: Math.max(16, hayWeek * 24) },
  };
}

/** Split `coin` across the households' purses, as even shares (what rounding leaves goes to the first). */
function payHouseholds(c: NeedsCtx, coin: number): void {
  const purses = c.households.map((h) => c.purse(h.key)).filter((p): p is Purse => p !== undefined);
  if (purses.length === 0 || coin <= 0) return;
  const each = Math.floor(coin / purses.length);
  purses.forEach((p, i) => {
    const n = each + (i === 0 ? coin - each * purses.length : 0);
    p.coin += n;
    p.inc += n;
  });
}

/** What the households can put together this week for `units` at `price`: each gives at most a share of its coin. Returns units bought. */
function householdsBuy(c: NeedsCtx, units: number, price: number): number {
  const purses = c.households.map((h) => c.purse(h.key)).filter((p): p is Purse => p !== undefined && p.coin > 0);
  if (purses.length === 0 || price <= 0) return 0;
  const share = NE.buyShare();
  const pool = purses.reduce((a, p) => a + Math.floor(p.coin * share), 0);
  const n = Math.min(units, pool / price);
  if (n <= 0) return 0;
  let owed = Math.ceil(n * price);
  for (const p of purses) {
    if (owed <= 0) break;
    const give = Math.min(owed, Math.ceil((Math.floor(p.coin * share) / Math.max(1, pool)) * Math.ceil(n * price)), p.coin);
    p.coin -= give;
    p.out += give;
    owed -= give;
  }
  return n;
}

function townBuy(c: NeedsCtx, units: number, price: number, what: string): number {
  const n = Math.min(units, Math.floor(c.s.treasury * NE.buyShare()) / Math.max(0.01, price));
  if (n <= 0) return 0;
  return sink(c.realm, `s:${c.s.id}`, Math.ceil(n * price), what, undefined, c.day) > 0 ? n : 0;
}

/** Buy what the place lacks and sell what it has spare. */
export function marketWeek(c: NeedsCtx): void {
  if (!tradeOn()) return;
  const { realm, s, pl } = c;
  const lv = storeLevels(c);
  // Light: buy only the cheaper of oil and tallow, and only when the two together run low.
  const lightShort = pl.oil + pl.tallow < lv.oil.low;
  const cheapLight: Store = priceOf(realm, s.id, "oil") <= priceOf(realm, s.id, "tallow") * 1.2 ? "oil" : "tallow";
  for (const k of ["wood", "charcoal", "oil", "tallow", "hay"] as const) {
    const g = GOOD_OF[k];
    const have = pl[k];
    const { low, high } = lv[k];
    const price = priceOf(realm, s.id, g);
    const town = k === "charcoal" || k === "oil" || k === "tallow";
    const wantBuy = k === "oil" || k === "tallow" ? (lightShort && k === cheapLight ? lv.oil.low - pl.oil - pl.tallow : 0) : low - have;
    if (wantBuy > 0.5) {
      const can = Math.min(wantBuy, stockOf(realm, s.id, g));
      const got = town ? townBuy(c, can, price, `${g} bought in`) : householdsBuy(c, can, price);
      if (got > 0) {
        takeStock(realm, s.id, g, got);
        pl[k] = r1(pl[k] + got);
        count(realm, `bought-${g}`, Math.max(1, Math.round(got)));
      }
    } else if (have > high + 1) {
      const sell = have - high;
      addStock(realm, s.id, g, sell);
      pl[k] = r1(pl[k] - sell);
      const coin = Math.floor(sell * price * 0.9);
      if (town) mint(realm, `s:${s.id}`, coin, `${g} sold`, undefined, c.day);
      else payHouseholds(c, coin);
      count(realm, `sold-${g}`, Math.max(1, Math.round(sell)));
    }
  }
}

type Extra = "hides" | "leather" | "soap";

/** Fourth cut: hides, leather and soap are the households' (they buy the leather to re-sole and the soap to wash, and sell what's spare). */
export function extrasMarketWeek(c: NeedsCtx): void {
  if (!tradeOn()) return;
  const { realm, s, pl } = c;
  const n = c.households.length;
  const tanners = c.adults.filter((r) => r.job === "cobbler" || r.job === "tanner").length;
  const lv: Record<Extra, { low: number; high: number }> = {
    hides: { low: tanners * NE.tanHands() * 0.5, high: Math.max(8, tanners * NE.tanHands() * 2) },
    leather: { low: n * 0.1, high: n * 0.5 + 6 },
    soap: { low: n * NE.soapUse() * 2, high: n * NE.soapUse() * 8 + 4 },
  };
  for (const g of ["hides", "leather", "soap"] as const) {
    const have = pl[g] ?? 0;
    const price = priceOf(realm, s.id, g);
    if (lv[g].low - have > 0.5) {
      const got = householdsBuy(c, Math.min(lv[g].low - have, stockOf(realm, s.id, g)), price);
      if (got > 0) {
        takeStock(realm, s.id, g, got);
        pl[g] = r1(have + got);
        count(realm, `bought-${g}`, Math.max(1, Math.round(got)));
      }
    } else if (have > lv[g].high + 1) {
      const sell = have - lv[g].high;
      addStock(realm, s.id, g, sell);
      pl[g] = r1(have - sell);
      payHouseholds(c, Math.floor(sell * price * 0.9));
      count(realm, `sold-${g}`, Math.max(1, Math.round(sell)));
    }
  }
}

/** For the admin page: a place's stores against what it wants this season. */
export const storeWords = (pl: PlaceNeeds): string => `wood ${Math.round(pl.wood)}, hay ${Math.round(pl.hay)}, oil ${Math.round(pl.oil)}, tallow ${Math.round(pl.tallow)}, charcoal ${Math.round(pl.charcoal)}`;

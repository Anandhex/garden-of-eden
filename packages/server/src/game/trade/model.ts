import { config } from "../../config.js";
import type { Realm, Settlement } from "../realm/types.js";
import { COVER, GOOD_DEFS, GOODS, GRAIN_EVEN, GRAIN_UNIT, PRICE_CEIL, PRICE_FLOOR, type Good } from "./goods.js";

/**
 * The living economy's state (N94), kept in `realm.society.trade` (no save bump): each place's market (stock and price of every good, what is
 * hoarded and laid by in larders, its wage), the loads on the roads, the merchants' books, the shops' books, the mills and the log.
 *
 * The small API other systems call: `priceOf` / `priceFactorAt` (a good's price at a place, and against its base), `stockOf`, `addStock`,
 * `takeStock`, `recordShipment` (a load put on the road between two places), `wageAt` and `needAt` (how hard the times are, 0..1).
 */
export interface PlaceMarket {
  /** Units in the market, by good (grain is the place's stores and is not kept here). */
  stock: Partial<Record<Good, number>>;
  /** Today's price in copper, by good. */
  price: Partial<Record<Good, number>>;
  /** Held back by granary owners and merchants to raise the price (E4). */
  hoard?: Partial<Record<Good, number>>;
  /** Bought ahead by households afraid of what is coming (E22), eaten before the market's stock. */
  larder?: Partial<Record<Good, number>>;
  /** A hand's wage a day here (E10), and the most people the place has had of late. */
  wage: number;
  peak: number;
  /** The last bread riot (E4), a panic at the market until (E22), how hard the times are (C1, 0..1). */
  riot?: number;
  panic?: number;
  need?: number;
}

export type ShipKind = "trade" | "relief" | "hands" | "pay";

export interface Shipment {
  id: string;
  kind: ShipKind;
  good: Good;
  units: number;
  from: string;
  to: string;
  /** The road's places, from first to last. */
  path: string[];
  depart: number;
  arrive: number;
  /** Who owns it: a merchants' hall (`f:<id>`), a place (`s:<id>`). */
  owner: string;
  /** The merchant (a row id) driving it, and their name. */
  merchant?: string;
  merchantName?: string;
  /** Hired guards by row id (R3), and hands walking with it (E13). */
  guards: string[];
  hands?: string[];
  /** Copper paid for the load where it was bought. */
  paid: number;
  status: "road" | "arrived" | "raided";
  ended?: number;
  /** The band that took it (a pack id) and its name. */
  raidedBy?: string;
  raider?: string;
}

export interface MerchantBook {
  name: string;
  site: string;
  hall: string;
  trips: number;
  profit: number;
  robbed: number;
  /** Broke until this day (they trade no more till then). */
  broke?: number;
  rich?: boolean;
}

export interface ShopBook {
  site: string;
  trade: string;
  name: string;
  /** Copper in the shop's book (takings less costs), from the week it was first counted. */
  book: number;
  weeks: number;
  last: number;
}

export interface Mill {
  kind: "water" | "wind";
  built: number;
  /** The lord's mill: the only one allowed, and it takes a toll on the flour (E17). */
  lord: boolean;
}

export interface TradeState {
  places: Record<string, PlaceMarket>;
  ships: Shipment[];
  merchants: Record<string, MerchantBook>;
  shops: Record<string, ShopBook>;
  mills: Record<string, Mill>;
  /** Shops shut for want of custom, by place: the house's lot and when (shown boarded up for a season). */
  boarded: Record<string, Array<{ lot: number; day: number; trade: string; name: string }>>;
  log: Array<{ day: number; site: string | null; text: string }>;
  next: number;
}

export const peekTrade = (realm: Realm): TradeState | undefined => realm.society?.trade as TradeState | undefined;

export function tradeOf(realm: Realm): TradeState {
  const soc = (realm.society ??= {}) as Record<string, unknown>;
  return (soc.trade ??= { places: {}, ships: [], merchants: {}, shops: {}, mills: {}, boarded: {}, log: [], next: 0 }) as TradeState;
}

export const tradeOn = (): boolean => config.society.trade;

/** What a place keeps of a good: its need a day, times its people, times `COVER` days (at least a little, for a tiny place). */
export function targetOf(s: Pick<Settlement, "population">, g: Good): number {
  return Math.max(1, GOOD_DEFS[g].need * Math.max(5, s.population) * COVER());
}

/** Grain in units: the place's stores. */
export const grainUnits = (s: Pick<Settlement, "food" | "population">): number => Math.max(0, s.food) * Math.max(5, s.population) * GRAIN_UNIT();

/** The price against its base that a stock makes, before the day's smoothing. */
export function stockFactor(stock: number, target: number): number {
  return Math.max(PRICE_FLOOR(), Math.min(PRICE_CEIL(), Math.sqrt(target / Math.max(stock, target * 0.05))));
}

/** Grain's factor from the stores (50 is even; near empty it is three times dearer). */
export const grainFactor = (food: number): number => Math.max(PRICE_FLOOR(), Math.min(PRICE_CEIL(), Math.sqrt(GRAIN_EVEN() / Math.max(2.5, food))));

/** A place's market, made on first use. */
export function marketOf(realm: Realm, site: string): PlaceMarket {
  const st = tradeOf(realm);
  const s = realm.settlements[site];
  let m = st.places[site];
  if (!m) {
    m = { stock: {}, price: {}, wage: 2, peak: s?.population ?? 0 };
    for (const g of GOODS) {
      if (g === "grain") continue;
      m.stock[g] = s ? Math.round(targetOf(s, g) * 100) / 100 : 0;
      m.price[g] = GOOD_DEFS[g].base;
    }
    st.places[site] = m;
  }
  return m;
}

/** A good's price at a place today, in copper (its base where the economy is off or the place has no market yet). */
export function priceOf(realm: Realm, site: string, g: Good): number {
  const s = realm.settlements[site];
  if (!s || !tradeOn()) return GOOD_DEFS[g].base;
  if (g === "grain") return Math.round(GOOD_DEFS.grain.base * grainFactor(s.food) * 100) / 100;
  return peekTrade(realm)?.places[site]?.price[g] ?? GOOD_DEFS[g].base;
}

/** A good's price at a place against its base (1: as usual; 2: twice as dear). */
export const priceFactorAt = (realm: Realm, site: string, g: Good): number => priceOf(realm, site, g) / GOOD_DEFS[g].base;

/** Units of a good in a place's market (grain: its stores in units). */
export function stockOf(realm: Realm, site: string, g: Good): number {
  const s = realm.settlements[site];
  if (!s) return 0;
  if (g === "grain") return grainUnits(s);
  return peekTrade(realm)?.places[site]?.stock[g] ?? targetOf(s, g);
}

/** Put units into a place's market (grain: into its stores). */
export function addStock(realm: Realm, site: string, g: Good, units: number): void {
  const s = realm.settlements[site];
  if (!s || units <= 0) return;
  if (g === "grain") {
    s.food = Math.max(0, Math.min(100, Math.round((s.food + units / (Math.max(5, s.population) * GRAIN_UNIT())) * 10) / 10));
    return;
  }
  const m = marketOf(realm, site);
  m.stock[g] = Math.round(((m.stock[g] ?? 0) + units) * 100) / 100;
}

/** Take up to `units` out of a place's market; returns what was taken. */
export function takeStock(realm: Realm, site: string, g: Good, units: number): number {
  const s = realm.settlements[site];
  if (!s || units <= 0) return 0;
  if (g === "grain") {
    const have = grainUnits(s);
    const n = Math.min(have, units);
    s.food = Math.max(0, Math.round((s.food - n / (Math.max(5, s.population) * GRAIN_UNIT())) * 10) / 10);
    return n;
  }
  const m = marketOf(realm, site);
  const n = Math.min(m.stock[g] ?? 0, units);
  m.stock[g] = Math.round(((m.stock[g] ?? 0) - n) * 100) / 100;
  return n;
}

/** A hand's wage a day at a place (E10). */
export const wageAt = (realm: Realm, site: string): number => (tradeOn() ? (peekTrade(realm)?.places[site]?.wage ?? 2) : 2);

/** How hard the times are at a place, 0..1 (C1): dear bread, empty stores, low pay. */
export const needAt = (realm: Realm, site: string): number => (tradeOn() ? (peekTrade(realm)?.places[site]?.need ?? 0) : 0);

/** Loads on the road now. */
export const shipsOnRoad = (realm: Realm): Shipment[] => (peekTrade(realm)?.ships ?? []).filter((x) => x.status === "road");

/** Write a line in the economy's log (newest last, kept short). */
export function tradeLog(realm: Realm, day: number, site: string | null, text: string): void {
  const st = tradeOf(realm);
  st.log.push({ day, site, text });
  if (st.log.length > 60) st.log.splice(0, st.log.length - 60);
}

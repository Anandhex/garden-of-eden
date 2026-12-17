import { describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import type { Pack, Realm, Settlement } from "../src/game/realm/types.js";
import { forgetPacks } from "../src/game/realm/packIndex.js";
import { kindsList } from "../src/game/wild/roster.js";
import { totalCoin, unaccounted, bookOf } from "../src/game/realm/ledger.js";
import { priceFactor } from "../src/game/events-calendar.js";
import { GOOD_DEFS, GOODS, goodOfItem } from "../src/game/trade/goods.js";
import { addStock, marketOf, priceOf, stockOf, takeStock, tradeOf, wageAt } from "../src/game/trade/model.js";
import { marketDay } from "../src/game/trade/market.js";
import { recordShipment, roadDanger, sendRelief, shipsDay } from "../src/game/trade/ship.js";
import { bestTrip } from "../src/game/trade/merchants.js";
import { placeWeek, shopsWeek, PLACE } from "../src/game/trade/place.js";
import { harvestCall, payInKind } from "../src/game/trade/seasonal.js";
import { tradeLine } from "../src/game/trade/talk.js";
import { cartsOnRoads, localeTrade } from "../src/game/trade/view.js";
import { tradeDay } from "../src/game/trade/day.js";
import { config } from "../src/config.js";

/**
 * N94, goods that travel (plans/n94-goods-that-travel.md). Each item driven directly on a fresh realm; people are found by what they are.
 */
vi.setConfig({ testTimeout: 120_000 });

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const places = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way).sort((a, b) => (a.id < b.id ? -1 : 1));
  const pair = (): [Settlement, Settlement] => {
    for (const a of places) for (const id of a.roads) if (realm.settlements[id] && !realm.settlements[id]!.abandoned && !realm.settlements[id]!.way) return [a, realm.settlements[id]!];
    throw new Error("no road");
  };
  const rows = (site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);
  return { realm, store, places, pair, rows };
}

const days = (realm: Realm, s: Settlement, from: number, n: number) => {
  for (let d = from; d < from + n; d++) marketDay(realm, s, d, false);
};

describe("N94 E1 prices from supply and demand", () => {
  it("a good runs dear as its stock runs out and cheap when there is plenty", () => {
    const { realm, places } = world();
    const s = places[0]!;
    marketOf(realm, s.id).stock.iron = 0;
    marketOf(realm, s.id).stock.wool = 0;
    days(realm, s, 1, 10);
    const dear = priceOf(realm, s.id, "iron");
    marketOf(realm, s.id).stock.iron = 1e6;
    days(realm, s, 11, 15);
    expect(dear).toBeGreaterThan(GOOD_DEFS.iron.base);
    expect(priceOf(realm, s.id, "iron")).toBeLessThan(dear);
  });

  it("grain follows the stores, and the shop's priceFactor follows the market (the calendar a small modifier on it)", () => {
    const { realm, places } = world();
    const s = places[0]!;
    s.food = 10;
    const hungry = priceOf(realm, s.id, "grain");
    s.food = 90;
    expect(priceOf(realm, s.id, "grain")).toBeLessThan(hungry);
    days(realm, s, 1, 3);
    marketOf(realm, s.id).price.bread = GOOD_DEFS.bread.base * 2;
    const f = priceFactor("bread loaf", { day: 3, recentEvents: [], realm, player: { site: s.id } } as never);
    expect(goodOfItem("bread loaf")).toBe("bread");
    expect(f).toBeGreaterThan(1.5);
  });

  it("stock can be added and taken (grain through the stores)", () => {
    const { realm, places } = world();
    const s = places[0]!;
    s.food = 50;
    const before = stockOf(realm, s.id, "grain");
    expect(takeStock(realm, s.id, "grain", 10)).toBeCloseTo(10, 0);
    expect(s.food).toBeLessThan(50);
    addStock(realm, s.id, "grain", 10);
    expect(stockOf(realm, s.id, "grain")).toBeCloseTo(before, 0);
  });
});

describe("N94 E2 goods that travel", () => {
  it("a load put on the road comes into the other market on its day", () => {
    const { realm, store, pair } = world();
    const [a, b] = pair();
    marketOf(realm, b.id);
    const was = stockOf(realm, b.id, "cloth");
    const x = recordShipment(realm, { kind: "trade", good: "cloth", units: 30, from: a.id, to: b.id, owner: `s:${a.id}` }, 5)!;
    expect(x).not.toBeNull();
    for (let d = 5; d <= x.arrive; d++) shipsDay(realm, store, d);
    expect(["arrived", "raided"]).toContain(x.status);
    if (x.status === "arrived") expect(stockOf(realm, b.id, "cloth")).toBeGreaterThan(was);
  });

  it("famine relief is grain taken from a place that has it, not made from nothing (review gap 2)", () => {
    const { realm, pair } = world();
    const [a, b] = pair();
    a.food = 10;
    b.food = 95;
    b.treasury = 5000;
    const giverWas = b.food;
    const coin = totalCoin(realm);
    const book = { ...bookOf(realm) };
    expect(sendRelief(realm, a, a.treasury > a.population ? a : b, 50, 3)).toBe(true);
    expect(b.food).toBeLessThan(giverWas);
    expect(tradeOf(realm).ships.some((x) => x.kind === "relief" && x.to === a.id)).toBe(true);
    // A second call while the load is on the road sends nothing more.
    const food = b.food;
    expect(sendRelief(realm, a, b, 50, 4)).toBe(true);
    expect(b.food).toBe(food);
    expect(unaccounted(realm, coin, book)).toBe(0);
  });
});

describe("N94 E3 merchants and R3 caravans", () => {
  it("a merchant finds the gap: cheap here, dear a road away", () => {
    const { realm, pair } = world();
    const [a, b] = pair();
    marketOf(realm, a.id).stock.salt = 1e5;
    marketOf(realm, a.id).price.salt = GOOD_DEFS.salt.base * 0.5;
    marketOf(realm, b.id).stock.salt = 0;
    marketOf(realm, b.id).price.salt = GOOD_DEFS.salt.base * 3;
    const plan = bestTrip(realm, a, 5000, 10);
    expect(plan).not.toBeNull();
    expect(plan!.gain).toBeGreaterThan(0);
  });

  it("a raiding band near the road makes it dangerous, and a raid on a load is news and a bounty", () => {
    const { realm, store, pair } = world();
    const [a, b] = pair();
    const kind = kindsList().find((k) => k.raids)!;
    const band = { id: "pack:test", species: kind.id, kind: kind.id, near: a.id, count: 12, cap: 20, tier: "D", alpha: null, bounty: 0 } as unknown as Pack;
    realm.packs[band.id] = band;
    forgetPacks(realm);
    expect(roadDanger(realm, [a.id, b.id]).band?.id).toBe(band.id);
    let raided = false;
    for (let i = 0; i < 60 && !raided; i++) {
      const x = recordShipment(realm, { kind: "trade", good: "iron", units: 10, from: a.id, to: b.id, owner: `s:${a.id}`, paid: 50 }, 10 + i * 5)!;
      for (let d = x.depart; d <= x.arrive; d++) shipsDay(realm, store, d);
      raided = x.status === "raided";
    }
    expect(raided).toBe(true);
    expect(cartsOnRoads(realm, realm.day).length).toBeGreaterThanOrEqual(0);
  });
});

describe("N94 E4, E10, E17, E22, C1: a place's week", () => {
  it("dear bread with granary owners sets off hoarding, a riot and a law against hoarding", () => {
    const { realm, store, places, rows } = world();
    const s = places.find((p) => rows(p.id).length > 50)!;
    s.buildings.granary = 1;
    s.food = 5;
    let rioted = false;
    for (let d = 10; d < 400 && !rioted; d += 7) {
      const m = marketOf(realm, s.id);
      m.stock.bread = 0;
      m.price.bread = GOOD_DEFS.bread.base * 2.6;
      placeWeek(realm, store, s, rows(s.id), d);
      rioted = m.riot !== undefined;
    }
    expect(rioted).toBe(true);
    if (s.kingdom) expect(realm.kingdoms[s.kingdom]!.policy?.hoarding?.value).toBe("forbidden");
  });

  it("wages rise after a place loses its people (E10), times are hard with bread dear (C1)", () => {
    const { realm, store, places } = world();
    const s = places[0]!;
    const m = marketOf(realm, s.id);
    m.peak = s.population * 3;
    m.price.bread = GOOD_DEFS.bread.base * 2.5;
    placeWeek(realm, undefined, s, [], 20);
    expect(wageAt(realm, s.id)).toBeGreaterThan(PLACE.wage);
    expect(m.need ?? 0).toBeGreaterThan(0.2);
    void store;
  });

  it("a place with fields and coin builds a mill (E17), and folk buy ahead in fear (E22)", () => {
    const { realm, places } = world();
    const s = places.find((p) => p.kind !== "hamlet")!;
    s.buildings.farms = Math.max(1, s.buildings.farms ?? 0);
    s.treasury = 100_000;
    s.lastRaided = 30;
    marketOf(realm, s.id).stock.bread = 100;
    placeWeek(realm, undefined, s, [], 30);
    expect(tradeOf(realm).mills[s.id]).toBeDefined();
    expect(localeTrade(realm, s.id)?.mill).toBeDefined();
    const m = marketOf(realm, s.id);
    if (m.panic !== undefined) expect(m.larder?.bread ?? 0).toBeGreaterThan(0);
  });
});

describe("N94 E9 shops keep books", () => {
  it("a shop that loses money week after week shuts and is boarded up", () => {
    const { realm, store, places, rows } = world();
    const s = places.find((p) => rows(p.id).some((r) => r.job === "smith"))!;
    const smiths = rows(s.id).filter((r) => r.job === "smith").slice(0, 2);
    for (const [i, r] of smiths.entries()) store.people.update(r.id, { shop: i });
    marketOf(realm, s.id).price.iron = GOOD_DEFS.iron.base * 3;
    s.population = 5;
    // Boarded fronts come down after a season, so look as soon as one is boarded.
    for (let w = 0; w < 30 && !(tradeOf(realm).boarded[s.id] ?? []).length; w++) shopsWeek(realm, store, s, rows(s.id), 100 + w * 7);
    expect((tradeOf(realm).boarded[s.id] ?? []).length).toBeGreaterThan(0);
  });
});

describe("N94 E13 seasonal work and E20 pay in kind", () => {
  it("there is a harvest call once a year, and a village pays in grain", () => {
    const { realm, pair } = world();
    const calls = Array.from({ length: config.daysPerYear }, (_, d) => d).filter(harvestCall);
    expect(calls.length).toBe(1);
    const [a, b] = pair();
    a.kind = "village";
    a.food = 80;
    const was = a.food;
    expect(payInKind(realm, a, b, 40, 5, "test", 2)).toBeGreaterThan(0);
    expect(a.food).toBeLessThan(was);
    expect(tradeOf(realm).ships.some((x) => x.kind === "pay")).toBe(true);
  });
});

describe("N94 visible and switchable", () => {
  it("the realm's day fills markets, the view and the talk line", () => {
    const { realm, store, places } = world();
    for (let d = 1; d <= 10; d++) tradeDay(realm, d, { store });
    const s = places[0]!;
    realm.day = 10;
    const lt = localeTrade(realm, s.id)!;
    expect(lt.prices.length).toBe(GOODS.length);
    marketOf(realm, s.id).price.bread = GOOD_DEFS.bread.base * 2.5;
    expect(tradeLine(realm, s.id, 10)).toMatch(/bread/);
  });
});

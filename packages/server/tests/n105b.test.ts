import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { setTuning } from "../src/catalog/tuning.js";
import { EVENT_KINDS } from "../src/game/events.js";
import { estatesPart } from "../src/game/estates/state.js";
import { placeLe } from "../src/game/learning/state.js";
import { GOODS, SUPPLY_GOODS, goodOfItem } from "../src/game/trade/goods.js";
import { addStock, stockOf, takeStock } from "../src/game/trade/model.js";
import { seasonOf } from "../src/game/weather.js";
import { kitWeek, spoilWeek } from "../src/game/supply/kit.js";
import { marketWeek, storeLevels } from "../src/game/supply/market.js";
import { placeNeeds } from "../src/game/supply/state.js";
import { boatsLaidUp, pierDown, thingsWanted, thingsWeek, thingWords } from "../src/game/supply/things.js";
import { homeFor, needsCtx, wetDays } from "../src/game/supply/week.js";
import { homeTip, localeNeeds } from "../src/game/supply/view.js";

/**
 * N105 second cut (plans/n105-everything-needs-something.md): stores meet the market, piers, boats and carts wear and give way, tools and
 * clothes wear and are bought new, and stores spoil in the wet. Each part is driven directly on a fresh realm; people are found by what they
 * are, never by name.
 */
vi.setConfig({ testTimeout: 120_000 });

const changed: string[] = [];
const knob = (k: string, v: number) => {
  changed.push(k);
  expect(setTuning({ key: `supply.${k}`, value: v }, 0, "test").ok).toBe(true);
};
afterEach(() => {
  for (const k of changed.splice(0)) setTuning({ key: `supply.${k}`, value: null }, 0, "test");
});

type R = ReturnType<typeof generateRealm>;
function world(seed = 1, pick?: (realm: R, id: string) => boolean, min = 60) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= min && !realm.settlements[id]!.way && (!pick || pick(realm, id)))!;
  expect(site).toBeDefined();
  const rowsAt = (at: string) => (store.people.loadSite(at, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
  return { realm, store, site, rowsAt, s: realm.settlements[site]! };
}
type W = ReturnType<typeof world>;
const ctx = (w: W, day: number) => {
  // A first-seen place lays by its stores; these tests set their own, so the place is a week old.
  placeNeeds(w.realm, w.site).week = 1;
  return needsCtx(w.realm, w.store, w.s, w.rowsAt(w.site), day);
};
const dayIn = (season: string, from = 8) => {
  for (let d = from; d < from + 400; d++) if (seasonOf(d) === season) return d;
  throw new Error(`no ${season}`);
};
const purses = (w: W, coin: number) => {
  const e = estatesPart(w.realm);
  for (const r of w.rowsAt(w.site)) if (r.home !== null) e.purses[`hh:${w.site}:${r.home}`] = { coin, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0 };
};
const coinOf = (w: W) => Object.entries(estatesPart(w.realm).purses).filter(([k]) => k.startsWith(`hh:${w.site}:`)).reduce((a, [, p]) => a + p.coin, 0);

describe("N105 goods", () => {
  it("firewood, charcoal, oil, tallow and hay are goods of the market, and items are priced as them", () => {
    for (const g of SUPPLY_GOODS) expect(GOODS).toContain(g);
    expect(goodOfItem("firewood")).toBe("firewood");
    expect(goodOfItem("tallow candle")).toBe("tallow");
    expect(EVENT_KINDS).toContain("thing-broke");
  });
});

describe("N105 stores and the market", () => {
  it("a place short of firewood before winter buys it, the households pay and the market's stock falls; a glut is sold", () => {
    const w = world(1);
    const day = dayIn("autumn");
    purses(w, 200);
    const pl = placeNeeds(w.realm, w.site);
    pl.wood = 0;
    addStock(w.realm, w.site, "firewood", 5000);
    const c = ctx(w, day);
    const low = storeLevels(c).wood.low;
    expect(low).toBeGreaterThan(0);
    const coin = coinOf(w);
    const stock = stockOf(w.realm, w.site, "firewood");
    marketWeek(c);
    expect(pl.wood).toBeGreaterThan(0);
    expect(coinOf(w)).toBeLessThan(coin);
    expect(stockOf(w.realm, w.site, "firewood")).toBeLessThan(stock);
    // Far more than it holds: the spare goes to market and the households are paid.
    pl.wood = storeLevels(c).wood.high + 300;
    const before = coinOf(w);
    const st = stockOf(w.realm, w.site, "firewood");
    marketWeek(ctx(w, day + 7));
    expect(coinOf(w)).toBeGreaterThan(before);
    expect(stockOf(w.realm, w.site, "firewood")).toBeGreaterThan(st);
  });

  it("with nothing in the market, nothing is bought and no coin moves", () => {
    const w = world(1);
    const day = dayIn("autumn");
    purses(w, 200);
    const pl = placeNeeds(w.realm, w.site);
    pl.wood = 0;
    takeStock(w.realm, w.site, "firewood", 1e9);
    const coin = coinOf(w);
    marketWeek(ctx(w, day));
    expect(pl.wood).toBe(0);
    expect(coinOf(w)).toBe(coin);
  });
});

describe("N105 piers, boats and carts", () => {
  it("a place with a quay keeps a pier and its boats; a deck worn through gives way, stops the trade and is put back when the town can pay", () => {
    const w = world(1);
    const day = dayIn("spring");
    placeLe(w.realm, w.site).boats = { fishing: 2, trade: 1, ferry: false, quay: true };
    const c = ctx(w, day);
    const want = thingsWanted(w.realm, c);
    expect(want.pier).toBe(1);
    expect(want.boat).toBe(3);
    thingsWeek(c);
    const things = placeNeeds(w.realm, w.site).things!;
    expect(things.pier).toBeDefined();
    expect(Object.keys(things).filter((k) => k.startsWith("boat"))).toHaveLength(3);
    // The town is broke and the deck is rotten: it gives way.
    w.s.treasury = 0;
    things.pier!.c[1] = 5;
    thingsWeek(ctx(w, day + 7));
    expect(things.pier!.broken).toBe(day + 7);
    expect(pierDown(w.realm, w.site)).toBe(true);
    expect(localeNeeds(w.realm, w.site, day + 7)?.pier?.down).toBe(true);
    expect(thingWords(things.pier!)).toMatch(/deck gave way/);
    // Coin and timber: put back.
    w.s.treasury = 5000;
    addStock(w.realm, w.site, "timber", 500);
    thingsWeek(ctx(w, day + 14));
    expect(things.pier!.broken).toBeUndefined();
    expect(pierDown(w.realm, w.site)).toBe(false);
  });

  it("a boat's hull worn through lays it up on the shore; fewer boats wanted, the last are given up", () => {
    const w = world(1);
    const day = dayIn("summer");
    placeLe(w.realm, w.site).boats = { fishing: 2, trade: 0, ferry: false, quay: false };
    w.s.treasury = 0;
    purses(w, 0);
    thingsWeek(ctx(w, day));
    const things = placeNeeds(w.realm, w.site).things!;
    things.boat0!.c[0] = 5;
    thingsWeek(ctx(w, day + 7));
    expect(boatsLaidUp(w.realm, w.site)).toBe(1);
    placeLe(w.realm, w.site).boats = { fishing: 0, trade: 0, ferry: false, quay: false };
    thingsWeek(ctx(w, day + 14));
    expect(Object.keys(placeNeeds(w.realm, w.site).things ?? {}).filter((k) => k.startsWith("boat"))).toHaveLength(0);
  });
});

describe("N105 kit and keeping", () => {
  it("worn tools are bought new from the market when the household can pay; a poor household's clothes go to rags and the tip says so", () => {
    const w = world(1);
    const day = dayIn("spring");
    addStock(w.realm, w.site, "tools", 500);
    addStock(w.realm, w.site, "cloth", 500);
    purses(w, 1000);
    const c = ctx(w, day);
    const h = c.households[0]!;
    const home = homeFor(c, h);
    home.kit = [30, 30];
    kitWeek(c);
    expect(home.kit[0]).toBe(90);
    expect(home.kit[1]).toBe(90);
    purses(w, 0);
    home.kit = [90, 10];
    kitWeek(ctx(w, day + 7));
    expect(home.kit[1]).toBeLessThan(20);
    expect(homeTip(w.realm, w.site, h.lot)).toMatch(/rags/);
  });

  it("a wet week moulders hay and spoils stores; salt in the market keeps them better", () => {
    const run = (salt: boolean) => {
      const w = world(1);
      let day = 8;
      while (wetDays(w.realm, w.s, day) < 3 && day < 400) day++;
      const pl = placeNeeds(w.realm, w.site);
      pl.hay = 100;
      w.s.food = 50;
      if (salt) addStock(w.realm, w.site, "salt", 1000);
      else takeStock(w.realm, w.site, "salt", 1e9);
      spoilWeek(ctx(w, day), new Set());
      return { hay: pl.hay, food: w.s.food };
    };
    const dry = run(false);
    const salted = run(true);
    expect(dry.hay).toBeLessThan(100);
    expect(dry.food).toBeLessThan(50);
    expect(salted.food).toBeGreaterThan(dry.food);
  });
});

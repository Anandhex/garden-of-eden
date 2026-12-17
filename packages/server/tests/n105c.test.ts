import { afterEach, describe, expect, it, vi } from "vitest";
import type { PersonRow } from "../src/store/peopleStore.js";
import { setTuning } from "../src/catalog/tuning.js";
import { estatesPart } from "../src/game/estates/state.js";
import { placeLe } from "../src/game/learning/state.js";
import { addStock, stockOf, takeStock } from "../src/game/trade/model.js";
import { seasonOf } from "../src/game/weather.js";
import { errandDone, ERRANDS } from "../src/game/boardjobs/errand.js";
import { armsOf, armsWeek, booksWeek, watchArmed } from "../src/game/supply/extras.js";
import { supplyErrandDone, supplyWants } from "../src/game/supply/errands.js";
import { supplyPlayerDay } from "../src/game/supply/player.js";
import { placeNeeds } from "../src/game/supply/state.js";
import { thingsWeek } from "../src/game/supply/things.js";
import { homesWeek, needsCtx, wetDays } from "../src/game/supply/week.js";
import { homeTip, localeNeeds } from "../src/game/supply/view.js";
import type { PlayerState } from "../src/npc/types.js";
import { worldAt } from "./worlds.js";

/**
 * N105 third cut (plans/n105-everything-needs-something.md): salvage of empty houses, the watch's arms, damp books, the player's own house,
 * and board jobs for firewood and mending. Each starts from a fixed world (tests/worlds.ts) and drives one part directly.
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

function world(min = 60) {
  const { realm, store } = worldAt(1, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= min && !realm.settlements[id]!.way)!;
  expect(site).toBeDefined();
  const rowsAt = (at: string) => (store.people.loadSite(at, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
  return { realm, store, site, rowsAt, s: realm.settlements[site]! };
}
type W = ReturnType<typeof world>;
const ctx = (w: W, day: number, rows = w.rowsAt(w.site)) => {
  placeNeeds(w.realm, w.site).week = 1;
  return needsCtx(w.realm, w.store, w.s, rows, day);
};
const dayIn = (season: string, from = 8) => {
  for (let d = from; d < from + 400; d++) if (seasonOf(d) === season) return d;
  throw new Error(`no ${season}`);
};

describe("N105 salvage", () => {
  it("an empty house is stripped: its timber goes back to the market and it is drawn as a shell until someone moves in", () => {
    const w = world();
    const day = dayIn("spring");
    const rows = w.rowsAt(w.site);
    homesWeek(ctx(w, day, rows));
    const pl = placeNeeds(w.realm, w.site);
    const lot = Number(Object.keys(pl.homes)[0]);
    const timber = stockOf(w.realm, w.site, "timber");
    // The household of that lot is gone this week.
    homesWeek(ctx(w, day + 7, rows.filter((r) => r.home !== lot)));
    expect(pl.homes[String(lot)]).toBeUndefined();
    expect(pl.stripped).toContain(lot);
    expect(stockOf(w.realm, w.site, "timber")).toBeGreaterThan(timber);
    expect(localeNeeds(w.realm, w.site, day + 7)!.homes.find((h) => h.lot === lot)?.roof).toBe(3);
    // Someone moves in: it is a home again.
    homesWeek(ctx(w, day + 14, rows));
    expect(pl.stripped ?? []).not.toContain(lot);
    expect(pl.homes[String(lot)]).toBeDefined();
  });
});

describe("N105 the watch's arms and the books", () => {
  it("arms rust; under 40 the town buys blades; a watch with rusty arms catches less", () => {
    const w = world();
    const day = dayIn("autumn");
    const pl = placeNeeds(w.realm, w.site);
    pl.arms = 30;
    w.s.treasury = 0;
    armsWeek(ctx(w, day));
    expect(pl.arms).toBeLessThan(30);
    expect(watchArmed(w.realm, w.site)).toBeLessThan(1);
    w.s.treasury = 50_000;
    addStock(w.realm, w.site, "weapons", 100);
    armsWeek(ctx(w, day + 7));
    expect(pl.arms).toBe(90);
    expect(armsOf(w.realm, w.site)).toBe(0.9);
    expect(watchArmed(w.realm, w.site)).toBe(1);
  });

  it("damp spoils books in a wet week", () => {
    const w = world();
    let day = 8;
    while (wetDays(w.realm, w.s, day) < 3 && day < 400) day++;
    const le = placeLe(w.realm, w.site);
    le.books = 100;
    booksWeek(ctx(w, day), new Set());
    expect(le.books).toBeLessThan(100);
  });
});

describe("N105 the player's house", () => {
  it("burns firewood bought from the market, is mended when the player can pay, and is one of the place's homes", () => {
    const w = world();
    const day = dayIn("winter", 14);
    const d7 = day + ((7 - (day % 7)) % 7);
    // No coin and no firewood in the cold: the house stands cold.
    const p = { money: 0, home: { site: w.site, building: 9999 } } as unknown as PlayerState;
    takeStock(w.realm, w.site, "firewood", 1e9);
    expect(supplyPlayerDay(w.realm, p, d7).join(" ")).toMatch(/cold/);
    const pl = placeNeeds(w.realm, w.site);
    const home = pl.homes["9999"]!;
    expect(home).toBeDefined();
    // Coin and firewood in the market: it is bought.
    p.money = 5000;
    addStock(w.realm, w.site, "firewood", 500);
    const wood = stockOf(w.realm, w.site, "firewood");
    supplyPlayerDay(w.realm, p, d7 + 7);
    expect(stockOf(w.realm, w.site, "firewood")).toBeLessThan(wood);
    expect(p.money).toBeLessThan(5000);
    // The roof is failing: a carpenter mends it, and the house is kept through the place's own week.
    home.c[2] = 20;
    addStock(w.realm, w.site, "timber", 500);
    addStock(w.realm, w.site, "stone", 500);
    const lines = supplyPlayerDay(w.realm, p, d7 + 14);
    expect(lines.join(" ")).toMatch(/mended the roof/);
    homesWeek(ctx(w, d7 + 14));
    expect(pl.homes["9999"]).toBeDefined();
    home.c[2] = 50;
    expect(homeTip(w.realm, w.site, 9999)).toMatch(/roof/);
  });
});

describe("N105 board jobs", () => {
  it("a town short of firewood in the cold posts for it; one with a broken pier posts for menders; doing them changes the place", () => {
    expect(ERRANDS).toContain("firewood");
    expect(ERRANDS).toContain("mend");
    const w = world();
    const day = dayIn("winter", 14);
    const pl = placeNeeds(w.realm, w.site);
    homesWeek(ctx(w, day));
    pl.wood = 0;
    expect(supplyWants(w.realm, w.site, "firewood", day)).toBe(true);
    expect(supplyErrandDone(w.realm, w.site, "firewood")).toMatch(/firewood/);
    expect(pl.wood).toBeGreaterThan(0);
    // A broken pier.
    placeLe(w.realm, w.site).boats = { fishing: 1, trade: 1, ferry: false, quay: true };
    w.s.treasury = 0;
    for (const k of Object.keys(estatesPart(w.realm).purses)) if (k.startsWith(`hh:${w.site}:`)) estatesPart(w.realm).purses[k]!.coin = 0;
    thingsWeek(ctx(w, day));
    pl.things!.pier!.c[1] = 3;
    thingsWeek(ctx(w, day + 7));
    expect(supplyWants(w.realm, w.site, "mend", day + 7)).toBe(true);
    const r = errandDone(w.realm, { site: w.site, target: "mend", tier: "G" }, 50, () => 0.1);
    expect(r.ok).toBe(true);
    expect(pl.things!.pier!.broken).toBeUndefined();
    expect(supplyWants(w.realm, w.site, "mend", day + 7)).toBe(false);
  });
});

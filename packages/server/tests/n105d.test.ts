import { afterEach, describe, expect, it, vi } from "vitest";
import type { PersonRow } from "../src/store/peopleStore.js";
import { setTuning } from "../src/catalog/tuning.js";
import { estatesPart } from "../src/game/estates/state.js";
import { addStock, takeStock } from "../src/game/trade/model.js";
import { seasonOf } from "../src/game/weather.js";
import { hidesWeek, soapWeek } from "../src/game/supply/byproducts.js";
import { kitWeek } from "../src/game/supply/kit.js";
import { pestsWeek } from "../src/game/supply/pests.js";
import { fraudWeek, qWear, qualityOf } from "../src/game/supply/quality.js";
import { NE, placeNeeds } from "../src/game/supply/state.js";
import { homesWeek, needsCtx } from "../src/game/supply/week.js";
import { homeTip, localeNeeds } from "../src/game/supply/view.js";
import { worldAt } from "./worlds.js";

/**
 * N105 fourth cut (plans/n105-everything-needs-something.md): hides and leather, ash and soap, quality and fraud, pests. Each starts from
 * a fixed world (tests/worlds.ts) and drives one part directly.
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
/** Every household of the place gets a purse holding `coin` (the fixed world may not have weighed them yet). */
const purses = (w: W, coin: number) => {
  const all = estatesPart(w.realm).purses;
  for (const r of w.rowsAt(w.site)) {
    if (r.home === null) continue;
    const p = (all[`hh:${w.site}:${r.home}`] ??= { coin: 0, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0 });
    p.coin = coin;
  }
};

describe("N105 hides and leather", () => {
  it("hides go into the tan pits and come out as leather; shoes are re-soled from it", () => {
    const w = world();
    const day = dayIn("spring");
    const pl = placeNeeds(w.realm, w.site);
    homesWeek(ctx(w, day));
    pl.hides = 30;
    pl.leather = 0;
    hidesWeek(ctx(w, day), 0);
    expect((pl.pits ?? []).reduce((a, p) => a + p.n, 0)).toBeGreaterThan(0);
    expect(localeNeeds(w.realm, w.site, day)!.tannery).toBeDefined();
    // Long enough for even thin woods (twice the weeks): the first pit is leather.
    hidesWeek(ctx(w, day + NE.tanWeeks() * 14 + 7), 0);
    expect(pl.leather!).toBeGreaterThan(0);
    // Worn shoes, leather and coin: re-soled.
    for (const h of Object.values(pl.homes)) h.shoes = 20;
    pl.leather = 500;
    purses(w, 1000);
    hidesWeek(ctx(w, day + NE.tanWeeks() * 14 + 14), 0);
    expect(Object.values(pl.homes).some((h) => h.shoes === 90)).toBe(true);
  });

  it("with no leather to be had, households go barefoot, and it shows", () => {
    const w = world();
    const day = dayIn("winter", 14);
    const pl = placeNeeds(w.realm, w.site);
    homesWeek(ctx(w, day));
    for (const h of Object.values(pl.homes)) h.shoes = 5;
    pl.leather = 0;
    pl.hides = 0;
    takeStock(w.realm, w.site, "leather", 1e9);
    hidesWeek(ctx(w, day), 0);
    expect(pl.shod).toBe(0);
    expect(localeNeeds(w.realm, w.site, day)!.barefoot).toBe(100);
    const lot = Object.keys(pl.homes)[0]!;
    expect(homeTip(w.realm, w.site, Number(lot))).toMatch(/barefoot/);
  });
});

describe("N105 ash and soap", () => {
  it("hearth ash and spare tallow boil soap; households wash; with no soap the place loses care", () => {
    const w = world();
    const day = dayIn("spring");
    const pl = placeNeeds(w.realm, w.site);
    homesWeek(ctx(w, day));
    pl.burned = 40;
    pl.ash = 0;
    pl.tallow = 200;
    pl.soap = 0;
    soapWeek(ctx(w, day));
    expect(pl.washed!).toBeGreaterThan(0);
    // No ash, no tallow, no soap: nobody washes.
    pl.burned = 0;
    pl.ash = 0;
    pl.tallow = 0;
    pl.soap = 0;
    w.s.care = 80;
    soapWeek(ctx(w, day + 7));
    expect(pl.washed).toBe(0);
    expect(w.s.care).toBeLessThan(80);
    expect(localeNeeds(w.realm, w.site, day + 7)!.washing).toBeUndefined();
  });
});

describe("N105 quality and fraud", () => {
  it("a master's work is good and wears slower; an apprentice's is poor", () => {
    expect(qualityOf({ skill: 5 } as PersonRow)).toBe(2);
    expect(qualityOf({ skill: 2 } as PersonRow)).toBe(1);
    expect(qualityOf({ skill: 0 } as PersonRow)).toBe(0);
    expect(qualityOf(undefined)).toBe(1);
    expect(qWear(0)).toBeGreaterThan(qWear(1));
    expect(qWear(2)).toBeLessThan(qWear(1));
  });

  it("tools bought get a quality", () => {
    const w = world();
    const day = dayIn("spring");
    const pl = placeNeeds(w.realm, w.site);
    homesWeek(ctx(w, day));
    for (const h of Object.values(pl.homes)) h.kit = [10, 90];
    addStock(w.realm, w.site, "tools", 500);
    purses(w, 5000);
    kitWeek(ctx(w, day));
    expect(Object.values(pl.homes).some((h) => h.q !== undefined)).toBe(true);
  });

  it("a cheat takes from the households and is caught in the end: pays back, is fined, the shop shown shut", () => {
    const w = world();
    const day = dayIn("spring");
    const pl = placeNeeds(w.realm, w.site);
    const rows = w.rowsAt(w.site);
    const cheat = ctx(w, day, rows).adults.find((r) => r.home !== null)!;
    expect(cheat).toBeDefined();
    purses(w, 200);
    knob("catch_cheat", 0);
    pl.cheats = { [cheat.id]: { name: cheat.name, since: day, how: "poor goods sold as good", took: 30, shop: 3 } };
    fraudWeek(ctx(w, day, rows));
    expect(pl.cheats?.[cheat.id]).toBeDefined();
    knob("catch_cheat", 1);
    knob("fine", 10);
    pl.arms = 100;
    const treasury = w.s.treasury;
    // Caught within a few weeks (the catch is a chance, high with a sharp watch).
    let at = day;
    for (let k = 1; k <= 12 && pl.cheats?.[cheat.id]; k++) {
      at = day + k * 7;
      fraudWeek(ctx(w, at, rows));
    }
    expect(pl.cheats?.[cheat.id]).toBeUndefined();
    expect(pl.caught?.some((x) => x.id === cheat.id)).toBe(true);
    expect(w.s.treasury).toBeGreaterThan(treasury);
    expect(localeNeeds(w.realm, w.site, at)!.shut).toContain(3);
  });
});

describe("N105 pests", () => {
  it("woodworm eats a home's timber until it is tarred; tarred homes are safe and shown", () => {
    const w = world();
    const day = dayIn("summer");
    const pl = placeNeeds(w.realm, w.site);
    homesWeek(ctx(w, day));
    knob("worm", 0.2);
    purses(w, 0);
    pl.tar = 0;
    pl.coaled = 0;
    for (let k = 0; k < 6; k++) pestsWeek(ctx(w, day + k * 7));
    const wormy = Object.entries(pl.homes).filter(([, h]) => h.worm);
    expect(wormy.length).toBeGreaterThan(0);
    expect(localeNeeds(w.realm, w.site, day + 35)!.worm!.length).toBeGreaterThan(0);
    // Tar and coin: the worm is tarred out.
    pl.tar = 1000;
    purses(w, 1000);
    pestsWeek(ctx(w, day + 42));
    expect(Object.values(pl.homes).some((h) => h.tarred !== undefined && !h.worm)).toBe(true);
    expect(localeNeeds(w.realm, w.site, day + 42)!.tarred!.length).toBeGreaterThan(0);
  });

  it("mice breed in full stores and eat them", () => {
    const w = world();
    const day = dayIn("autumn");
    const pl = placeNeeds(w.realm, w.site);
    knob("mice", 1);
    pl.mice = 0.5;
    w.s.food = 80;
    pestsWeek(ctx(w, day));
    expect(w.s.food).toBeLessThan(80);
  });
});

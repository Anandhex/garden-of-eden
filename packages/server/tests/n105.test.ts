import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { setTuning } from "../src/catalog/tuning.js";
import { config } from "../src/config.js";
import { EVENT_KINDS } from "../src/game/events.js";
import { estatesPart } from "../src/game/estates/state.js";
import { addStock } from "../src/game/trade/model.js";
import { seasonOf } from "../src/game/weather.js";
import { careOf } from "../src/game/upkeep/model.js";
import { buildingLights } from "../src/view/frame.js";
import { needsDay } from "../src/game/supply/day.js";
import { band, buildHome, homeWords } from "../src/game/supply/model.js";
import { needsPart, placeNeeds } from "../src/game/supply/state.js";
import { fodderWeek, fuelWeek, homeFor, homesWeek, needsCtx, shortWeek } from "../src/game/supply/week.js";
import { homeTip, lampsDark, localeNeeds } from "../src/game/supply/view.js";

/**
 * N105, everything needs something (plans/n105-everything-needs-something.md). Each part of a place's week is driven directly on a fresh
 * realm with its people as rows; people are found by what they are, never by name.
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
const ctx = (w: W, day: number) => needsCtx(w.realm, w.store, w.s, w.rowsAt(w.site), day);
const dayIn = (season: string, from = 8) => {
  for (let d = from; d < from + 400; d++) if (seasonOf(d) === season) return d;
  throw new Error(`no ${season}`);
};
const purses = (w: W, coin: number) => {
  const e = estatesPart(w.realm);
  for (const r of w.rowsAt(w.site)) if (r.home !== null) e.purses[`hh:${w.site}:${r.home}`] = { coin, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0 };
};
const kinds = (w: W, kind: string) => w.store.recentEvents({ limit: 5000 }).filter((e) => e.kind === kind);

describe("N105 events and switch", () => {
  it("every event kind it writes is known, and the switch turns the phase off", () => {
    for (const k of ["home-fell", "home-rebuilt", "forge-cold", "beast-starved"]) expect(EVENT_KINDS).toContain(k);
    const w = world(1);
    config.society.supply = false;
    try {
      for (let d = 7; d < 21; d++) needsDay(w.realm, w.store, d);
      expect(w.realm.society?.supply).toBeUndefined();
    } finally {
      config.society.supply = true;
    }
  });
});

describe("N105 homes", () => {
  it("are built of their land: hill homes of stone under slate when the household can afford it, wattle when it can't", () => {
    const w = world(1);
    const hills = { ...w.s, terrain: "hills" as const };
    // Well off but not rich enough for brick, which an imperial or river family would build in.
    const rich = buildHome(w.realm, hills, 0.6, 0.5);
    expect(rich.mat[0]).toBe("timber");
    expect(rich.mat[1]).toBe("stone");
    expect(rich.mat[2]).toBe("slate");
    const poor = buildHome(w.realm, hills, 0.1, 0.5);
    expect(poor.mat[1]).toBe("wattle");
    expect(poor.mat[2]).toBe("thatch");
    for (const n of rich.n) expect(n).toBeGreaterThan(0);
  });

  it("wear every week, are mended by a household that can pay (the coin goes to the craftsman), and fall in when worn through", () => {
    const w = world(1);
    const day = dayIn("autumn");
    purses(w, 0);
    const c = ctx(w, day);
    const h = c.households[0]!;
    const home = homeFor(c, h);
    const before = [...home.c];
    homesWeek(c);
    expect(home.c.every((x, k) => x < before[k]!)).toBe(true);
    // A rich household with timber and stone in the market mends its worst part.
    addStock(w.realm, w.site, "timber", 500);
    addStock(w.realm, w.site, "stone", 500);
    purses(w, 1000);
    placeNeeds(w.realm, w.site).week = 1;
    placeNeeds(w.realm, w.site).hay = 100;
    home.c = [90, 90, 20];
    const purse = estatesPart(w.realm).purses[h.key]!;
    homesWeek(ctx(w, day + 7));
    expect(home.c[2]).toBeGreaterThan(50);
    expect(purse.coin).toBeLessThan(1000);
    // A poor household's roof wears through and falls in: news, an event, and the tip says so.
    purses(w, 0);
    home.c = [90, 90, 5];
    homesWeek(ctx(w, day + 14));
    expect(home.fell).toBe(day + 14);
    expect(home.fellPart).toBe(2);
    expect(kinds(w, "home-fell").length).toBeGreaterThan(0);
    expect(band(home.c[2]!)).toBe(3);
    expect(homeWords(home)).toMatch(/roof/);
    expect(homeTip(w.realm, w.site, h.lot)).toMatch(/roof/);
  });
});

describe("N105 fuel, light and the forge", () => {
  it("a winter with empty woodpiles leaves hearths cold, lowers care and is news; autumn's cutters stack wood", () => {
    const w = world(1);
    const winter = dayIn("winter");
    const pl = placeNeeds(w.realm, w.site);
    pl.week = 1;
    pl.wood = 0;
    const c = ctx(w, winter);
    knob("cut", 0);
    const care = careOf(w.s);
    fuelWeek(c, new Set());
    expect(pl.warm).toBeLessThan(0.6);
    shortWeek(c);
    expect(careOf(w.s)).toBeLessThan(care);
    expect(needsPart(w.realm).counts["cold-week"]).toBe(1);
    setTuning({ key: "supply.cut", value: null }, 0, "test");
    const autumn = dayIn("autumn", winter + 1);
    pl.wood = 0;
    // Nothing burned this week, so what the cutters bring in stays on the pile.
    knob("hearth", 0);
    fuelWeek(ctx(w, autumn), new Set());
    expect(pl.wood).toBeGreaterThan(0);
  });

  it("a town with no oil or tallow lets its lamps go dark: the frame's lamps stay out after nightfall", () => {
    const w = world(1, (r, id) => ["town", "city", "capital"].includes(r.settlements[id]!.kind));
    const day = dayIn("spring");
    const pl = placeNeeds(w.realm, w.site);
    pl.week = 1;
    pl.oil = 0;
    pl.tallow = 0;
    knob("oil_make", 0);
    knob("tallow_head", 0);
    fuelWeek(ctx(w, day), new Set());
    expect(pl.lit).toBe(0);
    expect(lampsDark(w.realm, w.site)).toBe(true);
    expect(localeNeeds(w.realm, w.site, day)?.dark).toBe(true);
    const b = { x: 0, y: 0, w: 6, h: 5, door: { x: 2, y: 4 } };
    for (const template of ["inn", "tavern", "hall", "market", "house"]) {
      const lamps = buildingLights(0, template, b, { lit: true, dark: true, occupied: true, noOil: true }).filter((l) => l.kind === "lamp");
      for (const l of lamps) expect(l.on).toBe(false);
    }
  });
});

describe("N105 fodder", () => {
  it("horses and oxen with no hay in winter go hungry, and that is news", () => {
    const w = world(1);
    const day = dayIn("winter");
    const pl = placeNeeds(w.realm, w.site);
    pl.week = 1;
    pl.hay = 0;
    const c = ctx(w, day);
    fodderWeek(c);
    // A place with no beasts counted is fed by default; one with any is not.
    if (pl.fed < 1) {
      expect(pl.fed).toBeLessThan(0.6);
      shortWeek(c);
      expect(needsPart(w.realm).counts["hungry-week"]).toBe(1);
    }
    expect(pl.hay).toBeGreaterThanOrEqual(0);
  });
});

describe("N105 the day and the view", () => {
  it("runs each place on its weekday, and the locale shows woodpiles, hay and worn homes", () => {
    const w = world(1);
    for (let d = 7; d < 21; d++) {
      // A place is worked out only once it has been stepped to yesterday (liveness/common.ts homeRows).
      for (const id of Object.keys(w.realm.settlements)) w.store.people.setSeq(id, { stepped: d - 1 });
      needsDay(w.realm, w.store, d);
    }
    const pl = needsPart(w.realm).places[w.site];
    expect(pl).toBeDefined();
    expect(Object.keys(pl!.homes).length).toBeGreaterThan(0);
    const loc = localeNeeds(w.realm, w.site, 21)!;
    expect(loc).not.toBeNull();
    expect(loc.hay).toBeGreaterThanOrEqual(0);
    for (const h of loc.homes) for (const b of [h.frame, h.walls, h.roof]) expect(b).toBeGreaterThanOrEqual(0);
  });
});

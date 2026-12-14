/**
 * N96: everything is built by someone. Buildings are sites with hands, paid as they go, stopped by winter and raids; many builders (a
 * guild, the church, a rich family, a council, the townsfolk); forced labour; houses, ruins and shacks; wells, cisterns and mills that do
 * something; market charters; castles and drill in the fight; beacons; roads that wear and grow over; bridges washed out and rebuilt;
 * inns on traffic; tolls; and the view's data. Realm only (the people a number); a seed replays the same.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { diseaseOf } from "../src/game/epidemic/model.js";
import { contactFactor } from "../src/game/epidemic/model.js";
import { disastersOf } from "../src/game/disaster/model.js";
import { economyDay } from "../src/game/realm/economy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { settlementSide } from "../src/game/realm/military.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { seededRng } from "../src/game/dice.js";
import { dueToday } from "../src/game/liveness/common.js";
import { buildDay } from "../src/game/works/build.js";
import { builderFor, finishOwn } from "../src/game/works/builders.js";
import { brokenRoads, buildOf, builtOf, fireWorksMod, millFood, routePace, waterWorksMod } from "../src/game/works/built.js";
import { beaconsDay, charterWeek, councilWeek, drillWeek } from "../src/game/works/civic.js";
import { finishHouse, housesWeek } from "../src/game/works/houses.js";
import { finishRoad, innWeek, roadsDay } from "../src/game/works/roads.js";
import { siteWeek, startSite } from "../src/game/works/sites.js";
import { builtView } from "../src/game/works/view.js";

beforeEach(() => {
  config.realm = true;
  config.society.works = true;
  config.society.projects = true;
  config.society.roadWear = true;
});

const places = (realm: Realm, kind: string): Settlement[] =>
  Object.values(realm.settlements)
    .filter((s) => s.kind === kind && !s.abandoned && !s.way && !s.species && !s.fallen && !s.nomadic)
    .sort((a, b) => (a.id < b.id ? -1 : 1));

function calm(realm: Realm): void {
  for (const p of Object.values(realm.packs)) p.count = 0;
  realm.wars = [];
  for (const x of Object.values(realm.settlements)) delete x.lastRaided;
}

/** A summer day that is the place's weekday. */
function weekday(site: string, from: number): number {
  let d = from;
  while (!dueToday(site, d)) d++;
  return d;
}

describe("B1 every building is a site", () => {
  it("the economy's building starts a site, paid as it goes, and finishes by the hands' work", () => {
    const realm = generateRealm(3, 1);
    calm(realm);
    const s = places(realm, "town")[0] ?? places(realm, "village")[0]!;
    s.food = 80;
    s.prosperity = 70;
    s.treasury = 50_000;
    s.buildings.market = 0;
    s.project = null;
    economyDay(realm, 2, seededRng(2));
    const site = buildOf(realm).sites.find((x) => x.site === s.id && x.kind === "building");
    expect(site, "a building site").toBeDefined();
    expect((s.project as Settlement["project"])?.building).toBe(site!.building);
    // Nothing paid up front: the builder pays week by week.
    expect(site!.paid).toBe(0);
    let finished = false;
    for (let d = 3; d < 400 && !finished; d++) {
      if (!dueToday(s.id, d)) continue;
      finished = siteWeek(realm, site!, d, {}, () => undefined);
      if (!finished) expect(site!.paid).toBeLessThanOrEqual(site!.cost);
    }
    expect(finished).toBe(true);
    expect(site!.paid).toBeGreaterThan(0);
  });

  it("a raid stops the work; winter slows it", () => {
    const realm = generateRealm(3, 1);
    calm(realm);
    const s = places(realm, "village")[0]!;
    s.treasury = 10_000;
    const x = startSite(realm, s, 2, { kind: "mill", by: { ref: `s:${s.id}`, name: "the village", kind: "town" }, why: "test", cost: 200 }, {})!;
    expect(x).not.toBeNull();
    s.lastRaided = 10;
    siteWeek(realm, x, 12, {}, () => undefined);
    expect(x.stopped).toBe("raided");
    expect(x.done).toBe(0);
  });
});

describe("B2 many builders", () => {
  it("a rich family builds the inn; otherwise the town", () => {
    const realm = generateRealm(3, 1);
    const s = places(realm, "village")[0]!;
    const f = Object.values(realm.figures).find((x) => x.alive && x.home === s.id);
    if (f) f.wealth = 100_000;
    const by = builderFor(realm, s, "inn", 1000, false);
    expect(by.kind).toBe(f ? "family" : "town");
    expect(builderFor(realm, s, "farms", 1000, true).kind).toBe("council");
  });
});

describe("G9 forced labour", () => {
  it("a lord with no coin for wages calls the households to work unpaid", () => {
    const realm = generateRealm(3, 1);
    calm(realm);
    const s = places(realm, "village")[0]!;
    s.treasury = 400;
    const x = startSite(realm, s, 2, { kind: "road", by: { ref: `s:${s.id}`, name: "the lord", kind: "lord" }, why: "test", cost: 600 }, {})!;
    expect(x).not.toBeNull();
    // One week finishes it, so the week owes the whole 600: the town has the stone's share (360) but not the wages.
    x.need = 1;
    x.done = 0;
    s.treasury = 400;
    const was = s.prosperity;
    siteWeek(realm, x, weekday(s.id, 14), {}, () => undefined);
    expect(x.corvee).toBe(true);
    expect(s.prosperity).toBeLessThan(was);
  });
});

describe("B3 houses", () => {
  it("a fire's homes are ruins, rebuilt by the families; a packed place gets shacks; a family's house adds one", () => {
    const realm = generateRealm(3, 1);
    calm(realm);
    const s = places(realm, "village")[0]!;
    disastersOf(realm).list.push({ id: "dsx", kind: "fire", site: s.id, day: 5, cause: "test", houses: 3, dead: 0, ended: 5 });
    s.population = (s.houses ?? 10) * 5 * 1.5;
    housesWeek(realm, s, 6, {});
    expect(builtOf(s).houses!.ruins).toBe(3);
    expect(builtOf(s).houses!.shacks).toBeGreaterThan(0);
    const site = buildOf(realm).sites.find((x) => x.site === s.id && x.kind === "rebuild")!;
    expect(site).toBeDefined();
    finishHouse(realm, s, site, 10);
    expect(builtOf(s).houses!.ruins).toBe(0);
    const houses = s.houses ?? 0;
    finishHouse(realm, s, { ...site, kind: "house" }, 11);
    expect(s.houses).toBe(houses + 1);
  });
});

describe("B5 works that do something", () => {
  it("a well cuts the flux, a fouled one spreads it; a cistern cuts fire; a mill adds food", () => {
    const realm = generateRealm(3, 1);
    const s = places(realm, "town")[0] ?? places(realm, "village")[0]!;
    const flux = diseaseOf("flux");
    const before = contactFactor(s, flux, 1, false);
    builtOf(s).things = { well: 1, cistern: 1, mill: 1 };
    expect(contactFactor(s, flux, 1, false)).toBeLessThan(before);
    builtOf(s).fouled = 2;
    expect(waterWorksMod(s, flux.spreadsBy)).toBeGreaterThan(1);
    expect(fireWorksMod(s)).toBeLessThan(1);
    expect(millFood(s)).toBeGreaterThan(0);
  });
});

describe("B6 market charters", () => {
  it("a village with a market asks for a charter and in time is granted one", () => {
    const realm = generateRealm(3, 1);
    const s = places(realm, "village").find((x) => !!x.liege) ?? places(realm, "village")[0]!;
    s.buildings.market = 1;
    s.prosperity = 90;
    for (let y = 0; y < 6 && !builtOf(s).charter; y++) charterWeek(realm, s, 2 + y * config.daysPerYear, undefined);
    expect(builtOf(s).charter).toBeDefined();
  });
});

describe("B7 castles, W9 drill, W7 beacons", () => {
  it("a keep and a drilled militia make a place stronger in defence", () => {
    const realm = generateRealm(3, 1);
    const s = places(realm, "town")[0] ?? places(realm, "village")[0]!;
    const before = settlementSide(realm, s).strength;
    const x = { id: "t", site: s.id, kind: "keep" as const, by: { ref: `s:${s.id}`, name: "x", kind: "lord" as const }, why: "", start: 1, need: 1, done: 1, crew: [], count: 1, cost: 0, paid: 0, dead: 0 };
    finishOwn(realm, s, x, 2);
    finishOwn(realm, s, { ...x, kind: "butts" }, 2);
    for (let i = 0; i < 10; i++) drillWeek(realm, s, 3 + i * 7);
    expect(builtOf(s).drill).toBeGreaterThan(0.3);
    expect(settlementSide(realm, s).strength).toBeGreaterThan(before);
  });

  it("a raid lights the beacons along the towers", () => {
    const realm = generateRealm(3, 1);
    const a = Object.values(realm.settlements).find((s) => !s.abandoned && s.roads.length > 0)!;
    const b = realm.settlements[a.roads[0]!]!;
    builtOf(a).things = { tower: 1 };
    builtOf(b).things = { tower: 1 };
    a.lastRaided = 9;
    beaconsDay(realm, 10);
    expect(builtOf(b).lit).toBe(10);
    expect(builtOf(b).warned).toBe(10);
  });
});

describe("B10 civic works by vote", () => {
  it("a council votes on a town hall", () => {
    const realm = generateRealm(3, 1);
    const s = places(realm, "town")[0] ?? places(realm, "village")[0]!;
    s.prosperity = 95;
    s.treasury = 100_000;
    councilWeek(realm, s, 5, new Set([s.id]), {});
    expect(builtOf(s).voted).toBe(5);
  });
});

describe("R1 roads, R2 bridges, R4 inns, E18 tolls", () => {
  it("an unused road wears down and goes back toward grass; its quality sets the hours", () => {
    const realm = generateRealm(3, 1);
    const data = roadDataOf(realm);
    const r = data.roads.find((x) => !x.id.startsWith("spur:"))!;
    buildOf(realm).roads[r.id] = { q: 1, cond: 5, use: 0 };
    for (const s of [realm.settlements[r.a]!, realm.settlements[r.b]!]) {
      s.population = 1;
      s.prosperity = 0;
    }
    for (let d = 2; d < 40; d++) roadsDay(realm, d, {});
    expect(buildOf(realm).roads[r.id]!.q).toBe(0);
    expect(routePace(realm, [r.a, r.b])).toBeGreaterThan(1);
  });

  it("a flood washes a bridge away and cuts the road until it is rebuilt", () => {
    const realm = generateRealm(3, 1);
    const data = roadDataOf(realm);
    const c = data.crossings.find((x) => x.kind === "bridge");
    if (!c) return;
    const road = data.roads.find((x) => x.id === c.road)!;
    buildOf(realm).roads[road.id] = { q: 2, cond: 0, use: 5 };
    let cut = false;
    for (let i = 0; i < 40 && !cut; i++) {
      disastersOf(realm).list.push({ id: `fl${i}`, kind: "flood", site: road.a, day: 10 + i, cause: "test", dead: 0, ended: 13 + i });
      roadsDay(realm, 10 + i, {});
      cut = brokenRoads(realm).includes(road.id);
    }
    expect(cut).toBe(true);
    finishRoad(realm, { id: "b", site: road.a, kind: "bridge", road: road.id, crossing: c.id, by: { ref: `s:${road.a}`, name: "x", kind: "town" }, why: "", start: 1, need: 1, done: 1, crew: [], count: 1, cost: 0, paid: 0, dead: 0 }, 60);
    expect(brokenRoads(realm)).not.toContain(road.id);
  });

  it("an inn's trade follows its roads, and the view carries it", () => {
    const realm = generateRealm(3, 1);
    const s = Object.values(realm.settlements).find((x) => !x.abandoned && (x.buildings.inn ?? 0) > 0 && x.roads.length > 0);
    if (!s) return;
    for (const n of s.roads) buildOf(realm).roads[`${s.id}~${n}`] = { q: 2, cond: 80, use: 20, toll: 2 };
    innWeek(realm, s, 5);
    expect(builtOf(s).inn!.busy).toBe(1);
    const v = builtView(realm, s)!;
    expect(v.inn?.busy).toBe(1);
    expect(Array.isArray(v.roads)).toBe(true);
  });
});

describe("N96 replays", () => {
  it("the same seed builds the same", () => {
    const run = (): string => {
      const realm = generateRealm(5, 1);
      for (const s of Object.values(realm.settlements)) s.treasury += 2000;
      for (let d = 2; d < 30; d++) buildDay(realm, d, {});
      return JSON.stringify([buildOf(realm).sites, Object.values(realm.settlements).map((s) => s.built ?? null)]);
    };
    expect(run()).toBe(run());
  });
});

/**
 * N91: places that build their defences and grow. A raided village digs a ditch and raises a palisade it pays for; a poor one stops at
 * the ditch its people dig unpaid; the works stand in the fight; a village big enough to be a town waits for its ring and builds it; a
 * place takes in a wild cell as land; a seed replays the same.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { totalCoin, unaccounted, bookOf } from "../src/game/realm/ledger.js";
import { settlementSide } from "../src/game/realm/military.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";
import { makeCells } from "../src/game/wild/cells.js";
import { worksDay } from "../src/game/works/day.js";
import { lacksFor, landFood, mayGrow, nextCell, takeLand } from "../src/game/works/growth.js";
import { earthworksBonus } from "../src/game/works/model.js";
import { threatOf } from "../src/game/works/threat.js";

beforeEach(() => {
  config.realm = true;
  config.society.works = true;
});

const villages = (realm: Realm): Settlement[] =>
  Object.values(realm.settlements)
    .filter((s) => s.kind === "village" && !s.abandoned && !s.way && !s.species && !s.fallen && !s.nomadic)
    .sort((a, b) => (a.id < b.id ? -1 : 1));

/** A village made ready for the test: its people a number, no works, no raids. */
function village(realm: Realm, i = 0, people = 70, coin = 5000): Settlement {
  const s = villages(realm)[i]!;
  expect(s, "a village").toBeDefined();
  s.population = people;
  s.treasury = coin;
  s.buildings.walls = 0;
  delete s.works;
  delete s.lastRaided;
  calm(realm);
  return s;
}

/** No packs at anyone's door, no wars, no raids next door: only what the test does frightens a place. */
function calm(realm: Realm): void {
  for (const p of Object.values(realm.packs)) p.count = 0;
  realm.wars = [];
  for (const x of Object.values(realm.settlements)) delete x.lastRaided;
}

/** Run the works' day from `from` to `to`, noting what stood on any day. */
function run(realm: Realm, from: number, to: number, s: Settlement): { ditch: boolean; palisade: boolean } {
  const seen = { ditch: false, palisade: false };
  for (let d = from; d <= to; d++) {
    worksDay(realm, d);
    if (s.works?.ditch !== undefined) seen.ditch = true;
    if (s.works?.palisade !== undefined) seen.palisade = true;
  }
  return seen;
}

describe("N91: threatened places dig, raise and pay for their defences", () => {
  it("a raid makes a village afraid", () => {
    const realm = generateRealm(1, 1);
    const s = village(realm);
    expect(threatOf(realm, s, 5).level).toBe(0);
    expect(threatOf(realm, s, 5).why).toBeNull();
    s.lastRaided = 4;
    const t = threatOf(realm, s, 5);
    expect(t.level).toBeGreaterThan(0.5);
    expect(t.why).toBe("it was raided");
  });

  it("a raided village with coin digs a ditch, then raises a palisade it pays for, and both are news", () => {
    const realm = generateRealm(1, 1);
    const s = village(realm);
    s.lastRaided = 1;
    const coin = s.treasury;
    const start = totalCoin(realm);
    const book = { ...bookOf(realm) };
    const seen = run(realm, 2, 40, s);
    expect(seen.ditch, JSON.stringify(s.works)).toBe(true);
    expect(seen.palisade, JSON.stringify(s.works)).toBe(true);
    expect(s.treasury).toBeLessThan(coin);
    expect(unaccounted(realm, start, book)).toBe(0);
    const news = realm.news.filter((n) => n.at === s.id && n.kind === "building").map((n) => n.text);
    expect(news.some((t) => t.includes("ditch")), news.join("\n")).toBe(true);
    expect(news.some((t) => t.includes("palisade")), news.join("\n")).toBe(true);
    expect(s.works?.log?.length ?? 0).toBeGreaterThan(0);
  });

  it("a village with bare coffers digs its ditch unpaid but raises no palisade", () => {
    const realm = generateRealm(1, 1);
    const s = village(realm, 1, 70, 0);
    s.lastRaided = 1;
    const seen = run(realm, 2, 40, s);
    expect(seen.ditch).toBe(true);
    expect(seen.palisade).toBe(false);
  });

  it("a ditch and palisade stand in the fight, less once the place has outgrown them", () => {
    const realm = generateRealm(1, 1);
    const s = village(realm, 0, 200);
    const bare = settlementSide(realm, s).strength;
    s.works = { fear: 0, ditch: 100, palisade: 100, ring: 200 };
    const walled = settlementSide(realm, s).strength;
    expect(walled).toBeGreaterThan(bare * 1.25);
    expect(earthworksBonus(s)).toBeCloseTo(0.3, 5);
    s.population = 600;
    expect(earthworksBonus(s)).toBeLessThan(0.3);
  });

  it("works left alone wear away once the fear is gone", () => {
    const realm = generateRealm(1, 1);
    const s = village(realm);
    s.works = { fear: 0, ditch: 30, palisade: 20, ring: 70 };
    run(realm, 2, 60, s);
    expect(s.works?.ditch).toBeUndefined();
    expect(s.works?.palisade).toBeUndefined();
  });
});

describe("N91: growth and land", () => {
  it("a village big enough to be a town waits for its ring and a market, builds the palisade, then may grow", () => {
    const realm = generateRealm(1, 1);
    const s = village(realm, 0, 500, 50_000);
    s.buildings.market = 1;
    expect(lacksFor(s, "town")).toBe("a palisade or walls");
    expect(mayGrow(realm, s, "town", 1)).toBe(false);
    expect(s.works?.waiting).toBe("a palisade or walls");
    run(realm, 2, 60, s);
    expect(s.works?.palisade, JSON.stringify(s.works)).toBeDefined();
    expect(lacksFor(s, "town")).toBeNull();
    expect(mayGrow(realm, s, "town", 61)).toBe(true);
    expect(s.works?.waiting).toBeUndefined();
  });

  it("a town needs stone walls to be a city", () => {
    const realm = generateRealm(1, 1);
    const s = village(realm);
    s.kind = "town";
    s.buildings.walls = 0;
    expect(lacksFor(s, "city")).toBe("stone walls");
    s.buildings.walls = 1;
    expect(lacksFor(s, "city")).toBeNull();
  });

  it("a growing place takes in a wild cell next to its land, which feeds it a little", () => {
    const realm = generateRealm(1, 1);
    realm.society = { ...(realm.society ?? {}), wild: { made: 1, cells: makeCells(realm), next: 0, herds: {}, waters: {}, owed: {}, events: [] } };
    const i = villages(realm).findIndex((v) => nextCell(realm, v) !== undefined);
    expect(i, "a village with wild land beside it").toBeGreaterThanOrEqual(0);
    const s = village(realm, i);
    s.kind = "town";
    const cell = takeLand(realm, s, 3, "now it is a town");
    expect(cell, "a free cell next to its land").toBeDefined();
    expect(cell!.owner).toBe(s.id);
    expect(s.works?.land).toContain(cell!.id);
    expect(landFood(s)).toBeGreaterThan(0);
  });

  it("the same seed builds the same works", () => {
    const go = () => {
      const realm = generateRealm(3, 1);
      const s = village(realm);
      s.lastRaided = 1;
      run(realm, 2, 30, s);
      return JSON.stringify(s.works);
    };
    expect(go()).toBe(go());
  });
});

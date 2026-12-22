/**
 * (Split from n26e.test.ts so CI's shards stay even: news travelling with people.)
 *
 * N26 Part E: everyone on the road is someone. Every traveller is a row of the `people` table (marked `away` while on a journey),
 * trips have real reasons, migration is a journey with an arrival, and news travels with the people who carry it and swap it
 * at the inns. A save is v14 (a clean break).
 */
import { days, LONG, longOnly } from "./long.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isOnTheRoad, placeAt, stopsOf, type Journey } from "@garden-of-eden/shared";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { parseAway, type PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { liveSites } from "../src/game/people/live.js";
import { advanceWorld, lifeDay } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { hear, realmNews, reachesAt } from "../src/game/realm/log.js";
import { pickStartSite } from "../src/game/realm/start.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import { settleTransit, taxDay } from "../src/game/realm/politics.js";
import { dungeonsDay } from "../src/game/realm/wilds.js";
import { checkRoadBounds } from "../src/game/road/bounds.js";
import { exchangeNews, newsChain, stopsOn } from "../src/game/road/exchange.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { awaySite, journeyOf, journeysOf } from "../src/game/road/journeys.js";
import { visitorsAt } from "../src/game/road/presence.js";
import { rollSegment } from "../src/game/road/situations.js";
import { threatsOf } from "../src/game/road/threats.js";
import { syncBeasts } from "../src/game/realm/beasts.js";
import { loadWorld, newWorld, SAVE_VERSION, saveWorld } from "../src/game/save.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { seededRng } from "../src/game/dice.js";
import { siteMap } from "../src/web/sites.js";
import { allPersonas } from "./helpers.js";
import { around, worldAt } from "./worlds.js";

vi.setConfig({ testTimeout: 600_000 });
beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
});

/**
 * The world of `seed` once `day` is lived. Most tests here start from a fixed world (tests/worlds.ts: seeds 1 and 2 at day 1 and day 10, made
 * once per run) instead of living it from day 1 themselves.
 */
function world(seed = 1, day = 1) {
  const { realm, store, live } = worldAt(seed, day);
  return { realm, store, live };
}

/**
 * Seed 1 lived to day 25, shared by the tests that only look at it (who is on the road, where, with whom): living it once for all of them
 * instead of once each.
 */
let lived: ReturnType<typeof world> | undefined;
function livedTo25() {
  if (!lived) {
    lived = world(1, 10);
    advanceWorld(lived.realm, lived.store, 25, { live: lived.live });
  }
  return lived;
}

const minuteOf = (day: number, hour = 12) => (day - 1) * 1440 + hour * 60;
const open = (realm: ReturnType<typeof world>["realm"]) => journeysOf(realm).filter((j) => !j.closed);

describe("N26 Part E: news travels with people", () => {
  it("news is known where it happened and nowhere else until someone brings it, and the chain says who", () => {
    const { realm, store, live } = world(1, 10);
    const origin = Object.values(realm.settlements).find((s) => s.kind === "village" && !s.way && !s.abandoned)!;
    realmNews(realm, realm.day, origin.id, "dungeon", `A bell rang in ${origin.name}.`, 6, [origin.name]);
    const n = realm.news.at(-1)!;
    expect(reachesAt(realm, n, origin.id)).toBe(realm.day);
    const others = Object.keys(realm.settlements).filter((id) => id !== origin.id);
    expect(others.filter((id) => reachesAt(realm, n, id) !== null)).toEqual([]);
    advanceWorld(realm, store, realm.day + 14, { live });
    const heard = others.filter((id) => reachesAt(realm, n, id) !== null);
    expect(heard.length).toBeGreaterThan(0);
    for (const id of heard) {
      const chain = newsChain(realm, n.id, id);
      expect(chain.length).toBeGreaterThanOrEqual(2);
      expect(chain[0]!.site).toBe(origin.id);
      expect(chain.at(-1)!.site).toBe(id);
      // Each step after the first was brought by a journey.
      for (const step of chain.slice(1)) expect(step.via).not.toBe("");
      // Never before it happened, and in order.
      for (let i = 1; i < chain.length; i++) expect(chain[i]!.day).toBeGreaterThanOrEqual(chain[i - 1]!.day);
    }
  });

  it("a place two roads away hears it through a traveller who heard it at an inn in between", () => {
    const { realm, store, live } = world(1, 10);
    const origin = Object.values(realm.settlements).find((s) => s.kind === "town" && !s.abandoned)!;
    realmNews(realm, realm.day, origin.id, "war", `War in ${origin.name}.`, 6, [origin.name]);
    const n = realm.news.at(-1)!;
    // The town and the places three roads around it live: room for a chain of two hops and more (every place, nightly).
    advanceWorld(realm, store, realm.day + 25, { live: LONG ? live : around(realm, [origin.id], 3) });
    const long = Object.keys(realm.settlements).map((id) => newsChain(realm, n.id, id)).filter((c) => c.length >= 3);
    expect(long.length).toBeGreaterThan(0);
  });

  it("great news reaches the kingdom by couriers within days, even on quiet roads", () => {
    // Which places a courier gets to in twelve days is chance (who sets out, which roads a gang holds): judged over two worlds (three
    // nightly), each from its fixed world at day 10.
    const shares: number[] = [];
    for (const seed of LONG ? [1, 2, 3] : [1, 2]) {
      const { realm, store, live } = world(seed, 10);
      const capital = Object.values(realm.settlements).find((s) => s.kind === "capital" && !s.abandoned)!;
      realmNews(realm, realm.day, capital.id, "death", `The king of ${capital.name} is dead.`, 9, [capital.name]);
      const n = realm.news.at(-1)!;
      const start = realm.day;
      // The kingdom's places and those a road beyond live (every place, nightly).
      const kingdomLive = around(realm, Object.values(realm.settlements).filter((s) => s.kingdom === capital.kingdom).map((s) => s.id), 1);
      advanceWorld(realm, store, start + 12, { live: LONG ? live : kingdomLive });
      const kingdom = Object.values(realm.settlements).filter((s) => !s.way && !s.abandoned && s.kingdom === capital.kingdom);
      shares.push(kingdom.filter((s) => reachesAt(realm, n, s.id) !== null).length / kingdom.length);
      expect(journeysOf(realm).some((j) => j.kind === "courier" && j.carries?.some((c) => c.id === n.id))).toBe(true);
    }
    console.log("great news reached", shares);
    expect(Math.min(...shares)).toBeGreaterThanOrEqual(0.6);
    // (Four in five over three worlds; two are few enough that one place with a gang on its road shows: 0.73 since N107 changed who is at home.)
    expect(shares.reduce((a, b) => a + b, 0) / shares.length).toBeGreaterThanOrEqual(LONG ? 0.8 : 0.7);
  });

  it("a place nobody comes to or goes from does not hear", () => {
    const { realm } = world(1);
    const lonely = Object.values(realm.settlements).find((s) => !s.way && !s.abandoned)!;
    const other = Object.values(realm.settlements).find((s) => s.id !== lonely.id && !s.way)!;
    realmNews(realm, 1, other.id, "war", "War.", 6, []);
    const n = realm.news.at(-1)!;
    exchangeNews(realm, 3);
    expect(reachesAt(realm, n, lonely.id)).toBeNull();
    hear(realm, lonely.id, n.id, 3, other.id, "j9");
    expect(reachesAt(realm, n, lonely.id)).toBe(3);
  });

  it("the stops of a journey are where news is swapped: setting out, each rest, the end", () => {
    const { realm } = livedTo25();
    const j = journeysOf(realm).find((x) => x.turn && x.arrive - x.depart > 3000)!;
    const stops = stopsOf(j);
    expect(stops[0]).toEqual({ minute: j.depart, site: j.path[0] });
    expect(stops.some((s) => s.site === j.turn!.site)).toBe(true);
    expect(stops.at(-1)!.minute).toBe(j.arrive);
    for (let d = 1; d < 15; d++) for (const e of stopsOn(realm, d)) expect(Math.floor(e.minute / 1440) + 1).toBe(d);
  });
});

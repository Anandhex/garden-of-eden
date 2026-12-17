/**
 * Places given up (realm/abandon.ts): the last people move on by household, even from an inn on the road (which has no roads of its
 * own: its people used to be stuck there for good); an old household may stay on as squatters; the head lays down the office, the
 * coffers go to the liege and no more taxes are paid; then the liege resettles it, takes its fields, or writes it off. The game runs
 * on chance, so the checks are ranges.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { liveSites } from "../src/game/people/live.js";
import { advanceWorld } from "../src/game/people/world.js";
import { syncBeasts } from "../src/game/realm/beasts.js";
import { chooseFate, countRows, DECIDE_AFTER, inTheWilds, lapsedDay, onAbandoned, refugeFor, RESETTLE_COST, WAY_HOLDS } from "../src/game/realm/abandon.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { totalCoin } from "../src/game/realm/ledger.js";
import { pickStartSite } from "../src/game/realm/start.js";
import type { Realm } from "../src/game/realm/types.js";
import { seasonDays } from "../src/game/weather.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { around, worldAt } from "./worlds.js";

vi.setConfig({ testTimeout: 600_000 });
beforeEach(() => {
  config.director = false;
  config.planning = false;
});

/** The world of `seed` as rolled (a fixed world, tests/worlds.ts: copied, not rolled again). */
function world(seed = 1) {
  const { realm, store, live } = worldAt(seed, 1);
  syncBeasts(realm, store.beasts, 1);
  return { realm, store, live };
}

const inns = (realm: Realm) => Object.values(realm.settlements).filter((s) => s.way && !s.abandoned).sort((a, b) => (a.id < b.id ? -1 : 1));
const living = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);

describe("places given up", () => {
  it("an inn on the road (no roads of its own) still has somewhere to send its people: the place it answers to, or the nearest", () => {
    const { realm } = world(1);
    for (const w of inns(realm).slice(0, 10)) {
      expect(w.roads).toEqual([]);
      const to = refugeFor(realm, w);
      expect(to).toBeDefined();
      expect(to!.abandoned).toBeFalsy();
      expect(to!.way).toBeFalsy();
      if (w.liege && !realm.settlements[w.liege]!.abandoned) expect(to!.id).toBe(w.liege);
    }
  });

  it("given up: the head lays down the office, the coffers go to the liege, and no coin is made or lost", () => {
    const { realm } = world(2);
    const w = inns(realm)[0]!;
    const liege = realm.settlements[w.liege!]!;
    const coin = totalCoin(realm);
    const had = w.treasury;
    const before = liege.treasury;
    expect(w.leader).not.toBeNull();
    w.abandoned = true;
    onAbandoned(realm, w, refugeFor(realm, w), realm.day);
    expect(w.leader).toBeNull();
    expect(w.treasury).toBe(0);
    expect(liege.treasury).toBe(before + had);
    expect(totalCoin(realm)).toBe(coin);
    expect(w.lapsed).toMatchObject({ day: realm.day, liege: liege.id });
  });

  it("an inn whose people dwindle is given up, its last people go by household within days (a squatter household at most), and it pays no taxes", () => {
    let stuck = 0;
    let squatting = 0;
    let given = 0;
    for (const seed of [1, 2]) {
      const { realm, store, live } = world(seed);
      // Three inns lose all but three of their people (a fever, say): under the four an inn needs.
      const picked = inns(realm).filter((s) => living(store, s.id).length > 6).slice(0, 3);
      for (const w of picked) {
        const rows = living(store, w.id).sort((a, b) => a.born_day - b.born_day);
        for (const r of rows.slice(0, rows.length - (WAY_HOLDS() - 1))) store.people.update(r.id, { death: JSON.stringify({ cause: "fever", day: 1, site: w.id }) });
        w.population = store.people.livingCount(w.id);
      }
      // Only the inns and the places around them live: the rest of the realm has no part in it.
      advanceWorld(realm, store, 14, { live: around(realm, picked.map((w) => w.id), 2) });
      for (const w of picked) {
        if (!w.abandoned) continue;
        given++;
        expect(w.leader).toBeNull();
        expect(w.treasury).toBe(0);
        const squatters = new Set(w.lapsed?.squatters ?? []);
        const left = living(store, w.id).filter((r) => !r.away);
        const notSquatting = left.filter((r) => !squatters.has(r.id) && !(r.mother && squatters.has(r.mother)) && !(r.father && squatters.has(r.father)));
        stuck += notSquatting.length;
        squatting += left.length - notSquatting.length;
        // Nothing paid up the road after it was given up.
        expect(realm.news.filter((n) => n.kind === "tax" && n.at === w.id && n.day > w.lapsed!.day)).toEqual([]);
        // The liege has decided by now.
        expect(w.lapsed?.choice ?? (!w.abandoned ? "taken up" : undefined)).toBeDefined();
      }
      const wild = inTheWilds(realm, (site) => (store.people.count(site) > 0 ? store.people.livingCount(site) : 0));
      expect(wild.every((x) => x.people >= 0)).toBe(true);
    }
    expect(given).toBeGreaterThanOrEqual(4);
    expect(stuck).toBe(0);
    expect(squatting).toBeLessThanOrEqual(given * 3);
  });

  it("the liege's choice: settlers from a rich lord at peace, the fields when it is near but can't spare people, else written off", () => {
    const { realm } = world(3);
    const hamlet = Object.values(realm.settlements).find((s) => s.kind === "hamlet" && !s.way && s.liege && realm.settlements[s.liege]!.roads.includes(s.id))!;
    const liege = realm.settlements[hamlet.liege!]!;
    realm.wars = [];
    liege.treasury = RESETTLE_COST() * 10;
    liege.prosperity = 60;
    liege.food = 60;
    liege.population = Math.max(liege.population, 200);
    expect(chooseFate(realm, hamlet, countRows)).toBe("resettle");
    liege.treasury = 0;
    expect(chooseFate(realm, hamlet, countRows)).toBe("claim");
    hamlet.liege = null;
    expect(chooseFate(realm, hamlet, countRows)).toBe("write-off");
  });

  it("places given up in a realm whose people are a count are all dealt with, pay nothing, and some are taken up again", () => {
    let lapsed = 0;
    let decided = 0;
    let back = 0;
    let fell = 0;
    for (const seed of [1, 2, 3]) {
      const realm = generateRealm(seed, 1);
      const store = new WorldStore(":memory:");
      // Six hamlets lose most of their people.
      const low = Object.values(realm.settlements).filter((s) => s.kind === "hamlet" && !s.way && s.liege).sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, 6);
      for (const s of low) s.population = 3;
      advanceWorld(realm, store, realm.day + DECIDE_AFTER() + seasonDays() + 4, { live: new Set() });
      for (const s of low) {
        // Overrun by beasts or a gang is another story (N26I): not given up.
        if (s.fallen) {
          expect(s.leader).toBeNull();
          fell++;
          continue;
        }
        if (!s.lapsed && !s.abandoned) {
          back++;
          continue;
        }
        lapsed++;
        if (s.lapsed?.choice) decided++;
        expect(realm.news.some((n) => n.kind === "tax" && n.at === s.id && n.day > s.lapsed!.day)).toBe(false);
        expect(s.leader).toBeNull();
        expect(s.treasury).toBe(0);
      }
    }
    expect(lapsed + back + fell).toBe(18);
    expect(decided).toBe(lapsed);
    // Lieges differ: not every one is resettled, not every one written off.
    expect(back).toBeGreaterThanOrEqual(1);
    expect(back).toBeLessThanOrEqual(17);
  });

  it("those who leave go different ways: most stay where they are taken in, some hope to go back, some make for a better place; the hopeful rebuild it", () => {
    let hope = 0;
    let all = 0;
    let rebuilt = 0;
    for (const seed of [1, 2]) {
      const { realm, store, live } = world(seed);
      const picked = Object.values(realm.settlements).filter((s) => s.kind === "village" && !s.way && living(store, s.id).length >= 30).sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, 2);
      for (const v of picked) {
        v.abandoned = true;
        onAbandoned(realm, v, refugeFor(realm, v), realm.day);
        // Its lord writes it off at once: a ruin anyone may take up.
        v.lapsed!.choice = "write-off";
        v.liege = null;
        v.ruinSince = realm.day;
      }
      // The villages and the places two roads around them live (where their people are taken in, and go from to rebuild).
      advanceWorld(realm, store, realm.day + 40, { live: around(realm, picked.map((v) => v.id), 2) });
      for (const v of picked) {
        const left = store.dumpTable("people").filter((r) => r.death === null && r.origin && (JSON.parse(String(r.origin)) as { site: string; why: string }).site === v.id);
        all += left.length;
        hope += left.filter((r) => (JSON.parse(String(r.origin)) as { hope?: boolean }).hope).length;
        if (!v.abandoned) rebuilt++;
      }
    }
    expect(all).toBeGreaterThan(40);
    expect(hope / all).toBeGreaterThan(0.1);
    expect(hope / all).toBeLessThan(0.6);
    expect(rebuilt).toBeGreaterThanOrEqual(1);
  });

  it("settlers sent by the liege take the place up again a season later", () => {
    const realm = generateRealm(4, 1);
    const hamlet = Object.values(realm.settlements).find((s) => s.kind === "hamlet" && !s.way && s.liege && realm.settlements[s.liege]!.roads.includes(s.id))!;
    const liege = realm.settlements[hamlet.liege!]!;
    realm.wars = [];
    liege.treasury = RESETTLE_COST() * 10;
    liege.prosperity = 60;
    liege.food = 60;
    liege.population = Math.max(liege.population, 200);
    const day = realm.day;
    hamlet.abandoned = true;
    hamlet.population = 0;
    onAbandoned(realm, hamlet, liege, day);
    lapsedDay(realm, day + DECIDE_AFTER(), countRows);
    expect(hamlet.lapsed?.choice).toBe("resettle");
    lapsedDay(realm, day + DECIDE_AFTER() + seasonDays(), countRows);
    expect(hamlet.abandoned).toBe(false);
    expect(hamlet.population).toBeGreaterThanOrEqual(8);
    expect(hamlet.population).toBeLessThanOrEqual(12);
    expect(hamlet.lapsed).toBeUndefined();
  });
});


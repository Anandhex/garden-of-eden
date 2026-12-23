import { CrowdSim, type CrowdDay, type Journey } from "@garden-of-eden/shared";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { crowdDayAt } from "../src/game/events-calendar.js";
import { feastOn } from "../src/game/feasts/day.js";
import { HOURS, hourOf } from "../src/game/hours.js";
import { gameHour } from "../src/game/leisure/contests.js";
import { tavernHour } from "../src/game/leisure/tavern.js";
import { isMarketDay } from "../src/game/occasions/ahead.js";
import { occasionsAt, raisedAt, withOccasions } from "../src/game/occasions/day.js";
import { stageOf } from "../src/game/occasions/ground.js";
import { standing } from "../src/game/occasions/model.js";
import { askedOf } from "../src/game/occasions/talkers.js";
import { declareWar } from "../src/game/realm/diplomacy.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { crowdTrips } from "../src/game/road/trips/crowds.js";
import { armiesOf, type Army } from "../src/game/war/armies.js";
import { armyTrips, bandOf, bandsOf, soldierAt } from "../src/game/war/march.js";
import { weatherAtSite } from "../src/game/weather.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { siteMap } from "../src/web/sites.js";
import { WorldStore } from "../src/game/db.js";
import { worldAt } from "./worlds.js";

/**
 * N122: nothing keeps an hour that can be learned, and what goes on in the world is part of people's days: they get ready for a feast or a
 * market, put things up and take them down, gather, mourn, and go back to their work after; armies and crowds travel in bands.
 */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

let w: ReturnType<typeof worldAt>;
let town: string;
beforeAll(() => {
  w = worldAt(1, 1);
  town = Object.values(w.realm.settlements).filter((s) => s.kind === "town" && !s.abandoned && !s.way).sort((a, b) => a.population - b.population || (a.id < b.id ? -1 : 1))[0]!.id;
});

/** A town's people on a day, with what the day asks of them. */
function dayAt(site: string, day: number) {
  const map = siteMap(w.realm.settlements[site]!, "village", w.realm);
  const roster = rosterFromStore(w.store.people, w.realm, site, map, day)!;
  const sim = new CrowdSim({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones } as never, roster);
  const today: CrowdDay = withOccasions(crowdDayAt({ day, realm: w.realm } as never, site), occasionsAt(w.realm, w.store, site, day), stageOf(w.realm, site, map));
  const at = (hour: number, words: RegExp) => sim.all(day, hour * 60, today).filter((p) => words.test(p.doing)).length;
  const ever = (words: RegExp) => roster.people.filter((p) => sim.plan(p, day, today).some((e) => words.test(e.doing))).length;
  return { sim, today, people: roster.people.length, at, ever };
}

describe("N122 no hour to learn", () => {
  it("a thing falls anywhere in the part of the day it belongs to", () => {
    for (const kind of ["marriage", "funeral", "birth", "quarrel"]) {
      const hours = new Set(Array.from({ length: 200 }, (_, i) => hourOf(kind, i / 200)));
      const span = (HOURS[kind] ?? [[6, 23]]).reduce((a, [f, t]) => a + t - f, 0);
      expect(hours.size, kind).toBe(span);
    }
    const thefts = Array.from({ length: 1000 }, (_, i) => hourOf("theft", i / 1000));
    expect(thefts.filter((h) => h >= 20 || h < 4).length).toBeGreaterThan(600);
  });

  it("the games and the tables start at another hour every day", () => {
    const days = Array.from({ length: 12 }, (_, i) => i + 1);
    expect(new Set(days.map((d) => tavernHour(1, town, d))).size).toBeGreaterThan(1);
    expect(new Set(days.map((d) => gameHour(w.realm, town, d, "archery" as never))).size).toBeGreaterThan(2);
  });
});

describe("N122 getting ready, being there, clearing up", () => {
  it("a feast is baked and built for the days before, kept by nearly everyone, and cleared away the day after", () => {
    const on = Array.from({ length: 48 }, (_, i) => i + 1).find((d) => d > 3 && feastOn(d) && weatherAtSite(w.realm, town, d) !== "storm")!;
    const eve = dayAt(town, on - 1);
    expect(eve.ever(/baking for|airing their good clothes|making garlands|practising the dances/)).toBeGreaterThan(eve.people * 0.1);
    const feast = dayAt(town, on);
    expect(feast.ever(/^at the feast of|^keeping a poor/)).toBeGreaterThan(feast.people * 0.4);
    // They come and go in their own time: some are there early, more later.
    expect(feast.at(17, /at the feast of|keeping a poor/)).toBeGreaterThan(feast.at(13, /at the feast of|keeping a poor/));
    const after = dayAt(town, on + 1);
    expect(after.ever(/sweeping up after|sleeping off|taking down/)).toBeGreaterThan(5);
    // Its trestles go up by the crew's work and come down the day after.
    const t = occasionsAt(w.realm, w.store, town, on).structures.find((x) => x.kind === "feast")!;
    expect(t.crew.length).toBeGreaterThan(1);
    expect([standing(t, on - 3, 720), standing(t, on, 18 * 60), standing(t, on + 1, 22 * 60)]).toEqual([0, 1, 0]);
    expect(raisedAt(w.realm, w.store, town, on, 18 * 60).some((x) => x.kind === "feast" && x.up === 1)).toBe(true);
    expect(eve.ever(/putting up the trestles/) + dayAt(town, on - 2).ever(/putting up the trestles/)).toBeGreaterThan(0);
    // Those who can be talked to are part of it like anyone else.
    const folk = (w.store.people.loadSite(town, "full") as PersonRow[]).filter((r) => r.death === null && !r.away);
    expect(folk.filter((r) => [14, 16, 18].some((h) => askedOf(w.realm, w.store, r.id, on, h)?.place === "square")).length).toBeGreaterThan(20);
  });

  it("a market is packed for, stood at, looked round and packed up", () => {
    const s = w.realm.settlements[town]!;
    const on = Array.from({ length: 40 }, (_, i) => i + 4).find((d) => isMarketDay({ s }, d) && occasionsAt(w.realm, w.store, town, d).structures.some((t) => t.kind === "stalls") && [d - 1, d, d + 1].every((x) => !feastOn(x) && weatherAtSite(w.realm, town, x) !== "storm"))!;
    expect(on).toBeGreaterThan(0);
    expect(dayAt(town, on - 1).ever(/ready for market day|for market day/)).toBeGreaterThan(5);
    const day = dayAt(town, on);
    expect(day.ever(/selling/)).toBeGreaterThan(5);
    expect(day.ever(/looking round the market|at the market for the household/)).toBeGreaterThan(20);
  });

  it("reads the world and changes nothing: the same day asks the same, whenever it is asked", () => {
    const a = JSON.stringify(occasionsAt(w.realm, w.store, town, 6));
    occasionsAt(w.realm, w.store, w.start, 6);
    const other = worldAt(1, 1);
    expect(JSON.stringify(occasionsAt(other.realm, other.store, town, 6))).toBe(a);
  });
});

describe("N122 bands on the road", () => {
  it("levies walk to the muster from their own towns; the army leaves in bands, one behind the other", () => {
    const { realm, store, start } = worldAt(1, 1);
    const mine = realm.settlements[start]!.kingdom!;
    const foe = Object.keys(realm.kingdoms).filter((k) => k !== mine && !realm.kingdoms[k]!.fallen).sort()[0]!;
    const muster = realm.kingdoms[foe]!.capital!;
    const war = declareWar(realm, [`k:${foe}`], [`k:${mine}`], 1, "a test", { kind: "border", town: start } as never);
    const from = Object.values(realm.settlements).filter((s) => s.kingdom === foe && s.id !== muster && !s.way && !s.abandoned && s.population > 100).sort((x, y) => (x.id < y.id ? -1 : 1))[0]!.id;
    const a: Army = {
      id: `army:${war.id}:${foe}`, war: war.id, party: `k:${foe}`, side: "attackers", since: 0, levy: {}, raised: { [muster]: 60, [from]: 10 }, status: "mustering",
      camp: { pos: { ...realm.settlements[muster]!.pos }, muster, target: start, supply: 10, morale: 70, marchDays: 1, arrived: false },
    } as Army;
    armiesOf(realm).push(a);
    const call = (site: string, n: number) => {
      const men = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.job !== "child" && !r.away && !r.persona).slice(0, n);
      for (const r of men) store.people.update(r.id, { away: JSON.stringify({ journey: a.id, since: 0, purpose: "war", returns: true }) });
      return men.map((r) => r.id);
    };
    const [near, far] = [call(muster, 60), call(from, 10)];
    const go = (day: number) => armyTrips({ realm, store, data: roadDataOf(realm), day, live: new Set(), ensure: () => {} });
    go(2);
    const walk = bandsOf(realm, a);
    expect(walk.map((j) => j.path[0])).toEqual([from]);
    expect(walk[0]!.party.map((t) => t.person).sort()).toEqual([...far].sort());
    expect(soldierAt(realm, a, far[0]!, walk[0]!.depart + 60)).not.toBe(muster);
    expect(soldierAt(realm, a, near[0]!, walk[0]!.depart + 60)).toBe(muster);
    a.status = "fighting";
    go(3);
    const bands = (bandsOf(realm, a) as Journey[]).filter((j) => j.path.at(-1) === start).sort((x, y) => x.depart - y.depart);
    expect(bands.length).toBeGreaterThan(2);
    expect(bands[0]!.id).toBe(a.id);
    expect(new Set(bands.map((j) => j.depart)).size).toBe(bands.length);
    // Everyone is in one band and no more.
    const all = bands.flatMap((j) => j.party.map((t) => t.person));
    expect(new Set(all).size).toBe(all.length);
    expect(near.every((id) => all.includes(id))).toBe(true);
    expect(bands.every((j) => j.party.every((t) => JSON.parse(store.people.get(t.person)!.away!).journey === j.id))).toBe(true);
    // A bigger army has more bands and bigger ones; a village's few go as one.
    expect(bandOf(6)).toBeGreaterThan(5);
    const count = (men: number) => Math.ceil(men / bandOf(men));
    expect(count(12)).toBe(1);
    expect(count(600)).toBeGreaterThan(count(200));
    expect(count(200)).toBeGreaterThan(count(60));
    expect(bandOf(200)).toBeGreaterThan(bandOf(60));
  });

  it("people from round about set out for a feast in small bands, at their own times", () => {
    const { realm, store, live } = worldAt(1, 1);
    const on = Array.from({ length: 48 }, (_, i) => i + 1).find((d) => d > 4 && feastOn(d))!;
    for (const day of [on - 3, on - 2, on - 1]) crowdTrips({ realm, store, data: roadDataOf(realm), day, live, ensure: () => {} });
    const bands = (realm.journeys as unknown as Journey[]).filter((j) => j.kind === "crowd");
    expect(bands.length).toBeGreaterThan(3);
    expect(bands.every((j) => j.party.length <= 9)).toBe(true);
    // Nearly all are there for it; a band can have a bad road.
    expect(bands.filter((j) => (j.turn?.arrive ?? 0) < on * 1440).length).toBeGreaterThan(bands.length * 0.9);
    expect(new Set(bands.map((j) => j.depart)).size).toBeGreaterThan(bands.length / 2);
  });
});

describe("ids are never used twice", () => {
  it("a place whose counters were read before its people were rolled still gives the next child an id of its own", () => {
    const { store } = worldAt(1, 1);
    const rows = store.people.loadSite("ashcross", "full").slice(0, 5) as PersonRow[];
    const empty = new WorldStore(":memory:");
    expect(empty.people.seq("ashcross").next_id).toBe(0);
    empty.people.insertMany(rows);
    const top = Math.max(...rows.map((r) => Number(r.id.split("_").at(-1))));
    expect(empty.people.seq("ashcross").next_id).toBe(top + 1);
    expect(empty.people.seq("ashcross").next_n).toBe(Math.max(...rows.map((r) => r.n)) + 1);
  });
});

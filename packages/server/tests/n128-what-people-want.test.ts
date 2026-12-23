import { CrowdSim, feels, type CrowdDay, type HomeStore } from "@garden-of-eden/shared";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { crowdDayAt } from "../src/game/events-calendar.js";
import { homeRows } from "../src/game/liveness/common.js";
import { describeNeeds, FROZEN, PARCHED, tickNeeds } from "../src/game/needs.js";
import { occasionsAt, withOccasions } from "../src/game/occasions/day.js";
import { stageOf } from "../src/game/occasions/ground.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import { planHour } from "../src/game/schedule.js";
import { foodAtHome, shortToday } from "../src/game/table/larder.js";
import { folkNeeds } from "../src/game/table/view.js";
import { tableWeek } from "../src/game/table/week.js";
import { siteMap } from "../src/web/sites.js";
import { worldAt } from "./worlds.js";

/** N128: townsfolk are hungry, thirsty, tired and cold as the player is, and what they do about it depends on what they have. */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

let w: ReturnType<typeof worldAt>;
let town: string;
let sim: CrowdSim;
let base: CrowdDay;
beforeAll(() => {
  w = worldAt(1, 1);
  town = Object.values(w.realm.settlements).filter((s) => s.kind === "town" && !s.abandoned && !s.way).sort((a, b) => a.population - b.population || (a.id < b.id ? -1 : 1))[0]!.id;
  w.realm.settlements[town]!.food = 60;
  const day = w.realm.day;
  tableWeek(w.realm, w.store, w.realm.settlements[town]!, homeRows(w.realm, w.store, town, day), day);
  const map = siteMap(w.realm.settlements[town]!, "village", w.realm);
  sim = new CrowdSim({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones } as never, rosterFromStore(w.store.people, w.realm, town, map, day)!);
  base = { ...withOccasions(crowdDayAt({ day, realm: w.realm } as never, town), occasionsAt(w.realm, w.store, town, day), stageOf(w.realm, town, map)), weather: "clear", season: "spring", festival: false, ill: 0 };
});

/** The same day in a town where every house is short of the same things. */
const all = (short: HomeStore, d: Partial<CrowdDay> = {}): CrowdDay => ({ ...base, ...d, homes: Object.fromEntries(sim.map.buildings.map((_, i) => [i, short])) });
const doings = (d: CrowdDay, words: RegExp) => sim.roster.people.filter((p) => sim.plan(p, w.realm.day, d).some((e) => words.test(e.doing))).length;
const mean = (d: CrowdDay, minute: number, key: "food" | "water" | "rest" | "warm") => {
  const l = sim.roster.people.filter((p) => p.age >= 14).map((p) => sim.needsAt(p, w.realm.day, minute, d)![key]);
  return l.reduce((a, b) => a + b, 0) / l.length;
};

describe("N128 what people want", () => {
  it("every house has a larder, and it is eaten down day by day", () => {
    const day = w.realm.day;
    const homes = [...new Set(sim.roster.people.filter((p) => foodAtHome(w.realm, town, p.home, day) !== undefined).map((p) => p.home))];
    expect(homes.length).toBeGreaterThan(10);
    const full = homes.find((h) => foodAtHome(w.realm, town, h, day)! > 3)!;
    expect(foodAtHome(w.realm, town, full, day + 2)).toBeCloseTo(foodAtHome(w.realm, town, full, day)! - 2, 5);
    expect(shortToday(w.realm, town, day + 200)![full]!.bare).toBe(true);
    expect(base.homes).toBeDefined();
  });

  it("the well fed stay fed, and the poor with empty larders do not", () => {
    const fed = all({});
    const poor = all({ bare: true, broke: true });
    expect(mean(fed, 20 * 60, "food")).toBeGreaterThan(mean(poor, 20 * 60, "food") + 10);
    for (const key of ["food", "water", "rest"] as const) expect(mean(fed, 15 * 60, key), key).toBeGreaterThan(30);
  });

  it("with nothing at home, those with coin go out to eat and those without ask for it", () => {
    const out = /^eating at (?!home|the church)/;
    expect(doings(all({ bare: true }), out)).toBeGreaterThan(doings(all({}), out));
    const asks = /the church's table|a neighbour could spare/;
    expect(doings(all({}), asks)).toBe(0);
    expect(doings(all({ bare: true, broke: true }), asks)).toBeGreaterThan(0);
  });

  it("a cold house in winter sends them to a fire", () => {
    const winter = { season: "winter", weather: "snow" };
    const fires = /by the fire (at the inn|in the church)/;
    expect(doings(all({}, winter), fires)).toBe(0);
    expect(doings(all({ cold: true }, winter), fires)).toBeGreaterThan(0);
    expect(mean(all({ cold: true }, winter), 6 * 60, "warm")).toBeLessThan(mean(all({}, winter), 6 * 60, "warm"));
  });

  it("where needs are not followed, days are as they were", () => {
    const { homes: _h, ...plain } = base;
    expect(sim.needsAt(sim.roster.people[0]!, w.realm.day, 600, plain)).toBeNull();
  });

  it("what they feel shows on them", () => {
    expect(feels({ food: 90, water: 90, rest: 90, warm: 90 })).toEqual([]);
    const f = folkNeeds({ food: 5, water: 90, rest: 90, warm: 20 }, 0);
    expect(f.words[0]).toBe("starving and cold");
    expect(f.words[1]).toBe("nothing to eat at home");
    expect(f.tags).toEqual(["cold", "hungry"]);
  });
});

describe("N128 those who talk", () => {
  const persona = { schedule: [{ from: 6, to: 20, activity: "work", place: "gate" }, { from: 20, to: 21, activity: "eat", place: "home" }, { from: 21, to: 6, activity: "sleep", place: "home" }] } as never;
  it("grow thirsty and cold at their work, and go and see to it", () => {
    const needs = { hunger: 20, energy: 80 } as Parameters<typeof tickNeeds>[0];
    for (let h = 0; h < 9; h++) tickNeeds(needs, "work", { chill: 3 });
    expect(needs.thirst).toBeGreaterThanOrEqual(PARCHED());
    expect(needs.warm).toBeLessThanOrEqual(FROZEN());
    expect(describeNeeds(needs)).toContain("thirsty");
    const at = (n: object, money = 500) => planHour(persona, { needs: { hunger: 20, energy: 80, ...n }, money } as never, { day: 1, hour: 10 } as never);
    expect(at({ thirst: 90 }).place).toBe("square");
    // The inn's fire is for those who can pay; the rest go home to their own.
    expect(at({ warm: 5 }).place).toBe("inn");
    expect(at({ warm: 5 }, 50).place).toBe("home");
    expect(at({}).place).toBe("gate");
  });
});

import { CrowdSim, type CrowdDay } from "@garden-of-eden/shared";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { bodyAct, bodyHours, bodyView } from "../src/game/body/day.js";
import { householdOf } from "../src/game/interior/inside.js";
import { crowdDayAt } from "../src/game/events-calendar.js";
import { occasionsAt, withOccasions } from "../src/game/occasions/day.js";
import { stageOf } from "../src/game/occasions/ground.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import { fareAt, tablesOf } from "../src/game/table/fare.js";
import { openHouses, peekTable, tablePart } from "../src/game/table/state.js";
import { eaterySigns, localeTable } from "../src/game/table/view.js";
import { tableHere, tableWeek, wanted } from "../src/game/table/week.js";
import { homeRows } from "../src/game/liveness/common.js";
import { siteMap } from "../src/web/sites.js";
import { worldAt } from "./worlds.js";

/** N127: places to eat, more of them where the food is loved, and a player who has to see to themselves in a town. */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

let w: ReturnType<typeof worldAt>;
let town: string;
beforeAll(() => {
  w = worldAt(1, 1);
  const all = Object.values(w.realm.settlements).filter((s) => !s.abandoned && !s.way);
  town = all.filter((s) => s.kind === "town").sort((a, b) => a.population - b.population || (a.id < b.id ? -1 : 1))[0]!.id;
  for (const id of [town, w.start]) {
    w.realm.settlements[id]!.food = 60;
    tableHere(w.realm, w.store, id, w.realm.day);
  }
});

/** A place's week on the day the world has got to: its people are only read up to then. */
const week = (id: string, day: number) => tableWeek(w.realm, w.store, w.realm.settlements[id]!, homeRows(w.realm, w.store, id, day), day);

describe("N127 eating places", () => {
  it("a village and a town have somewhere to eat, kept by the household whose home it is", () => {
    for (const id of [town, w.start]) {
      const houses = peekTable(w.realm, id)!.houses;
      expect(houses.length, id).toBeGreaterThan(0);
      expect(new Set(houses.map((h) => h.lot)).size).toBe(houses.length);
      const map = siteMap(w.realm.settlements[id]!, "village", w.realm);
      const rows = homeRows(w.realm, w.store, id, w.realm.day);
      for (const h of houses) {
        expect(map.buildings[h.lot]?.kind).toBe("house");
        expect(rows.find((r) => r.id === h.keeper)?.home).toBe(h.lot);
        expect(eaterySigns(w.realm, id).get(h.lot)).toContain(h.name);
      }
      expect(tablesOf(w.realm, w.realm.settlements[id]!)[0]?.kind).toBe("inn");
    }
  });

  it("a place that loves its food keeps more of them", () => {
    const village = { kind: "village", population: 120 } as const;
    const big = { kind: "town", population: 500 } as const;
    for (const s of [village, big]) {
      expect(wanted(s, 1, 200)).toBeGreaterThan(wanted(s, 0, 200));
      expect(wanted(s, 2, 200)).toBeGreaterThan(wanted(s, 1, 200));
    }
    expect(wanted(village, 0, 200)).toBeGreaterThan(0);
  });

  it("they shut in a hungry place, and open again when there is food", () => {
    const s = w.realm.settlements[town]!;
    s.food = 5;
    week(town, w.realm.day);
    expect(openHouses(peekTable(w.realm, town))).toHaveLength(0);
    expect(localeTable(w.realm, town)!.houses.every((h) => h.shut)).toBe(true);
    s.food = 60;
    week(town, w.realm.day);
    expect(openHouses(peekTable(w.realm, town)).length).toBeGreaterThan(0);
  });

  it("townsfolk eat and drink there, and those who live there serve", () => {
    const map = siteMap(w.realm.settlements[town]!, "village", w.realm);
    const houses = openHouses(peekTable(w.realm, town));
    const eat: string[] = [];
    const serve: string[] = [];
    for (let day = w.realm.day + 1; day < w.realm.day + 5; day++) {
      const roster = rosterFromStore(w.store.people, w.realm, town, map, day)!;
      const sim = new CrowdSim({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones } as never, roster);
      const today: CrowdDay = withOccasions(crowdDayAt({ day, realm: w.realm } as never, town), occasionsAt(w.realm, w.store, town, day), stageOf(w.realm, town, map));
      for (const p of roster.people) for (const e of sim.plan(p, day, today)) {
        if (houses.some((h) => e.doing === `eating at ${h.name}` || e.doing === `drinking at ${h.name}`)) eat.push(p.id);
        if (houses.some((h) => e.doing === `serving at ${h.name}`)) serve.push(p.id);
      }
    }
    expect(eat.length).toBeGreaterThan(0);
    expect(serve.length).toBeGreaterThan(0);
  });

  it("anyone may walk in while it trades", () => {
    const lot = openHouses(peekTable(w.realm, w.start))[0]!.lot;
    const map = siteMap(w.realm.settlements[w.start]!, "village", w.realm);
    const c = { realm: w.realm, store: w.store, map, day: w.realm.day, hour: 12 } as never;
    expect(householdOf(c, lot).kind).toBe("inn");
  });
});

describe("N127 needs in a town", () => {
  const here = (hour = 12) => {
    const s = w.realm.settlements[w.start]!;
    s.food = 60;
    const map = siteMap(s, "village", w.realm);
    const player = { name: "Wren", money: 100, hp: 30, maxHp: 30, inventory: {} as Record<string, number>, site: w.start, place: "square" };
    const world = { day: w.realm.day, hour, minute: 0, realm: w.realm, seed: w.realm.seed, player, events: [] } as never as Parameters<typeof bodyAct>[0];
    world.player.roadNeeds = { food: 50, water: 50, rest: 50, at: 0 };
    const at = (b: number) => { world.position = { ...map.buildings[b]!.front! } as never; };
    return { world, player: world.player, map, at };
  };

  it("an hour on their feet feeds nobody, and running dry costs blood", () => {
    const h = here();
    h.player.roadNeeds = { food: 20, water: 1, rest: 50, at: 0 };
    bodyHours({ world: h.world, site: () => w.start }, { day: h.world.day, hour: 12 }, 1, "awake");
    expect(h.player.money).toBe(100);
    expect(h.player.roadNeeds!.food).toBeLessThan(20);
    expect(h.player.hp).toBeLessThan(30);
  });

  it("a dish at a door is paid to the house and fills them; away from it there is none", () => {
    const h = here();
    const e = openHouses(peekTable(w.realm, w.start))[0]!;
    const dish = fareAt(w.realm, w.start, e.kind).find((d) => d.cooked)!;
    h.at(e.lot);
    const offered = bodyView(h.world, h.map)!.here!.actions;
    expect(offered.some((a) => a.op === "body-dine" && a.args?.dish === dish.id && a.enabled)).toBe(true);
    expect(bodyAct(h.world, w.start, "body-dine", { lot: e.lot, dish: dish.id })).toMatchObject({ ok: true, minutes: 20 });
    expect(h.player.money).toBeLessThan(100);
    expect(h.player.roadNeeds!.food).toBeGreaterThan(80);
    h.world.position = { x: -50, y: -50 } as never;
    expect(bodyAct(h.world, w.start, "body-dine", { lot: e.lot, dish: dish.id }).ok).toBe(false);
  });

  it("the well is free, and a bed is let in the evening", () => {
    const h = here();
    const z = h.map.zones.find((x) => x.kind === "square")!;
    h.world.position = { x: z.x0, y: z.y0 } as never;
    expect(bodyAct(h.world, w.start, "body-well", {}).ok).toBe(true);
    expect(h.player.money).toBe(100);
    expect(h.player.roadNeeds!.water).toBeGreaterThan(90);
    const inn = h.map.buildings.findIndex((b) => b.kind === "inn");
    h.at(inn);
    expect(bodyAct(h.world, w.start, "body-bed", { lot: inn }).ok).toBe(false);
    h.world.hour = 20;
    const r = bodyAct(h.world, w.start, "body-bed", { lot: inn });
    expect(r).toMatchObject({ ok: true, how: "bed" });
    expect(r.hours).toBeGreaterThan(5);
    expect(h.player.money).toBeLessThan(100);
  });

  it("hungry in the street, they are told where the nearest table is", () => {
    const h = here();
    h.world.position = { x: 0, y: 0 } as never;
    expect(bodyView(h.world, h.map)!.here!.text).toMatch(/^Food: .+ steps (north|south|east|west)$/);
  });
});

it("N127 keeps its state by place", () => expect(Object.keys(tablePart(w.realm).places)).toEqual(expect.arrayContaining([town, w.start])));

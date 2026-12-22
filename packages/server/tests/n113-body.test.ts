import { describe, expect, it } from "vitest";
import { bodyAct, bodyHours, chillOf, lit, mealPrice } from "../src/game/body/day.js";
import { tradeMoves } from "../src/game/body/trade.js";
import { marketOf, stockOf } from "../src/game/trade/model.js";
import { config } from "../src/config.js";
import { worldAt } from "./worlds.js";

/** N113: in a place the player eats, sleeps and grows cold by the clock and the purse, and their trade moves the market. */
const here = () => {
  const w = worldAt(1, 1);
  const s = w.realm.settlements[w.start]!;
  s.buildings.inn = 1;
  s.buildings.temple = 0;
  s.food = 60;
  const player = { name: "Wren", money: 100, hp: 30, maxHp: 30, inventory: {} as Record<string, number>, site: w.start, place: "square" };
  const world = { day: w.realm.day, hour: 6, minute: 0, realm: w.realm, seed: w.realm.seed, player, events: [] } as never as Parameters<typeof bodyAct>[0];
  const live = (hours: number, how: Parameters<typeof bodyHours>[3], day = world.day, hour = 6) => bodyHours({ world, site: () => w.start }, { day, hour }, hours, how);
  return { ...w, s, world, player: world.player, live };
};
const winter = Math.floor(config.daysPerYear * 0.75) + 3;

describe("N113 a body and a purse", () => {
  it("a day costs two meals, and the bread comes out of the place's market", () => {
    const w = here();
    marketOf(w.realm, w.start);
    const bread = stockOf(w.realm, w.start, "bread");
    w.player.roadNeeds = { food: 60, water: 60, rest: 90, at: 0 };
    w.live(24, "awake");
    expect(w.player.money).toBe(100 - 2 * mealPrice(w.realm, w.start));
    expect(stockOf(w.realm, w.start, "bread")).toBeLessThan(bread);
    expect(w.player.roadNeeds!.food).toBeGreaterThan(50);
  });

  it("with no coin they eat what they carry, and then go hungry", () => {
    const w = here();
    w.player.money = 0;
    w.player.inventory["bread loaf"] = 1;
    w.live(24, "awake");
    expect(w.player.inventory["bread loaf"]).toBeUndefined();
    const lines = w.live(72, "awake", w.world.day + 1);
    expect(lines.join(" ")).toContain("no coin for a meal");
    expect(w.player.hp).toBeLessThan(30);
    expect(w.player.hp).toBeGreaterThan(0);
  });

  it("a night waited through is a bed paid for once, or a night under a cart", () => {
    const w = here();
    w.live(8, "sleep", w.world.day, 22);
    const paid = 100 - w.player.money;
    expect(paid).toBeGreaterThan(0);
    expect(w.player.roadNeeds!.bed!.kind).toBe("inn");
    const poor = here();
    poor.player.money = 0;
    poor.live(8, "sleep", poor.world.day, 22);
    expect(poor.player.roadNeeds!.bed!.kind).toBe("rough");
    expect(poor.player.roadNeeds!.rest).toBeLessThanOrEqual(90);
    const home = here();
    home.player.home = { site: home.start, building: 1 };
    home.live(8, "sleep", home.world.day, 22);
    expect(home.player.roadNeeds!.bed!.kind).toBe("own");
    expect(home.player.money).toBe(100);
  });

  it("winter bites, less in a cloak, and a fire puts it right", () => {
    const w = here();
    expect(chillOf(w.world, winter, 23)).toBeGreaterThan(chillOf(w.world, winter, 12));
    w.live(6, "awake", winter, 0);
    const bare = w.player.roadNeeds!.warm!;
    const c = here();
    c.player.inventory["warm cloak"] = 1;
    c.live(6, "awake", winter, 0);
    expect(c.player.roadNeeds!.warm!).toBeGreaterThan(bare);
    expect(bare).toBeLessThan(80);
    bodyAct(w.world, w.start, "body-fire", {});
    expect(w.player.roadNeeds!.warm).toBe(100);
  });

  it("a lantern is alight after dark while there is oil", () => {
    const w = here();
    w.player.inventory = { lantern: 1, "lamp oil": 1 };
    w.world.hour = 12;
    expect(lit(w.world)).toBe(false);
    w.world.hour = 23;
    expect(lit(w.world)).toBe(true);
    w.live(24, "awake");
    w.world.hour = 23;
    w.player.roadNeeds!.oil = 0;
    expect(w.player.inventory["lamp oil"]).toBeUndefined();
    expect(lit(w.world)).toBe(false);
  });

  it("what the player sells is in the market, what they buy is gone from it", () => {
    const w = here();
    marketOf(w.realm, w.start);
    const was = stockOf(w.realm, w.start, "bread");
    tradeMoves(w.world, "bread loaf", 1);
    const more = stockOf(w.realm, w.start, "bread");
    expect(more).toBeGreaterThan(was);
    tradeMoves(w.world, "bread loaf", -1);
    expect(stockOf(w.realm, w.start, "bread")).toBeCloseTo(was);
  });
});

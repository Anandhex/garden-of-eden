import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { familyOf, PLAYER } from "../src/game/family.js";
import { houseRows, lifePlayerDay, lifeRows } from "../src/game/life/day.js";
import { emptyHouses, HIREABLE, housePrice, lifeOf, workshopPrice } from "../src/game/life/model.js";
import { newWorld } from "../src/game/save.js";
import { checkPlayerWorldBounds } from "../src/game/society/bounds.js";
import { societyAct } from "../src/game/society/player.js";
import { Town } from "../src/game/town.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { FakeProvider } from "./helpers.js";

/**
 * N66: the player's own life. The player buys a workshop in the start town through the one `society` action (offered, then confirmed),
 * hires a hand who runs it while they travel (the ledger shows sales on days they were away), pays wages and the head's tax through the
 * ledger, and finds that hands left unpaid skim and leave; an empty house is bought, a rented one is lost for unpaid rent; the household
 * shows a spouse, and the player never ages.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.peopleLazy = "";
  config.firstHour = false;
  config.society.ownLife = true;
});

function game(seed: number) {
  const templates = loadCreatureTemplates();
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, Math.random, seed);
  materialisePeople(world.realm!, store.people, world.day);
  const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, stories: false });
  return { town, world, store, realm: world.realm! };
}
const hands = (store: WorldStore, site: string, day: number) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && HIREABLE.has(r.job) && r.shop === null && day - r.born_day > 18 * 48).sort((a, b) => a.id.localeCompare(b.id));

/** Days of the player's life, from the next day on. */
function live(town: Town, days: number): string[] {
  const out: string[] = [];
  const start = town.world.day;
  for (let d = start + 1; d <= start + days; d++) {
    town.world.day = d;
    out.push(...lifePlayerDay(town, d));
  }
  return out;
}

describe("N66 steps 1 and 3: a workshop, and a hand who runs it while the player travels", () => {
  it("buys a workshop in the start town, hires an apprentice, and the ledger shows sales made on days the player was away; wages and tax go to the place", () => {
    const { town, world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const s = realm.settlements[home]!;
    p.money = 5000;
    // Offered first, with the price; then done.
    const offer = societyAct(town, "buyworkshop", { trade: "smith" });
    expect(offer.confirm).toContain(String(workshopPrice(s) / 100).split(".")[0]);
    expect(lifeOf(p).business).toBeUndefined();
    const treasury = s.treasury;
    const done = societyAct(town, "confirm");
    expect(done.ok).toBe(true);
    const bz = lifeOf(p).business!;
    expect(bz.site).toBe(home);
    expect(s.treasury).toBe(treasury + workshopPrice(s));
    // Hire a hand at their asking wage.
    const h = hands(store, home, world.day)[0]!;
    expect(societyAct(town, "hire", { npc: h.id, wage: 1 }).ok).toBe(false);
    const hired = societyAct(town, "hire", { npc: h.id });
    expect(hired.ok, hired.lines.join(" ")).toBe(true);
    expect(bz.employees.map((e) => e.id)).toEqual([h.id]);
    // The player goes away for a fortnight.
    p.site = s.roads[0]!;
    const money = p.money;
    live(town, 14);
    const away = bz.ledger.filter((l) => l.away && l.sold > 0);
    expect(away.length).toBeGreaterThanOrEqual(10);
    expect(bz.totals.wages).toBeGreaterThan(0);
    expect(bz.totals.tax).toBeGreaterThan(0);
    expect(p.money).not.toBe(money);
    // Word from the hand, and the Life page shows it.
    expect(p.journal?.some((j) => j.id.startsWith(`life:word:${bz.id}`))).toBe(true);
    p.site = home;
    expect(lifeRows(town).some((r) => /while you were away/.test(r.text))).toBe(true);
    for (const b of checkPlayerWorldBounds(realm, p).filter((x) => x.phase === "N66")) expect(b.ok, `${b.name}: ${b.detail}`).toBe(true);
  });
});

describe("N66 step 4: unpaid hands skim and leave", () => {
  it("with no coin for wages, hands grow sullen, take from the till, and leave", () => {
    const { town, world, store } = game(1);
    const p = world.player;
    const home = p.site!;
    p.money = 5000;
    societyAct(town, "buyworkshop", { trade: "weaver" });
    societyAct(town, "confirm");
    // Promised more a day than the workshop takes in.
    for (const h of hands(store, home, world.day).slice(0, 2)) societyAct(town, "hire", { npc: h.id, wage: 20 });
    const bz = lifeOf(p).business!;
    expect(bz.employees).toHaveLength(2);
    // Every copper taken from the player each morning: only the day's takings to pay wages with, and not enough.
    const lines: string[] = [];
    const start = world.day;
    for (let d = start + 1; d <= start + 12; d++) {
      world.day = d;
      p.money = 0;
      lines.push(...lifePlayerDay(town, d));
    }
    expect(bz.totals.short).toBeGreaterThan(0);
    expect(bz.employees).toHaveLength(0);
    expect(lines.join(" ")).toMatch(/tired of waiting for wages/);
  });
});

describe("N66 steps 1–2 and 5–6: a house, rent, the household, no age", () => {
  it("an empty house is bought and becomes the player's home; a rented one is lost for unpaid rent; a spouse shows in the household; the player has no age", () => {
    const { town, world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const s = realm.settlements[home]!;
    // A household dies out: their house stands empty.
    const rows = (store.people.loadSite(home, "full") as PersonRow[]).filter((r) => r.home !== null);
    const houses = [...new Set(rows.map((r) => r.home!))].sort((a, b) => a - b);
    for (const b of houses.slice(0, 2)) for (const r of rows.filter((x) => x.home === b)) store.people.update(r.id, { death: JSON.stringify({ day: 1, cause: "illness", site: home }) });
    const empty = emptyHouses(houseRows(store, home), [], home);
    expect(empty).toEqual(houses.slice(0, 2));
    p.money = 5000;
    societyAct(town, "buyhome", { building: empty[0] });
    expect(societyAct(town, "confirm").ok).toBe(true);
    expect(p.home).toEqual({ site: home, building: empty[0] });
    expect(p.money).toBe(5000 - housePrice(s));
    // A second house in the same place isn't sold to them; giving the first up frees it.
    expect(societyAct(town, "renthome", { building: empty[1], confirm: true }).ok).toBe(false);
    const held = lifeOf(p).holdings[0]!;
    societyAct(town, "leavehome", { holding: held.id });
    expect(p.home).toBeUndefined();
    // Rented, then no coin: warned, then turned out.
    expect(societyAct(town, "renthome", { building: empty[1], confirm: true }).ok).toBe(true);
    p.money = 0;
    const lines = live(town, 20);
    expect(lines.join(" ")).toMatch(/rent on your house/);
    expect(lines.join(" ")).toMatch(/turned out of the house/);
    expect(p.home).toBeUndefined();
    // The household: married to a talker (N11's marriage), shown on the Life page; the player has no age to grow.
    const talker = Object.keys(world.talkers ?? {})[0] ?? "someone";
    familyOf(world).marriages.push({ a: PLAYER, b: talker, day: world.day });
    expect(lifeRows(town).some((r) => /married to/.test(r.text) && /You don't age/.test(r.text))).toBe(true);
    expect((p as unknown as Record<string, unknown>).age).toBeUndefined();
    expect((p as unknown as Record<string, unknown>).born_day).toBeUndefined();
  });
});

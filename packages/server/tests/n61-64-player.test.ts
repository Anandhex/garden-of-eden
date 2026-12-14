import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { seededRng } from "../src/game/dice.js";
import { arson, flood, FLOOD_DAYS, floodRoadsOf } from "../src/game/disaster/day.js";
import { disastersOf, floodedRoads, peekDisasters } from "../src/game/disaster/model.js";
import { seedOutbreak, stepOutbreak } from "../src/game/epidemic/day.js";
import { epidemicsOf, outbreakAt, peekEpidemics } from "../src/game/epidemic/model.js";
import { CARRY_CHANCE, nurse, peekSickness, playerEpidemicDay } from "../src/game/epidemic/player.js";
import { BREAK_EVERY, breakawayPush, breakawaysDay, exploreDay, found, playerFind } from "../src/game/explore/day.js";
import { exploreOf } from "../src/game/explore/model.js";
import { HELD_OUT, NEEDS, newKingdomsDay } from "../src/game/kingdoms/day.js";
import { kingdomsOf, noteBirth, OFFER_DAYS, standing } from "../src/game/kingdoms/model.js";
import { courtRows, crownRefusal, playerKingdom } from "../src/game/kingdoms/player.js";
import { endWar, warOf } from "../src/game/realm/diplomacy.js";
import { makeFigure } from "../src/game/realm/figures.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { breakAway } from "../src/game/realm/politics.js";
import { policyOf } from "../src/game/realm/policy.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { closedOn, floodAt, pathAround } from "../src/game/road/snow.js";
import { newWorld } from "../src/game/save.js";
import { societyAct, societyView } from "../src/game/society/player.js";
import { Town } from "../src/game/town.js";
import { foundPlayerFaction } from "../src/game/unrest/player.js";
import { siteMap } from "../src/web/sites.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { FakeProvider } from "./helpers.js";

/**
 * Finishing Stage 6 (N61–N64), the player's part and what the first cuts left: the player catches, carries and nurses a sickness; arson by
 * the player and by a sworn band; floods close the fords; the player's own finds are claimed and settled; hamlets founded in play break
 * away; and the player takes a crown and rules from a court panel.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.peopleLazy = "";
  config.firstHour = false;
  config.playerDefeat = "knockout";
  config.maxKingdoms = 12;
  for (const k of ["epidemics", "disasters", "exploration", "newKingdoms", "unrest", "trials"] as const) config.society[k] = true;
});

function game(seed: number) {
  const templates = loadCreatureTemplates();
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, Math.random, seed);
  materialisePeople(world.realm!, store.people, world.day);
  const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, stories: false });
  return { town, world, store, realm: world.realm! };
}

const other = (realm: Realm, not: string): Settlement =>
  Object.values(realm.settlements)
    .filter((s) => s.id !== not && !s.way && !s.abandoned && s.population >= 60 && !s.species)
    .sort((a, b) => a.id.localeCompare(b.id))[0]!;

describe("N61 step 5: the player and the sickness", () => {
  it("catches it in a sick place, suffers it without dying, carries it to a clean place, and is then spared it", () => {
    const { world, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const o = seedOutbreak(realm, home, "plague", world.day, { via: "a test" }, 2)!;
    o.share = 0.3;
    o.I = Math.round(realm.settlements[home]!.population * 0.3);
    let day = world.day;
    while (!p.illness && day < world.day + 30) playerEpidemicDay(realm, p, ++day);
    expect(p.illness?.id).toBe("plague");
    expect(o.playerCaught).toBe(day);
    // Gone to a clean place while sick: it may take it from them (by the day's dice), and the HP it costs never kills.
    const clean = other(realm, home);
    p.site = clean.id;
    const lines: string[] = [];
    while (p.illness && day < world.day + 60) lines.push(...playerEpidemicDay(realm, p, ++day));
    expect(p.hp).toBeGreaterThanOrEqual(1);
    expect(lines.some((l) => /has passed/.test(l))).toBe(true);
    expect(peekSickness(p)!.immune!.plague).toBe(day);
    const carried = peekSickness(p)!.carried ?? [];
    if (carried.length > 0) {
      const there = epidemicsOf(realm).outbreaks.find((x) => x.id === carried[0])!;
      expect(there.site).toBe(clean.id);
      expect(there.via).toContain(p.name);
    }
    expect(CARRY_CHANCE()).toBeGreaterThan(0);
    // Back among the sick: spared while immune.
    p.site = home;
    o.share = 0.5;
    for (let d = day + 1; d < day + 10; d++) playerEpidemicDay(realm, p, d);
    expect(p.illness ?? null).toBeNull();
  });

  it("nursing (the society op) saves lives: fewer die of the same outbreak than without it, more so with herbs", () => {
    const run = (how: "none" | "plain" | "herbs") => {
      const { town, world, realm } = game(1);
      const p = world.player;
      p.renown = 0;
      p.inventory = how === "herbs" ? { "wild herbs": 20 } : {};
      const site = town.site();
      const o = seedOutbreak(realm, site, "plague", world.day, { via: "a test" }, 30)!;
      // Immune for the test, so the nurse keeps nursing.
      ((p.society ??= {}).sickness ??= {}).immune = { plague: world.day };
      for (let d = world.day; d < world.day + 60 && o.ended === undefined; d++) {
        if (how !== "none" && o.share > 0 && d % 2 === 0) {
          world.day = d;
          const r = societyAct(town, "nurse");
          expect(r.ok).toBe(true);
        }
        stepOutbreak(realm, realm.settlements[site]!, o, d, false);
      }
      return { o, p, realm };
    };
    const none = run("none");
    const plain = run("plain");
    const herbs = run("herbs");
    expect(plain.o.dead).toBeLessThan(none.o.dead);
    expect(herbs.o.dead).toBeLessThan(plain.o.dead);
    expect(herbs.o.saved!).toBeGreaterThan(0);
    expect(herbs.p.renown).toBeGreaterThan(0);
    expect(herbs.realm.news.some((n) => /nursing the sick/.test(n.text))).toBe(true);
  });
});

describe("N62: arson and floods", () => {
  it("the player sets a building alight (offered, then confirmed): a fire on the map with the player named as the arsonist", () => {
    const { town, world, realm } = game(1);
    const site = town.site();
    const s = realm.settlements[site]!;
    const m = siteMap(s, "village", realm);
    const at = m.buildings.findIndex((b) => b.kind === "house");
    const offer = societyAct(town, "burn", { building: at });
    expect(offer.confirm).toMatch(/Set fire/);
    const r = societyAct(town, "confirm");
    expect(r.ok).toBe(true);
    const d = peekDisasters(realm)!.list.find((x) => x.kind === "fire" && x.arson)!;
    expect(d.arson!.by).toBe("player");
    expect(d.burned!.length).toBeGreaterThanOrEqual(0);
    expect(d.day).toBe(world.day);
  });

  it("a band's leader (a named person) can set the fire, and the record names them", () => {
    const { store, realm, world } = game(1);
    const site = world.player.site!;
    const row = (store.people.loadSite(site, "full") as PersonRow[]).find((x) => x.death === null && x.job !== "child")!;
    const d = arson(realm, realm.settlements[site]!, 0, world.day, { id: row.id, name: row.name, against: "the reeve" }, { store, live: new Set([site]) });
    expect(d.arson).toEqual({ by: row.id, name: row.name, against: "the reeve" });
    expect(d.cause).toContain(row.name);
  });

  it("a flood closes the roads out of a place that ford or ferry a river, for its days; journeys go round, walkers are stopped at the ford", () => {
    const realm = generateRealm(1, 1);
    const data = roadDataOf(realm);
    const s = Object.values(realm.settlements)
      .filter((x) => !x.way && !x.abandoned && floodRoadsOf(realm, x).length > 0)
      .sort((a, b) => a.id.localeCompare(b.id))[0]!;
    expect(s).toBeDefined();
    const day = 30;
    flood(realm, disastersOf(realm), s, day, {});
    const roads = floodedRoads(realm, day);
    expect(roads.length).toBeGreaterThan(0);
    expect([...closedOn(realm, data, day)]).toEqual(expect.arrayContaining(roads));
    const road = data.roads.find((r) => r.id === roads[0])!;
    const crossing = data.crossings.find((c) => c.road === road.id && (c.kind === "ford" || c.kind === "ferry"))!;
    expect(floodAt(realm, data, day, crossing.at.x, crossing.at.y)?.id).toBe(road.id);
    // A journey along that road goes round it, or waits.
    const around = pathAround(realm, data, [road.a, road.b], [{ id: road.id }], day);
    if (around) expect(around.path).not.toEqual([road.a, road.b]);
    expect(realm.news.some((n) => n.at === s.id && /fords are under water/.test(n.text))).toBe(true);
    // Open again when it goes down.
    expect(floodedRoads(realm, day + FLOOD_DAYS())).toEqual([]);
  });
});

describe("N63: the player's finds and hamlets breaking away", () => {
  it("ore the player found and reported is claimed, a road built to it, and a hamlet founded there", () => {
    const realm = generateRealm(1, 1);
    const s = Object.values(realm.settlements)
      .filter((x) => !x.way && !x.abandoned && x.kind === "village" && !x.species)
      .sort((a, b) => a.id.localeCompare(b.id))[0]!;
    s.treasury = 5000;
    s.food = 100;
    s.population = Math.max(s.population, 200);
    const spot = { x: Math.round((s.pos.x + 20) * 93), y: Math.round((s.pos.y + 5) * 93) };
    const f = playerFind(realm, { poi: "ore:test", kind: "ore", x: spot.x, y: spot.y, site: s.id, by: "Wren" }, 5)!;
    expect(f.player).toEqual({ poi: "ore:test", reportedTo: s.id });
    expect(f.foundBy).toContain("Wren");
    expect(f.claimedBy).toBe(s.id);
    // Reported twice: one find.
    expect(playerFind(realm, { poi: "ore:test", kind: "ore", x: spot.x, y: spot.y, site: s.id, by: "Wren" }, 6)).toBeNull();
    for (let d = 6; d < 120 && !f.hamlet; d++) exploreDay(realm, d);
    expect(f.road?.done).toBeDefined();
    expect(f.hamlet).toBeDefined();
    expect(realm.settlements[f.hamlet!]!.founded?.from).toBe(s.id);
  });

  it("a hamlet founded in play, a year old, with an ambitious and disloyal head, breaks away from its parent", () => {
    const realm = generateRealm(1, 1);
    const s = Object.values(realm.settlements)
      .filter((x) => !x.way && !x.abandoned && x.kind === "village" && !x.species && x.kingdom)
      .sort((a, b) => a.id.localeCompare(b.id))[0]!;
    s.treasury = 5000;
    s.food = 100;
    s.population = Math.max(s.population, 200);
    const f = playerFind(realm, { poi: "ore:test2", kind: "ore", x: Math.round((s.pos.x - 18) * 93), y: Math.round((s.pos.y + 9) * 93), site: s.id, by: "Wren" }, 5)!;
    f.road = { from: s.id, start: 5, days: 1, cost: 0, done: 6 };
    const id = found(realm, f, 6)!;
    const h = realm.settlements[id]!;
    // Too young, and no head yet: no push.
    expect(breakawayPush(realm, h, 10)).toBeNull();
    const head = makeFigure(realm, seededRng(3), { role: "village head", home: id, tier: "G", age: 35, renown: 10, rose: "crowd" }, 6);
    head.ambition = 1;
    head.loyalty = 0.1;
    h.leader = head.id;
    expect(breakawayPush(realm, h, 6 + 48)?.words.join(" ")).toMatch(/ambitious/);
    let day = 6 + 48;
    while (day % BREAK_EVERY() !== 0) day++;
    for (; day < 6 + 48 * 10 && h.liege !== null; day += BREAK_EVERY()) breakawaysDay(realm, day);
    expect(h.liege).toBeNull();
    expect(h.freeSince).toBe(day - BREAK_EVERY());
    expect(kingdomsOf(realm).births[id]).toBe("settlers");
    expect(exploreOf(realm).breakaways!.find((b) => b.site === id)?.head).toBe(head.id);
    expect(realm.news.some((n) => n.at === id && /broken away/.test(n.text))).toBe(true);
  });
});

describe("N64 step 6: the player as founder and ruler", () => {
  /** The start town breaks away, the player's band sits there, and it grows strong enough to be a kingdom. */
  function heldOut(seed: number) {
    const g = game(seed);
    const { realm, world, store } = g;
    const s = realm.settlements[g.town.site()]!;
    breakAway(realm, s, 10, seededRng(1));
    noteBirth(realm, s.id, "revolt");
    const w = warOf(realm, `s:${s.id}`);
    if (w) endWar(realm, w.war, 20, "defenders", "the town held");
    s.population = Math.max(s.population, NEEDS.population + 50);
    s.treasury = Math.max(s.treasury, NEEDS.treasury * 3);
    s.buildings.walls = Math.max(1, s.buildings.walls ?? 0);
    world.player.money = 100;
    const r = foundPlayerFaction({ realm, store }, world.player, { kind: "rebels", name: "The Free Band", creed: "no lord", seat: s.id }, 11);
    expect(r.ok).toBe(true);
    let day = 10 + HELD_OUT();
    while (day % 7 !== 0) day++;
    return { ...g, s, day };
  }

  it("the crown is offered to the player's band, not given to the head; with renown they take it and decree its laws", () => {
    const { town, world, realm, s, day } = heldOut(1);
    const before = standing(realm);
    newKingdomsDay(realm, day);
    expect(s.kingdom).toBeNull();
    expect(kingdomsOf(realm).offers?.[s.id]?.day).toBe(day);
    world.day = day;
    world.player.renown = 5;
    expect(crownRefusal(realm, world.player, s.id, day)).toMatch(/renown/);
    world.player.renown = 40;
    const view = societyView(town, []);
    expect(JSON.stringify(view)).toMatch(/Take the crown/);
    expect(societyAct(town, "takecrown").confirm).toMatch(/crown/);
    const r = societyAct(town, "confirm");
    expect(r.ok).toBe(true);
    const k = playerKingdom(realm)!;
    expect(k.capital).toBe(s.id);
    expect(s.kingdom).toBe(k.id);
    expect(standing(realm)).toBe(before + 1);
    expect(k.ruler).toBe(s.leader);
    expect(kingdomsOf(realm).player!.steward).toBe(s.leader);
    expect(world.player.society!.crown.k).toBe(k.id);
    expect(realm.news.some((n) => n.text.includes(`${world.player.name} takes the crown`))).toBe(true);
    // Born of a rising of common folk: no serfs.
    expect(k.laws.serfdom).toBe(false);
    // The court: a law decreed by the player is the law.
    const row = courtRows(realm, day).find((x) => x.key === "inheritance")!;
    const want = row.options[0]!.value;
    const d = societyAct(town, "decree", { key: "inheritance", value: want });
    expect(d.ok).toBe(true);
    expect(policyOf(realm, k.id, "inheritance", day)).toBe(want);
    expect(kingdomsOf(realm).player!.decrees).toBe(1);
    expect(JSON.stringify(societyView(town, []))).toMatch(/The court of/);
    expect(societyAct(town, "decree", { key: "inheritance", value: "nonsense" }).ok).toBe(false);
  });

  it("an offer left unanswered lapses, and the place's head is crowned instead", () => {
    const { realm, s, day } = heldOut(1);
    realm.figures[s.leader!]!.renown = NEEDS.renown + 10;
    newKingdomsDay(realm, day);
    expect(s.kingdom).toBeNull();
    let d = day + 7;
    for (; d <= day + OFFER_DAYS() + 7 && s.kingdom === null; d += 7) newKingdomsDay(realm, d);
    expect(s.kingdom).not.toBeNull();
    expect(realm.kingdoms[s.kingdom!]!.ruler).toBe(s.leader);
    expect(kingdomsOf(realm).player).toBeUndefined();
  });
});

describe("determinism", () => {
  it("the same seed gives the same player's sickness", () => {
    const run = () => {
      const { world, realm } = game(2);
      const o = seedOutbreak(realm, world.player.site!, "pox", world.day, { via: "a test" }, 2)!;
      o.share = 0.2;
      const out: string[] = [];
      for (let d = world.day + 1; d < world.day + 20; d++) out.push(...playerEpidemicDay(realm, world.player, d));
      return JSON.stringify({ out, hp: world.player.hp, ob: peekEpidemics(realm)!.outbreaks.length, at: outbreakAt(realm, world.player.site!)?.id });
    };
    expect(run()).toBe(run());
  });
});

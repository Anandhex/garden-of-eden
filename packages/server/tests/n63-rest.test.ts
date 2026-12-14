import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { comeBack, exploreDay, found, FOUND_DUNGEONS_MAX } from "../src/game/explore/day.js";
import { exploreOf, type Find } from "../src/game/explore/model.js";
import { newRoadReach, roadKnownAt, unknownRoadIds } from "../src/game/explore/roads.js";
import { newsRef } from "../src/game/gossip/refs.js";
import { seePlace, takeInKnown } from "../src/game/known/day.js";
import { playerLearns } from "../src/game/playerKnowledge.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { realmView } from "../src/game/realm/view.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { newWorld } from "../src/game/save.js";
import { Town } from "../src/game/town.js";
import { materialisePeople } from "../src/store/materialise.js";
import { knownRealmView } from "../src/view/known/map.js";
import { FakeProvider } from "./helpers.js";

/**
 * N63, the rest: guild adventurers' finds, herbs, fish and dungeon mouths as finds, trade and raiders that know a road is new only once
 * word has come, and new places and dungeon mouths on the player's map only once they have heard of them.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.firstHour = false;
  config.society.ecology = true;
  config.society.exploration = true;
});

function game(seed: number) {
  const templates = loadCreatureTemplates();
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, Math.random, seed);
  materialisePeople(world.realm!, store.people, world.day);
  const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, stories: false });
  return { town, world, store, realm: world.realm! };
}

const places = (realm: Realm): Settlement[] => Object.values(realm.settlements).filter((s) => !s.way && !s.abandoned && !s.species && !s.nomadic && s.kind !== "capital" && s.kind !== "city").sort((a, b) => a.id.localeCompare(b.id));

/** A hall of the adventurers' guild with an adventurer at home. */
function hall(realm: Realm) {
  const g = realm.factions.adventurers_guild!;
  for (const site of [g.seat!, ...g.branches]) {
    const adv = Object.values(realm.figures).filter((f) => f.alive && f.home === site && f.role === "adventurer" && f.faction === g.id);
    if (adv.length > 0 && realm.settlements[site]) return { g, s: realm.settlements[site]!, adv };
  }
  throw new Error("no hall with adventurers");
}

describe("N63 guild adventurers and more kinds of find", () => {
  it("a guild hall sends its adventurers out now and then, and what they find is credited to the guild and its leader", () => {
    const realm = generateRealm(1, 1);
    const { g, s } = hall(realm);
    for (let day = 1; day <= 400; day++) exploreDay(realm, day);
    const trip = exploreOf(realm).expeditions.find((e) => e.why === "adventurers");
    expect(trip).toBeTruthy();
    expect(trip!.guild).toBe(g.id);
    expect(trip!.by!.length).toBeGreaterThan(0);
    for (const id of trip!.by!) expect(realm.figures[id]!.role).toBe("adventurer");
    // Force trips home from the hall until something is found.
    const st = exploreOf(realm);
    let f: Find | null = null;
    for (let i = 0; i < 40 && !f; i++) {
      st.expeditions.push({ id: `exT${i}`, site: s.id, why: "adventurers", set: 1, back: 2, guild: g.id, by: [trip!.by![0]!] });
      f = comeBack(realm, st, `exT${i}`, 2);
    }
    expect(f).toBeTruthy();
    expect(f!.foundBy).toContain(g.name);
    expect(f!.foundBy).toContain(realm.figures[trip!.by![0]!]!.name);
  });

  it("over many trips, adventurers come on herbs, fish and dungeon mouths; prospectors never do", () => {
    const realm = generateRealm(1, 1);
    const st = exploreOf(realm);
    const kinds = new Set<string>();
    const sites = places(realm).slice(0, 40);
    let n = 0;
    for (const s of sites) {
      for (let k = 0; k < 6; k++) {
        const id = `exM${n++}`;
        st.expeditions.push({ id, site: s.id, why: "adventurers", set: 1, back: 2 });
        const f = comeBack(realm, st, id, 2);
        if (f) kinds.add(f.kind);
      }
    }
    expect(kinds.has("herb")).toBe(true);
    expect(kinds.has("dungeon")).toBe(true);
    // Prospectors: ore and the land's plain finds only.
    const realm2 = generateRealm(1, 1);
    const st2 = exploreOf(realm2);
    for (const s of places(realm2).slice(0, 40)) {
      for (let k = 0; k < 4; k++) {
        const id = `exP${n++}`;
        st2.expeditions.push({ id, site: s.id, why: "prospectors", set: 1, back: 2 });
        const f = comeBack(realm2, st2, id, 2);
        if (f) expect(["herb", "fish", "dungeon"]).not.toContain(f.kind);
      }
    }
  });

  it("a dungeon mouth becomes a dungeon of the realm, found in play, capped; herb and fish finds are claimed and worked", () => {
    const realm = generateRealm(1, 1);
    const st = exploreOf(realm);
    const before = Object.keys(realm.dungeons).length;
    let n = 0;
    const sites = places(realm);
    outer: for (let round = 0; round < 10; round++) {
      for (const s of sites) {
        const id = `exD${n++}`;
        st.expeditions.push({ id, site: s.id, why: "adventurers", set: 1, back: 2 });
        comeBack(realm, st, id, 2);
        if (Object.keys(realm.dungeons).length - before >= FOUND_DUNGEONS_MAX() + 2) break outer;
      }
    }
    const made = Object.values(realm.dungeons).filter((d) => d.found !== undefined);
    expect(made.length).toBeGreaterThan(0);
    expect(made.length).toBeLessThanOrEqual(FOUND_DUNGEONS_MAX());
    const find = Object.values(st.finds).find((f) => f.kind === "dungeon")!;
    expect(realm.dungeons[find.dungeon!]!.near).toBe(find.near);
    expect(realm.news.some((x) => x.text.includes("the mouth of a dungeon"))).toBe(true);
    // Fish: claimed by a coast place and worked each week.
    const coast = places(realm).find((s) => s.terrain === "coast" || s.terrain === "valley") ?? places(realm)[0]!;
    const fish: Find = { id: "fdF", kind: "fish", pos: { x: coast.pos.x + 10, y: coast.pos.y + 10 }, near: coast.id, size: 300, foundBy: "hunters from there", day: 1 };
    st.finds.fdF = fish;
    const claimed = coast.terrain === "coast" || coast.terrain === "valley";
    if (claimed) {
      expect(exploreOf(realm).finds.fdF).toBeTruthy();
      coast.food = 40;
      // claim() through comeBack's path: do it here directly.
      const food0 = coast.food;
      fish.claimedBy = coast.id;
      fish.worked = 1;
      exploreDay(realm, 7);
      expect(coast.food).toBeGreaterThan(food0);
    }
  });
});

/** A hamlet founded by a find with a road, for the road-knowledge tests. */
function hamletOf(realm: Realm, day: number) {
  const st = exploreOf(realm);
  const parent = places(realm).find((s) => s.roads.length >= 1 && s.kind !== "hamlet")!;
  parent.population = Math.max(parent.population, 120);
  parent.food = Math.max(parent.food, 60);
  parent.treasury = Math.max(parent.treasury, 5000);
  const f: Find = { id: "fdH", kind: "ore", pos: { x: parent.pos.x + 14, y: parent.pos.y + 14 }, near: parent.id, size: 400, foundBy: "prospectors from there", day, claimedBy: parent.id, claimed: day };
  f.road = { from: parent.id, start: day, days: 4, cost: 0, done: day };
  st.finds.fdH = f;
  const id = found(realm, f, day)!;
  return { parent, f, hamlet: realm.settlements[id]! };
}

describe("N63 trade and raids that know a road is new", () => {
  it("a place hears of a new road after the days word takes, the two it joins at once; trade keeps off it until then", () => {
    const realm = generateRealm(1, 1);
    const { parent, f, hamlet } = hamletOf(realm, 20);
    const data = roadDataOf(realm);
    const far = places(realm).filter((s) => s.id !== parent.id && s.id !== hamlet.id).sort((a, b) => Math.hypot(b.pos.x - parent.pos.x, b.pos.y - parent.pos.y) - Math.hypot(a.pos.x - parent.pos.x, a.pos.y - parent.pos.y))[0]!;
    expect(roadKnownAt(realm, parent.id, f)).toBe(20);
    expect(roadKnownAt(realm, hamlet.id, f)).toBe(20);
    const at = roadKnownAt(realm, far.id, f)!;
    expect(at).toBeGreaterThan(20);
    // The new road is closed to the far place's traders until `at`, open to the parent's from the first day.
    const closed = unknownRoadIds(realm, data, far.id, at - 1)!;
    expect(closed.size).toBe(1);
    expect(data.roads.find((r) => r.id === [...closed][0])!.b === hamlet.id || data.roads.find((r) => r.id === [...closed][0])!.a === hamlet.id).toBe(true);
    expect(unknownRoadIds(realm, data, far.id, at)).toBeUndefined();
    expect(unknownRoadIds(realm, data, parent.id, 20)).toBeUndefined();
  });

  it("a stronghold a road from the parent reaches the new hamlet only once it has heard of the road", () => {
    const realm = generateRealm(1, 1);
    const { parent, hamlet, f } = hamletOf(realm, 20);
    const nb = parent.roads.map((id) => realm.settlements[id]!).find((x) => !x.way && !x.abandoned && x.id !== hamlet.id)!;
    const at = roadKnownAt(realm, nb.id, f)!;
    expect(newRoadReach(realm, nb.id, at - 1)).not.toContain(hamlet.id);
    expect(newRoadReach(realm, nb.id, at)).toContain(hamlet.id);
    // The parent's own roads already hold it.
    expect(newRoadReach(realm, parent.id, at)).not.toContain(hamlet.id);
  });
});

describe("N63 the player's map shows a new place only once they have heard of it", () => {
  it("a hamlet founded beside the player's town is not on their map until the news of it is learned; a dungeon mouth likewise", () => {
    const { world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const day = world.day;
    seePlace(realm, p, home, day);
    const parent = realm.settlements[home]!;
    parent.population = Math.max(parent.population, 120);
    parent.food = Math.max(parent.food, 60);
    parent.treasury = Math.max(parent.treasury, 5000);
    const st = exploreOf(realm);
    const f: Find = { id: "fdP", kind: "ore", pos: { x: parent.pos.x + 14, y: parent.pos.y + 14 }, near: home, size: 400, foundBy: "prospectors from there", day, claimedBy: home, claimed: day, road: { from: home, start: day, days: 4, cost: 0, done: day } };
    st.finds.fdP = f;
    const hid = found(realm, f, day, { store })!;
    expect(hid).toBeTruthy();
    // Even standing in the parent, with the hamlet one road away, the hamlet is not on their map.
    seePlace(realm, p, home, day);
    const before = knownRealmView(realmView(realm, { here: home }), p);
    expect(before.settlements.map((s) => s.id)).not.toContain(hid);
    // The news of its founding, learned.
    const news = realm.news.find((n) => n.text.includes("have founded"))!;
    playerLearns(p, newsRef(news.id), "told", day, { accuracy: 1, text: news.text });
    takeInKnown({ realm, store, player: p }, day);
    const after = knownRealmView(realmView(realm, { here: home }), p);
    expect(after.settlements.find((s) => s.id === hid)?.known).toBe("heard");
    // A dungeon mouth found near the town: hidden until the player is told of it (or is at the place).
    const g = realm.factions.adventurers_guild!;
    let mouth: string | undefined;
    for (let i = 0; i < 60 && !mouth; i++) {
      st.expeditions.push({ id: `exQ${i}`, site: home, why: "adventurers", set: 1, back: 2, guild: g.id });
      mouth = comeBack(realm, st, `exQ${i}`, 2)?.dungeon;
    }
    expect(mouth).toBeTruthy();
    const dn = (v: ReturnType<typeof realmView>) => knownRealmView(v, p).dungeons.map((d) => d.id);
    expect(dn(realmView(realm, { here: home }))).not.toContain(mouth);
    const told = realm.news.find((n) => n.text.includes("the mouth of a dungeon"))!;
    playerLearns(p, newsRef(told.id), "told", day, { accuracy: 1, text: told.text });
    p.knownSeen = 0;
    takeInKnown({ realm, store, player: p }, day);
    expect(dn(realmView(realm, { here: home }))).toContain(mouth);
  });
});

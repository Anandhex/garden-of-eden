import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { newsRef } from "../src/game/gossip/refs.js";
import { seePlace, takeInKnown } from "../src/game/known/day.js";
import { playerLearns } from "../src/game/playerKnowledge.js";
import { realmNews } from "../src/game/realm/log.js";
import { realmView } from "../src/game/realm/view.js";
import { newWorld } from "../src/game/save.js";
import { knownView } from "../src/game/society/playerWorld.js";
import { Town } from "../src/game/town.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { knownRealmView } from "../src/view/known/map.js";
import { playerNews, playerPeople, playerPlaces } from "../src/view/known/pages.js";
import { FakeProvider } from "./helpers.js";

/**
 * N65: the player's view. Every page is built from what the player knows: the journal lists the rumours heard with who told them and how
 * sure; the map shows a far city only once someone has told them of it; a person's page shows a stale place until news of where they went
 * arrives; a place's page shows it as last seen, dated, after it has changed. Nothing in view/known/ imports the admin.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.peopleLazy = "";
  config.firstHour = false;
});

function game(seed: number) {
  const templates = loadCreatureTemplates();
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, Math.random, seed);
  materialisePeople(world.realm!, store.people, world.day);
  const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, stories: false });
  return { town, world, store, realm: world.realm! };
}

describe("N65 step 1: the read model never reads the admin", () => {
  it("nothing in view/known/ imports admin code", () => {
    const dir = join(__dirname, "../src/view/known");
    for (const f of readdirSync(dir)) expect(readFileSync(join(dir, f), "utf8"), f).not.toMatch(/from "\.\.\/\.\.\/admin\//);
  });
});

describe("N65 steps 2–4: the journal, people and the map", () => {
  it("the journal lists rumours heard with who told them; the map shows a far city only once told of it; a person's page stays stale until news arrives", () => {
    const { world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const day = world.day;
    seePlace(realm, p, home, day);
    const near = new Set([home, ...realm.settlements[home]!.roads]);
    const far = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way && !near.has(s.id) && s.kind === "city").sort((a, b) => a.id.localeCompare(b.id))[0]!;
    // The map: home and the next places, not the far city.
    const before = knownRealmView(realmView(realm, { here: home }), p);
    expect(before.settlements.map((s) => s.id)).toContain(home);
    expect(before.settlements.map((s) => s.id)).not.toContain(far.id);
    // A neighbour tells the player of something at the far city, about its head.
    const teller = (store.people.loadSite(home, "full") as PersonRow[]).find((r) => r.death === null && r.job !== "child")!;
    const head = realm.figures[far.leader!]!;
    realmNews(realm, day, far.id, "succession", `${head.name} holds court in ${far.name}.`, 5, [head.name, far.name], { people: [head.id] });
    const n = realm.news.at(-1)!;
    playerLearns(p, newsRef(n.id), "told", day, { from: teller.id, accuracy: 0.8, text: n.text });
    takeInKnown({ realm, store, player: p }, day);
    // The journal: the rumour, who told it, how sure.
    const news = playerNews(realm, store, p, day);
    expect(news.rows[0]!.text).toContain(n.text);
    expect(news.rows[0]!.text).toContain(`from ${teller.name}`);
    expect(news.rows[0]!.text).toContain("fairly sure");
    // The map: now the far city is there, as heard of, with nothing known of it.
    const after = knownRealmView(realmView(realm, { here: home }), p);
    const dot = after.settlements.find((s) => s.id === far.id)!;
    expect(dot.known).toBe("heard");
    expect(dot.population).toBe(0);
    expect(dot.leader).toBeNull();
    // The head's page: last known at the far city.
    expect(playerPeople(realm, p, day).rows.find((r) => r.text.includes(head.name))!.text).toContain(`last known at ${far.name}`);
    // The head moves away in truth: the page doesn't know.
    const other = Object.values(realm.settlements).find((s) => !s.abandoned && s.id !== far.id && s.id !== home)!;
    head.home = other.id;
    takeInKnown({ realm, store, player: p }, day + 1);
    expect(playerPeople(realm, p, day + 1).rows.find((r) => r.text.includes(head.name))!.text).toContain(`last known at ${far.name}`);
    // Until word of where they went arrives.
    realmNews(realm, day + 2, other.id, "court", `${head.name} has come to ${other.name}.`, 4, [head.name, other.name], { people: [head.id] });
    playerLearns(p, newsRef(realm.news.at(-1)!.id), "told", day + 2, { from: teller.id, accuracy: 0.9 });
    takeInKnown({ realm, store, player: p }, day + 2);
    expect(playerPeople(realm, p, day + 2).rows.find((r) => r.text.includes(head.name))!.text).toContain(`last known at ${other.name}`);
  });
});

describe("N65 step 5: places as last seen", () => {
  it("a place's page shows it as the player saw it, dated, after it has changed; the snapshot carries the journal", () => {
    const { town, world, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const s = realm.settlements[home]!;
    s.prosperity = 80;
    seePlace(realm, p, home, 3);
    s.prosperity = 10;
    p.site = s.roads[0]!;
    const page = playerPlaces(realm, p, 9);
    const line = page.rows.find((r) => r.text.startsWith(s.name))!.text;
    expect(line).toContain("as you saw it day 3");
    expect(line).toContain("thriving");
    p.site = home;
    const v = knownView(town, [])!;
    expect(v.journal.map((x) => x.title)).toEqual(expect.arrayContaining(["News you've heard", "People you know", "Places you know"]));
  });
});

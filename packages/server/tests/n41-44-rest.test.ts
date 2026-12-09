import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { seededRng } from "../src/game/dice.js";
import { pastOf, pastsDay, pastsOf, pastWords } from "../src/game/items/pasts.js";
import { hostTournament, leisureOf, TOURNEY } from "../src/game/leisure/events.js";
import { retinueOf } from "../src/game/leisure/retinue.js";
import { claimJobs, formParties, poachJobs, postRealmJobs } from "../src/game/market/day.js";
import { claim, post } from "../src/game/market/jobs.js";
import { addTrust, refuses, trustOf } from "../src/game/market/trust.js";
import { ambushCompanion } from "../src/game/nemesis/day.js";
import { nemesesOf } from "../src/game/nemesis/model.js";
import { pinnedSites, setPins } from "../src/game/people/pins.js";
import { advanceWorld } from "../src/game/people/world.js";
import { makeFigure } from "../src/game/realm/figures.js";
import { generateRealm } from "../src/game/realm/generate.js";
import type { Figure, Realm } from "../src/game/realm/types.js";
import { newWorld } from "../src/game/save.js";
import { Town } from "../src/game/town.js";
import { materialisePeople } from "../src/store/materialise.js";
import { FakeProvider, pickTestPlaces } from "./helpers.js";

/**
 * The leftovers of N41 (heralds, squires), N42 (poached jobs, givers' trust lists), N43 (pasts of dungeons and ruins), N44 (a nemesis
 * ambushing companions) and N17 (a pinned person's place worked out in full). Found by role, never by name.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.peopleLazy = "";
  config.market = true;
  config.leisure = true;
  config.firstHour = false;
  config.nemesis = true;
});

function slice(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  return { realm, store, ...pickTestPlaces(realm) };
}

const adventurer = (realm: Realm, home: string, tier: string, over: Partial<Figure> = {}): Figure => Object.assign(makeFigure(realm, seededRng(realm.next + 7), { role: "adventurer", home, tier: tier as never, age: 28 }, realm.day), over);

function clearAdventurers(realm: Realm): void {
  for (const f of Object.values(realm.figures)) if (f.role === "adventurer" || f.role === "hunter") f.home = null;
}

describe("N43: pasts of dungeons and ruins", () => {
  it("every dungeon gets one, the same on a replay, tied to the realm's own wars where there are some", () => {
    const a = slice(1).realm;
    const b = slice(1).realm;
    pastsDay(a, 10);
    pastsDay(b, 10);
    const ids = Object.keys(a.dungeons);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(pastsOf(a)[`dungeon:${id}`]).toBeDefined();
    expect(pastsOf(a)).toEqual(pastsOf(b));
    const p = pastsOf(a)[`dungeon:${ids[0]}`]!;
    expect(pastWords(a, p, 10).join(" ")).toMatch(/Built by .* It came to its end/);
    expect(p.hoard?.worth).toBe(a.dungeons[ids[0]!]!.treasure);
  });

  it("a fallen place's ruin has a past from the realm's record, kept once made", () => {
    const { realm } = slice(2);
    const s = Object.values(realm.settlements).find((x) => !x.abandoned && x.kind === "hamlet")!;
    expect(pastOf(realm, `ruin:${s.id}`, 20)).toBeNull();
    s.abandoned = true;
    s.ruinSince = 15;
    realmNewsFor(realm, s.id, 15);
    const p = pastOf(realm, `ruin:${s.id}`, 20)!;
    expect(p.fell).toContain("burned");
    expect(p.fellAt).toBe(15);
    expect(pastOf(realm, `ruin:${s.id}`, 400)).toBe(p);
  });
});

function realmNewsFor(realm: Realm, at: string, day: number): void {
  realm.news.push({ id: "n-test", day, text: `${at} burned and its people fled`, at, kind: "retaken", importance: 5 } as never);
}

describe("N42: givers' trust lists and poached jobs", () => {
  it("a giver who found a party bad refuses it, and a good one is liked", () => {
    const { realm, store, start } = slice(1);
    clearAdventurers(realm);
    const lead = adventurer(realm, start, "B", { bravery: 0.6, greed: 0.7 });
    adventurer(realm, start, "B");
    const pack = Object.values(realm.packs).find((p) => p.count >= 2)!;
    pack.tier = "F";
    pack.near = start;
    post(store, { id: "cull:trust", site: start, kind: "cull", giver: `s:${start}`, title: "Cull the beasts", target: pack.id, tier: "F", reward: 400, day: 1 });
    addTrust(realm, `s:${start}`, lead.id, -2);
    expect(refuses(realm, `s:${start}`, lead.id)).toBe(true);
    formParties(realm, store, 1);
    for (let d = 1; d < 25; d++) claimJobs(realm, store, d);
    expect(store.jobs.job("cull:trust")!.status).toBe("open");
    addTrust(realm, `s:${start}`, lead.id, 4);
    expect(trustOf(realm, `s:${start}`, lead.id)).toBe(2);
    for (let d = 25; d < 60 && store.jobs.job("cull:trust")!.status === "open"; d++) claimJobs(realm, store, d);
    expect(store.jobs.job("cull:trust")!.status).toBe("held");
  });

  it("a party takes a job the player held and had not got to", () => {
    const { realm, store, start } = slice(1);
    clearAdventurers(realm);
    for (let i = 0; i < 3; i++) adventurer(realm, start, "B", { bravery: 0.6, greed: 0.7 });
    const pack = Object.values(realm.packs).find((p) => p.count >= 2)!;
    pack.tier = "F";
    pack.near = start;
    post(store, { id: "cull:mine", site: start, kind: "cull", title: "Cull the beasts", target: pack.id, tier: "F", reward: 600, day: 1 });
    expect(claim(store, "cull:mine", "player", 1)).toBe(true);
    formParties(realm, store, 1);
    let taken = false;
    for (let d = 2; d < 120 && !taken; d++) {
      poachJobs(realm, store, d);
      taken = store.jobs.job("cull:mine")!.holder?.startsWith("party") ?? false;
    }
    expect(taken).toBe(true);
    expect(realm.market!.poached.at(-1).job).toBe("cull:mine");
    expect(store.recentEvents({ limit: 20 }).some((e) => e.kind === "job-poached")).toBe(true);
  });
});

describe("N41: heralds and squires", () => {
  it("a lord's tournament is cried by a herald of the town, and knights who ride have squires from their own places (real people)", () => {
    let seen = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { realm, store, liege } = slice(seed);
      realm.settlements[liege]!.treasury = Math.max(realm.settlements[liege]!.treasury, TOURNEY.prize * 4);
      const ev = hostTournament(realm, store, liege, 1);
      if (!ev || !ev.squires || Object.keys(ev.squires).length === 0) continue;
      for (const [k, s] of Object.entries(ev.squires)) {
        const kr = store.people.get(k)!;
        const sr = store.people.get(s)!;
        expect(sr.site).toBe(kr.site);
        expect(sr.death).toBeNull();
      }
      if (ev.herald) {
        expect(store.people.get(ev.herald.id)!.site).toBe(liege);
        expect(realm.news.find((n) => n.kind === "tournament")!.text).toContain(ev.herald.name);
        expect(retinueOf(leisureOf(realm)).heralds[liege]!.id).toBe(ev.herald.id);
      }
      const live = new Set(Object.values(realm.settlements).filter((s) => s.kingdom === realm.settlements[liege]!.kingdom && !s.abandoned).map((s) => s.id));
      advanceWorld(realm, store, ev.day, { live });
      const res = leisureOf(realm).log.find((r) => r.id === ev.id)!;
      expect(res).toBeDefined();
      expect(res.squires?.length ?? 0).toBeGreaterThan(0);
      seen = true;
      break;
    }
    expect(seen).toBe(true);
  });
});

describe("N44: ambushing a companion", () => {
  it("a risen nemesis's men beat a hired companion, once a season, and never kill them", () => {
    const store = new WorldStore(":memory:");
    const templates = loadCreatureTemplates();
    const world = newWorld({}, templates, Math.random, 1);
    materialisePeople(world.realm!, store.people, 1);
    const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, stories: false });
    const realm = world.realm!;
    const foe = makeFigure(realm, seededRng(5), { role: "bandit", home: null, tier: "E", age: 25 }, 1);
    const n = { who: foe.id, name: foe.name, since: 1, cause: "x", stage: "striking" as const, step: "strike" as const, knows: { weapons: {}, skills: {}, ranged: 0, companions: 1, sneaks: 0 } as never, prepared: [], men: [], rank: "a captain of sellswords", titles: [], scars: [], struck: [] };
    nemesesOf(realm).list.push(n);
    const comp = Object.values(town.agents)[0]!;
    comp.state.companion = { hiredDay: 1, wage: 1, loyalty: 60, unpaidDays: 0, lastPaidDay: 1 };
    const hp = comp.state.hp;
    const line = ambushCompanion(town, n, 10);
    expect(line).toContain(comp.persona.name);
    expect(comp.state.hp).toBeLessThan(hp);
    expect(comp.state.hp).toBeGreaterThanOrEqual(1);
    expect(comp.state.companion!.loyalty).toBe(48);
    expect(ambushCompanion(town, n, 11)).toBeNull();
    town.close();
  });
});

describe("N17: a pinned person's place is worked out in full", () => {
  it("a pinned townsperson's place, lazy or not, is worked out each day", () => {
    const { realm, store, start } = slice(1);
    const who = (store.people.loadSite(start) as Array<{ id: string }>)[0]!;
    setPins([`town:${who.id}`, "nonsense"]);
    expect([...pinnedSites(realm, store)]).toEqual([start]);
    setPins([]);
    expect(pinnedSites(realm, store).size).toBe(0);
  });
});

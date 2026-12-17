/**
 * N26F step 0b: nobody made up (plans README section 21). Every raider, ambusher, lookout, deserter and outlaw met on a
 * map or on the road is a realm figure or a row of the `people` table, by name. A spawn rule for a person kind that names
 * nobody spawns nobody, and a guard (`madeUpPeople`, the `nobody-made-up` bound) checks every map.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { seededRng } from "../src/game/dice.js";
import { applyArrivals, sendArrival } from "../src/game/realm/arrivals.js";
import { rulesFor } from "../src/game/realm/spawnrules.js";
import { desertersNear, gangFoe } from "../src/game/realm/travel.js";
import type { Realm } from "../src/game/realm/types.js";
import { gangMembers, pickFighters } from "../src/game/realm/who.js";
import { madeUpPeople, nobodyMadeUpBound } from "../src/game/road/bounds.js";
import { newWorld } from "../src/game/save.js";
import { applySpawnRules, isPersonKind, type SpawnRule } from "../src/game/spawning.js";
import { Town } from "../src/game/town.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { always, FakeProvider } from "./helpers.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { liveSites } from "../src/game/people/live.js";
import { advanceWorld } from "../src/game/people/world.js";
import { handsFrom, withCrowd } from "../src/game/realm/crowd.js";
import { fire } from "../src/game/disaster/day.js";
import { fightersOf } from "../src/game/disaster/fire.js";
import { disastersOf } from "../src/game/disaster/model.js";
import { hireGuards, privateGuardsOf, PRIVATE_GUARDS } from "../src/game/unrest/memory.js";
import { fight, GANG_BODY, gangSide, settlementSide, withLivePlaces } from "../src/game/realm/military.js";
import { figurePower } from "../src/game/realm/figures.js";
import { successionDay } from "../src/game/realm/politics.js";
import { crownAlpha } from "../src/game/realm/wilds.js";
import { syncBeasts } from "../src/game/realm/beasts.js";
import { worldHash } from "../src/game/hash.js";
import { longOnly } from "./long.js";

vi.setConfig({ testTimeout: 120_000 });
beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.summaries = false;
  config.realm = true;
  config.realmSeed = undefined;
});

const templates = loadCreatureTemplates();
const personKinds = new Set(Object.values(templates).filter(isPersonKind).map((t) => t.id));

/** A town with the people table, every place's people made. */
const peopleTown = (seed = 1): Town => {
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, always(0.5), seed);
  materialisePeople(world.realm!, store.people, world.day);
  return new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store });
};

/** A gang with at least `n` members about, anywhere. */
const gangWith = (realm: Realm, n: number) => Object.values(realm.factions).find((f) => f.kind === "gang" && f.dissolved === undefined && gangMembers(realm, f.id).length >= n);

/** Night on the place's map, so raiders' rules are due. */
function atNight(town: Town): void {
  town.world.hour = 22;
  town.world.minute = 0;
}

const madeUp = (town: Town) => madeUpPeople(town.world.realm!, town.world.sites ?? {}, personKinds, town.store?.people);

describe("N26F step 0b: nobody made up", () => {
  it("a spawn rule for a person kind with nobody named spawns nobody; one with people spawns exactly them", () => {
    const creatures = {};
    const world = { day: 1, hour: 12, recentEvents: [], player: { quests: { active: [] } } } as never;
    const nameless: SpawnRule = { id: "x", creature: "bandit", count: 3 };
    applySpawnRules([nameless], templates, creatures, {}, world, seededRng(1));
    expect(Object.keys(creatures)).toHaveLength(0);
    const named: SpawnRule = { id: "y", creature: "bandit", count: 9, who: [{ name: "Hob Tanner", figure: "hob" }, { name: "Ada Reed", person: "p1" }] };
    applySpawnRules([named], templates, creatures, {}, world, seededRng(1));
    const made = Object.values(creatures) as Array<{ name: string; figure?: string; person?: string }>;
    expect(made.map((c) => c.name).sort()).toEqual(["Ada Reed", "Hob Tanner"]);
    expect(made.find((c) => c.name === "Hob Tanner")!.figure).toBe("hob");
    expect(made.find((c) => c.name === "Ada Reed")!.person).toBe("p1");
    // Beasts aren't people: a wolf rule needs no names.
    applySpawnRules([{ id: "w", creature: "wolf", count: 2 }], templates, creatures, {}, world, seededRng(1));
    expect(Object.values(creatures).filter((c) => (c as { template: string }).template === "wolf")).toHaveLength(2);
  });

  it("a raid on the start town brings named members of the raiding gang", () => {
    const town = peopleTown(1);
    const realm = town.world.realm!;
    const site = town.site();
    const gang = gangWith(realm, 2)!;
    expect(gang).toBeDefined();
    const ids = gangMembers(realm, gang.id).map((f) => f.id);
    sendArrival(realm, site, { day: town.world.day, kind: "raid", count: 3, by: gang.name, who: ids });
    atNight(town);
    const lines = applyArrivals(realm, town.world, site, [], Object.keys(templates));
    expect(lines.join(" ")).toContain(realm.figures[ids[0]!]!.name);
    town.respawn();
    const raiders = Object.values(town.creaturesHere()).filter((c) => c.template === "bandit" && !c.packId);
    expect(raiders.length).toBeGreaterThan(0);
    for (const c of raiders) {
      expect(ids).toContain(c.figure);
      expect(c.name).toBe(realm.figures[c.figure!]!.name);
    }
    expect(madeUp(town)).toEqual([]);
  });

  it("raiders from a settlement are its own people, rows of the table", () => {
    const town = peopleTown(1);
    const realm = town.world.realm!;
    const site = town.site();
    const from = realm.settlements[site]!.roads.find((id) => realm.settlements[id] && !realm.settlements[id]!.way)!;
    sendArrival(realm, site, { day: town.world.day, kind: "raid", count: 4, by: realm.settlements[from]!.name, from });
    atNight(town);
    applyArrivals(realm, town.world, site, [], Object.keys(templates), (f, n, k) => pickFighters(town.store!.people, f, n, town.world.day, k));
    town.respawn();
    const raiders = Object.values(town.creaturesHere()).filter((c) => c.template === "bandit" && c.person);
    expect(raiders.length).toBe(4);
    for (const c of raiders) {
      const row = town.store!.people.get(c.person!) as PersonRow;
      expect(row.site).toBe(from);
      expect(row.name).toBe(c.name);
      expect(row.death).toBeNull();
    }
    expect(madeUp(town)).toEqual([]);
  });

  it("refugees at the gate aren't made up: nobody is spawned for them", () => {
    const town = peopleTown(1);
    const realm = town.world.realm!;
    const site = town.site();
    sendArrival(realm, site, { day: town.world.day, kind: "refugees", count: 4, by: "Somewhere" });
    const lines = applyArrivals(realm, town.world, site, [], Object.keys(templates));
    expect(lines.join(" ")).toMatch(/come up the road/);
    town.respawn();
    expect(Object.values(town.creaturesHere()).filter((c) => c.template === "villager")).toHaveLength(0);
  });

  it("a gang's night lookout is one of its members, by name", () => {
    const town = peopleTown(1);
    const realm = town.world.realm!;
    const gang = gangWith(realm, 3)!;
    gang.seat ??= town.site();
    const rules = rulesFor(realm, gang.seat);
    const lookout = rules.find((r) => r.id === `gen_lookout_${gang.id}`)!;
    expect(lookout.who).toHaveLength(1);
    expect(gang.members).toContain(lookout.who![0]!.figure);
  });

  it("a revenge ambush is led by the person who wants revenge, with real helpers", () => {
    const town = peopleTown(1);
    const store = town.store!;
    // A grown townsperson of the start town with kin at home.
    const rows = store.people.loadSite(town.site(), "full") as PersonRow[];
    const grown = rows.filter((r) => r.death === null && !r.away && r.persona === null && (town.world.day - r.born_day) / config.daysPerYear >= 25);
    const avenger = grown[0]!;
    // Families form as people live (N25); on day 1 nobody is wed yet, so wed them to a neighbour.
    store.people.update(avenger.id, { spouse: grown[1]!.id });
    store.people.update(grown[1]!.id, { spouse: avenger.id });
    // Make them a talker (their persona id is their row id, as for every townsperson who talks).
    (town.personas as Record<string, unknown>)[avenger.id] ??= { id: avenger.id, name: avenger.name };
    const party = town.revengeParty(avenger.id);
    expect(party.length).toBeGreaterThan(1);
    expect(party[0]).toMatchObject({ name: avenger.name, person: avenger.id });
    expect(party[1]).toMatchObject({ name: grown[1]!.name, person: grown[1]!.id });
    for (const w of party.slice(1)) {
      if (w.person) expect(store.people.get(w.person)!.death).toBeNull();
      if (w.figure) expect(town.world.realm!.figures[w.figure]!.alive).toBe(true);
    }
  });

  it("a gang met on the road is its members, by name, and deserters are soldiers of the enemy or nobody", () => {
    const town = peopleTown(1);
    const realm = town.world.realm!;
    const gang = gangWith(realm, 2)!;
    const foe = gangFoe(realm, gang, seededRng(3))!;
    expect(foe.who!.length).toBeGreaterThanOrEqual(2);
    for (const id of foe.who!) expect(gang.members).toContain(id);
    // With nobody about, no gang is met.
    for (const id of gang.members) realm.figures[id]!.alive = false;
    expect(gangFoe(realm, gang, seededRng(3))).toBeNull();
    // Deserters: only where a war is on, and only real soldiers of the other side.
    const s = realm.settlements[town.site()]!;
    const d = desertersNear(realm, s, 1, seededRng(1));
    if (d) for (const id of d.who!) expect(["guard", "captain"]).toContain(realm.figures[id]!.role);
    // Not at war: nobody deserts.
    realm.wars = [];
    expect(desertersNear(realm, s, 1, seededRng(1))).toBeNull();
  });

  it("three days of play, raids and all, leave nobody made up on any map", () => {
    const town = peopleTown(2);
    const realm = town.world.realm!;
    const gang = gangWith(realm, 2);
    if (gang) sendArrival(realm, town.site(), { day: town.world.day, kind: "raid", count: 3, by: gang.name, who: gang.members });
    for (let i = 0; i < 6; i++) town.passHours(12);
    const b = nobodyMadeUpBound(realm, town.world.sites ?? {}, personKinds, town.store?.people);
    expect(b.detail).toBe("everyone on the maps is someone");
    expect(b.ok).toBe(true);
  });
});

/**
 * Every NPC has an id and is tracked (user rule, 2026-12-01): the realm's own numbers name nobody new. A gang fights with its named
 * members only; whoever "steps out of the crowd" (a hero of a fight, a gang's followers, an heir, a captain, a priest) is one of the
 * place's own townsfolk, raised by row (realm/crowd.ts); a pack's named beast is one of its beast rows.
 */
describe("Every NPC tracked: the realm's day makes nobody up", () => {
  const rowWorld = (seed = 1) => {
    const realm = generateRealm(seed, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    return { realm, store, live: liveSites(realm, undefined, "all") };
  };

  it("a gang fights with its members by name and has no nameless men", () => {
    const { realm } = rowWorld(1);
    for (const g of Object.values(realm.factions).filter((f) => f.kind === "gang")) {
      const side = gangSide(realm, g.id);
      expect(side.men).toBe(0);
      const members = g.members.map((m) => realm.figures[m]!).filter((f) => f && f.alive && !f.talks);
      expect(side.fighters.map((f) => f.id).sort()).toEqual(members.map((f) => f.id).sort());
      expect(side.strength).toBeCloseTo(members.reduce((a, f) => a + GANG_BODY() + figurePower(f), 0), 6);
    }
  });

  it("the hero of a fight in a place whose people are rows is one of its townsfolk, both links kept", () => {
    const { realm, store, live } = rowWorld(1);
    const [a, d] = Object.values(realm.settlements).filter((s) => s.population > 100 && !s.abandoned).sort((x, y) => x.id.localeCompare(y.id));
    const before = Object.keys(realm.figures).length;
    // Low dice: the attackers win and someone of theirs makes a name.
    const r = withCrowd(realm, store, live, 2, () => withLivePlaces(live, () => fight(realm, settlementSide(realm, a!, { defending: false }), settlementSide(realm, d!), 2, () => 0.1, "the test fight")));
    expect(r.hero).not.toBeNull();
    const row = store.people.get(r.hero!.person!);
    expect(row?.figure).toBe(r.hero!.id);
    expect(row?.site).toBe(r.attackerWon ? a!.id : d!.id);
    expect(r.hero!.name).toBe(row!.name);
    expect(Object.keys(realm.figures).length).toBe(before + 1);
    // Without the rows (no database), a figure with an id of its own stands for one of them, as before.
    const bare = generateRealm(1, 1);
    const [a2, d2] = Object.values(bare.settlements).filter((s) => s.population > 100 && !s.abandoned).sort((x, y) => x.id.localeCompare(y.id));
    const r2 = fight(bare, settlementSide(bare, a2!, { defending: false }), settlementSide(bare, d2!), 2, () => 0.1, "the test fight");
    expect(r2.hero?.id).toMatch(/^fig-/);
  });

  it("a place with no head raises one of its own people to it; a lost priest's church takes one of its seat's", () => {
    const { realm, store, live } = rowWorld(1);
    const s = Object.values(realm.settlements).find((x) => x.kind === "village" && !x.abandoned)!;
    // Everyone of note there is gone: the seat must come from its townsfolk.
    for (const f of Object.values(realm.figures)) if (f.home === s.id) f.alive = false;
    s.leader = null;
    withCrowd(realm, store, live, 2, () => successionDay(realm, 2, seededRng(2)));
    const head = realm.figures[s.leader!]!;
    expect(head.person).toBeDefined();
    expect(store.people.get(head.person!)!.site).toBe(s.id);
    expect(store.people.get(head.person!)!.figure).toBe(head.id);
  });

  it("a pack's new leader is one of its beasts, by row", () => {
    const { realm, store, live } = rowWorld(1);
    syncBeasts(realm, store.beasts, 1);
    const p = Object.values(realm.packs).find((x) => x.count >= 3)!;
    p.alpha = null;
    const alpha = withCrowd(realm, store, live, 2, () => crownAlpha(realm, p, 2, seededRng(3), "testing"))!;
    expect(alpha.rose).toMatch(/^beast:/);
    const row = store.beasts.get(alpha.rose!.slice("beast:".length));
    expect(row?.figure).toBe(alpha.id);
    expect(row?.pack).toBe(p.id);
  });

  longOnly(it)("two weeks of a realm whose people are all rows: no figure steps out of a crowd with no row, and a replay is the same", () => {
    const a = rowWorld(3);
    const b = rowWorld(3);
    advanceWorld(a.realm, a.store, 15, { live: a.live });
    advanceWorld(b.realm, b.store, 15, { live: b.live });
    // Every person of note who came into the record in a place whose people are rows is one of its townsfolk. (Places that came
    // into the world after day 1, a new people's hold, say, are not in `live` here: their people are a number in this run.)
    const madeUpFigures = Object.values(a.realm.figures).filter((f) => f.since > 1 && f.role !== "beast" && !f.person && f.home !== null && a.live.has(f.home));
    expect(madeUpFigures.map((f) => `${f.name} (${f.role}, day ${f.since})`)).toEqual([]);
    expect(Object.values(a.realm.offices ?? {}).filter((o) => o.holder === "crowd" && o.inst.startsWith("s:") && a.live.has(o.inst.slice(2)))).toEqual([]);
    expect(worldHash({ realm: a.realm }, a.store)).toBe(worldHash({ realm: b.realm }, b.store));
    // Two whole realms of rows for two weeks each: 117 s on CI before the trade bodies (2026-12-10), so the fast project's 120 s was too
    // tight for it.
  }, 300_000);

  it("a fire's bucket line is the place's own people by id where they are rows, and a number where they aren't", () => {
    const { realm, store, live } = rowWorld(1);
    const s = Object.values(realm.settlements).filter((x) => x.population > 100 && !x.abandoned && !x.way).sort((x, y) => x.id.localeCompare(y.id))[0]!;
    const d = withCrowd(realm, store, live, 2, () => fire(realm, disastersOf(realm), s, 2, 1, { store, live }));
    expect(d.fought).toHaveLength(fightersOf(s));
    for (const id of d.fought!) {
      const r = store.people.get(id)!;
      expect(r.site).toBe(s.id);
      expect(r.death).toBeNull();
    }
    expect(new Set(d.fought).size).toBe(d.fought!.length);
    // The same fire worked out again calls the same people.
    const again = rowWorld(1);
    const s2 = again.realm.settlements[s.id]!;
    expect(withCrowd(again.realm, again.store, again.live, 2, () => fire(again.realm, disastersOf(again.realm), s2, 2, 1, { store: again.store, live: again.live })).fought).toEqual(d.fought);
    // No database: the bucket line is a count, as the place's people are.
    const bare = generateRealm(1, 1);
    expect(fire(bare, disastersOf(bare), bare.settlements[s.id]!, 2, 1, {}).fought).toBeUndefined();
  });

  it("a noble's private guards are townsfolk of their place by id, kept up to strength", () => {
    const { realm, store, live } = rowWorld(1);
    const noble = Object.values(realm.figures).filter((f) => f.alive && (f.role === "noble" || f.role === "lord") && f.home && store.people.count(f.home) > 50).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    expect(noble).toBeDefined();
    const names = withCrowd(realm, store, live, 2, () => hireGuards(realm, noble, 2))!;
    expect(names).toHaveLength(PRIVATE_GUARDS());
    const ids = privateGuardsOf(realm, noble.id, 2);
    expect(ids.map((id) => store.people.get(id)!.name)).toEqual(names);
    for (const id of ids) expect(store.people.get(id)!.site).toBe(noble.home);
    // Hired on day 2: not yet theirs on day 1 (a place worked out later counts what it would have).
    expect(privateGuardsOf(realm, noble.id, 1)).toEqual([]);
    // Up to strength: nobody more is hired; one dies and one is hired in their place, never someone already hired.
    expect(withCrowd(realm, store, live, 3, () => hireGuards(realm, noble, 3))).toEqual([]);
    store.people.update(ids[0]!, { death: 3 } as never);
    const more = withCrowd(realm, store, live, 4, () => hireGuards(realm, noble, 4))!;
    expect(more).toHaveLength(1);
    const now = privateGuardsOf(realm, noble.id, 4);
    expect(new Set(now).size).toBe(now.length);
  });

  it("hands called on for a job are grown people of the place, never those excluded, the same on a replay", () => {
    const { store, realm } = rowWorld(1);
    const site = Object.values(realm.settlements).filter((x) => x.population > 100 && !x.abandoned).sort((x, y) => x.id.localeCompare(y.id))[0]!.id;
    const rows = store.people.loadSite(site, "full") as PersonRow[];
    const first = handsFrom(rows, realm.seed, 5, { site, n: 2, jobs: ["labourer"], ref: "test" });
    expect(first).toHaveLength(2);
    expect(handsFrom(rows, realm.seed, 5, { site, n: 2, jobs: ["labourer"], ref: "test" }).map((r) => r.id)).toEqual(first.map((r) => r.id));
    const without = handsFrom(rows, realm.seed, 5, { site, n: 2, jobs: ["labourer"], exclude: new Set(first.map((r) => r.id)), ref: "test" });
    expect(without.some((r) => first.some((f) => f.id === r.id))).toBe(false);
    for (const r of [...first, ...without]) expect((5 - r.born_day) / config.daysPerYear).toBeGreaterThanOrEqual(16);
  });

  it("a waystation's first people are figures with ids who live there, and its townsfolk are rows", () => {
    const { realm, store } = rowWorld(1);
    const ways = Object.values(realm.settlements).filter((s) => s.way);
    expect(ways.length).toBeGreaterThan(0);
    for (const w of ways) {
      const here = Object.values(realm.figures).filter((f) => f.home === w.id);
      expect(here.map((f) => f.role)).toEqual(expect.arrayContaining(["farmer", "innkeeper"]));
      expect(realm.figures[w.leader!]?.home).toBe(w.id);
      for (const f of here) expect(realm.figures[f.id]).toBe(f);
      expect(store.people.count(w.id)).toBeGreaterThan(0);
    }
  });
});

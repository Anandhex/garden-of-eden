import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { ecologyOf, newDeposit } from "../src/game/ecology/model.js";
import { ecologyDay, PROSPECT_AT } from "../src/game/ecology/step.js";
import { claim, comeBack, exploreDay, found } from "../src/game/explore/day.js";
import { exploreOf, type Find } from "../src/game/explore/model.js";
import { advanceRealm } from "../src/game/realm/day.js";
import { generateRealm } from "../src/game/realm/generate.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { shortest } from "../src/game/road/paths.js";
import { materialisePeople } from "../src/store/materialise.js";
import { longOnly } from "./long.js";

/**
 * N63: exploration, roads and new settlements. Prospectors from a failing mine find ore in the hills; their place claims it, builds a road
 * out to it, and founds a hamlet there that the roads reach. Adding the hamlet moves nothing already on the map.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.ecology = true;
  config.society.exploration = true;
});

const firstPlaces = (realm: Realm): Settlement[] => Object.values(realm.settlements).filter((s) => !s.way && !s.abandoned && !s.species && !s.nomadic).sort((a, b) => a.id.localeCompare(b.id));

/** A mine running low at a place, its prospectors sent: returns the first place whose trip comes home with ore. */
function oreFound(realm: Realm, day: number): { s: Settlement; f: Find } {
  const st = exploreOf(realm);
  for (const s of firstPlaces(realm).filter((x) => x.kind === "village" || x.kind === "town")) {
    s.buildings.mine = Math.max(1, s.buildings.mine ?? 0);
    const d = (ecologyOf(realm).deposits[s.id] ??= newDeposit(realm, s));
    d.ore = Math.floor(d.start * PROSPECT_AT()) - 1;
    d.prospecting = day;
    st.expeditions.push({ id: `ex${st.next++}`, site: s.id, why: "prospectors", set: day, back: day + 3 });
    const f = comeBack(realm, st, st.expeditions.at(-1)!.id, day + 3);
    if (f?.kind === "ore") return { s, f };
  }
  throw new Error("no ore found anywhere");
}

describe("N63 step 1: trips", () => {
  it("a place whose mine runs low sends prospectors out, and they come home", () => {
    const realm = generateRealm(1, 1);
    const s = firstPlaces(realm).find((x) => x.kind === "town")!;
    s.buildings.mine = Math.max(1, s.buildings.mine ?? 0);
    ecologyDay(realm, 2);
    const d = ecologyOf(realm).deposits[s.id]!;
    d.ore = Math.ceil(d.start * PROSPECT_AT()) + (s.buildings.mine ?? 1) * 2;
    for (let day = 3; day <= 8; day++) {
      ecologyDay(realm, day);
      exploreDay(realm, day);
    }
    const trip = exploreOf(realm).expeditions.find((e) => e.site === s.id && e.why === "prospectors");
    expect(trip).toBeTruthy();
    for (let day = 9; day <= 16; day++) exploreDay(realm, day);
    expect(trip!.done).toBe(true);
  });
});

describe("N63 step 2: finds and claims", () => {
  it("prospectors find ore away from every place and road; their place claims it and carries surface ore out at once", () => {
    const realm = generateRealm(1, 1);
    const { s, f } = oreFound(realm, 10);
    for (const o of Object.values(realm.settlements)) expect(Math.hypot(o.pos.x - f.pos.x, o.pos.y - f.pos.y)).toBeGreaterThanOrEqual(10);
    const dist = Math.hypot(f.pos.x - s.pos.x, f.pos.y - s.pos.y);
    expect(dist).toBeGreaterThanOrEqual(11);
    expect(dist).toBeLessThanOrEqual(29);
    expect(f.claimedBy).toBe(s.id);
    const d = ecologyOf(realm).deposits[s.id]!;
    expect(d.prospecting).toBeUndefined();
    expect(d.ore).toBeGreaterThan(d.start * PROSPECT_AT() * 0.5);
    expect(realm.news.some((n) => n.at === s.id && /found iron ore/.test(n.text))).toBe(true);
    expect(realm.news.some((n) => n.at === s.id && /has claimed the iron ore/.test(n.text))).toBe(true);
    // A place with plenty of its own ore doesn't claim another's.
    const g = { ...f, id: "fdx", claimedBy: undefined, claimed: undefined };
    const rich = ecologyOf(realm).deposits[s.id]!;
    rich.ore = rich.start;
    expect(claim(realm, g, 20)).toBe(false);
  });
});

describe("N63 step 3: road and hamlet", () => {
  it("the claimed find gets a road paid from the coffers; when it is done a hamlet is founded there and the roads reach it", () => {
    const realm = generateRealm(1, 1);
    const { s, f } = oreFound(realm, 10);
    s.treasury = Math.max(s.treasury, 5000);
    s.population = Math.max(s.population, 120);
    s.food = Math.max(s.food, 60);
    const before = s.treasury;
    exploreDay(realm, 14);
    expect(f.road).toBeTruthy();
    expect(s.treasury).toBe(before - f.road!.cost);
    let day = 15;
    for (; day < 14 + 60 && !f.hamlet; day++) exploreDay(realm, day);
    expect(f.road!.done).toBeDefined();
    expect(f.hamlet).toBeTruthy();
    const h = realm.settlements[f.hamlet!]!;
    expect(h.kind).toBe("hamlet");
    expect(h.liege).toBe(s.id);
    expect(h.kingdom).toBe(s.kingdom);
    expect(h.founded?.from).toBe(s.id);
    expect(h.population).toBeGreaterThan(0);
    expect(h.roads).toContain(s.id);
    expect(s.roads).toContain(h.id);
    expect(ecologyOf(realm).deposits[h.id]?.ore).toBe(f.size);
    // The roads reach it, from its parent and from a place further off.
    const data = roadDataOf(realm);
    expect(data.roads.some((r) => (r.a === s.id && r.b === h.id) || (r.a === h.id && r.b === s.id))).toBe(true);
    expect(shortest(data, s.id, h.id)).toBeTruthy();
    const far = firstPlaces(realm).find((x) => x.id !== s.id && x.kingdom === s.kingdom && shortest(data, x.id, s.id))!;
    expect(shortest(data, far.id, h.id)).toBeTruthy();
    expect(realm.news.some((n) => n.at === s.id && n.text.includes(`founded ${h.name}`))).toBe(true);
    // A young hamlet isn't given up for being small in its first days.
    advanceRealm(realm, day + 4);
    expect(h.abandoned).toBeFalsy();
  });

  it("with people as rows, the settlers are households who walk out from the parent", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    const { s, f } = oreFound(realm, 10);
    materialisePeople(realm, store.people, 1);
    s.treasury = Math.max(s.treasury, 5000);
    s.food = Math.max(s.food, 60);
    if (s.population < 60) s.population = 60;
    f.road = { from: s.id, start: 10, days: 4, cost: 0, done: 14 };
    const id = found(realm, f, 14, { store });
    expect(id).toBeTruthy();
    expect(realm.stats.settlers ?? 0).toBeGreaterThan(0);
    // They are on the road out, or already there.
    const there = store.people.count(id!);
    const walking = (store.people.loadSite(s.id, "full") as Array<{ away: string | null }>).filter((r) => r.away !== null).length;
    expect(there + walking).toBeGreaterThan(0);
  });
});

describe("N63 step 4: the map stays put", () => {
  it("founding a hamlet adds its road and leaves every road, river, crossing and gate already laid where it was", () => {
    const realm = generateRealm(1, 1);
    const { s, f } = oreFound(realm, 10);
    const before = structuredClone(roadDataOf(realm));
    s.population = Math.max(s.population, 120);
    s.food = Math.max(s.food, 60);
    f.road = { from: s.id, start: 10, days: 4, cost: 0, done: 14 };
    const id = found(realm, f, 14)!;
    const after = roadDataOf(realm);
    expect(after.roads.length).toBe(before.roads.length + 1);
    for (const r of before.roads) expect(after.roads.find((x) => x.id === r.id)).toEqual(r);
    expect(after.rivers).toEqual(before.rivers);
    for (const c of before.crossings) expect(after.crossings.find((x) => x.id === c.id)).toEqual(c);
    for (const p of before.footprints) {
      const q = after.footprints.find((x) => x.id === p.id)!;
      // The parent gains a gate for the new road; every other gate stays.
      for (const [to, g] of Object.entries(p.gates)) expect(q.gates[to]).toEqual(g);
      expect({ ...q, gates: {} }).toEqual({ ...p, gates: {} });
    }
    expect(after.footprints.some((x) => x.id === id)).toBe(true);
  });
});

describe("N63 step 5: years", () => {
  longOnly(it)("over years, failing mines and hunters' trips turn up finds; the same seed turns up the same ones", () => {
    const run = () => {
      const realm = generateRealm(3, 1);
      advanceRealm(realm, config.daysPerYear * 3);
      return realm;
    };
    const a = run();
    const st = exploreOf(a);
    expect(st.expeditions.length).toBeGreaterThan(0);
    expect(Object.keys(st.finds).length).toBeGreaterThan(0);
    const b = run();
    expect(exploreOf(b).finds).toEqual(st.finds);
  });
});

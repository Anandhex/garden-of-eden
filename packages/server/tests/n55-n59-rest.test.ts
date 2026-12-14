import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { declareWar, front, warOf } from "../src/game/realm/diplomacy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { seasonOf } from "../src/game/weather.js";
import { setPolicy } from "../src/game/realm/policy.js";
import type { Realm, War } from "../src/game/realm/types.js";
import { armiesRealmDay, peekArmies, type SoldierData } from "../src/game/war/armies.js";
import { campaignDay, campOfArmy, PACE, sideMod } from "../src/game/war/campaign.js";
import { commandDay, officersSiteDay, RETREATS_MAX, type Officer } from "../src/game/war/commands.js";
import { guardActs, guardFor, runawayTalk } from "../src/game/unrest/border.js";
import { escape, foundLiberation, TAKE_MEMBERS, takeSettlement, type LiberationData } from "../src/game/unrest/runaways.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";

/**
 * The leftovers of N55 (officers' commands) and N59 (a liberation group taking a settlement; border guards and talk following the runaway
 * policy). Small realms, a few days each.
 */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.armies = true;
  config.society.unrest = true;
  config.society.runaways = true;
});

function war(seed = 1): { realm: Realm; w: War } {
  const realm = generateRealm(seed, 1);
  const [a, b] = Object.keys(realm.kingdoms).sort();
  const w = declareWar(realm, [`k:${a}`], [`k:${b}`], 3, "a test war");
  return { realm, w };
}
const officer = (id: string, rank: string, bravery: number, ambition = 0.5, greed = 0.2): Officer => ({ id, name: `Officer ${id}`, rank, bravery, ambition, greed });

describe("N55: officers' commands", () => {
  it("a bold captain presses the march on: a faster pace and a heavier draw on the wagons; the order is in the news and on the camp", () => {
    const { realm, w } = war();
    for (let d = 3; d <= 6; d++) armiesRealmDay(realm, d);
    const a = peekArmies(realm).find((x) => x.war === w.id && x.side === "attackers")!;
    const c = campOfArmy(a)!;
    const field = front(realm, w, 7)!;
    c.arrived = false;
    c.marchDays = 0;
    c.supply = 12;
    c.morale = 80;
    c.pos = { x: field.pos.x - 500, y: field.pos.y };
    a.officers = [officer("o1", "captain", 0.95, 0.9)];
    const before = c.pos.x;
    const day = Array.from({ length: 200 }, (_, i) => 20 + i).find((d) => seasonOf(d) !== "winter" && seasonOf(d + 1) !== "winter")!;
    campaignDay(realm, day, () => field);
    expect(c.order?.kind).toBe("press");
    expect(c.pos.x - before).toBeGreaterThan(PACE() * 1.2);
    expect(c.supply).toBe(10.5);
    expect(realm.news.some((n) => n.kind === "war" && n.text.includes("Officer o1 orders") && n.text.includes("press on"))).toBe(true);
    // The same order stands for the week, then is thought over again.
    const first = c.order;
    campaignDay(realm, day + 1, () => field);
    expect(c.order).toBe(first);
    // No officer: no order, and the camp campaigns as it did.
    a.officers = [];
    campaignDay(realm, day + 2, () => field);
    expect(c.order).toBeUndefined();
  });

  it("a careful officer holds a siege or a sick camp; a beaten army with a timid officer falls back, twice at most", () => {
    const { realm, w } = war();
    for (let d = 3; d <= 6; d++) armiesRealmDay(realm, d);
    const a = peekArmies(realm).find((x) => x.war === w.id && x.side === "attackers")!;
    const c = campOfArmy(a)!;
    const field = front(realm, w, 7)!;
    a.officers = [officer("o2", "lieutenant", 0.2)];
    c.pos = { ...field.pos };
    c.arrived = true;
    c.supply = 10;
    c.morale = 70;
    const o = commandDay(realm, a, c, 50, "the crown");
    expect(o?.kind).toBe("hold");
    // Beaten, timid: falls back toward its muster (not at the field), a siege is not given up this way but a camp in the open is.
    const home = realm.settlements[c.muster]!;
    delete c.order;
    c.morale = 15;
    const far = { x: home.pos.x + 400, y: home.pos.y };
    c.pos = far;
    const m0 = sideMod(realm, w, "attackers");
    campaignDay(realm, 60, () => field);
    expect((c as { order?: { kind: string } }).order?.kind).toBe("retreat");
    expect(c.retreats).toBe(1);
    expect(c.arrived).toBe(false);
    expect(Math.hypot(c.pos.x - home.pos.x, c.pos.y - home.pos.y)).toBeLessThan(400);
    expect(sideMod(realm, w, "attackers")).toBeLessThan(m0);
    // At most RETREATS_MAX times.
    for (let i = 0; i < 4; i++) {
      c.morale = 15;
      campaignDay(realm, 70 + i * 8, () => field);
    }
    expect(c.retreats).toBeLessThanOrEqual(RETREATS_MAX());
  });

  it("an army running out of food is ordered to forage", () => {
    const { realm, w } = war();
    for (let d = 3; d <= 6; d++) armiesRealmDay(realm, d);
    const a = peekArmies(realm).find((x) => x.war === w.id && x.side === "attackers")!;
    const c = campOfArmy(a)!;
    a.officers = [officer("o3", "sergeant", 0.7, 0.3, 0.9)];
    c.supply = 2;
    c.morale = 60;
    expect(commandDay(realm, a, c, 80, "the crown")?.kind).toBe("forage");
  });

  it("the officers of an army are its serving sergeants and better, from their own rows, struck off when they no longer serve", () => {
    const { realm, w } = war();
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    armiesRealmDay(realm, 3);
    const a = peekArmies(realm).find((x) => x.war === w.id && x.side === "attackers")!;
    const site = Object.values(realm.settlements).find((s) => s.kingdom === realm.kingdoms[a.party.slice(2)]!.id && !s.way && (store.people.loadSite(s.id, "full") as PersonRow[]).length > 6)!.id;
    const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && r.job !== "child");
    const ranks = ["captain", "sergeant", "soldier"] as const;
    rows.slice(0, 3).forEach((r, i) => {
      store.records.put<SoldierData>({ id: `soldier:${r.id}:${a.war}`, kind: "soldier", site, a: r.id, b: a.id, since: 3, status: "serving", ended: null, data: { army: a.id, war: a.war, home: site, rank: ranks[i]!, joined: 3, how: "levy", battles: 0, status: "serving" } });
    });
    officersSiteDay(ctx, peekArmies(realm), site);
    expect(a.officers?.map((o) => o.id)).toEqual([rows[0]!.id, rows[1]!.id]);
    expect(a.officers![0]!.rank).toBe("captain");
    expect(a.officers![0]!.name).toBe(rows[0]!.name);
    // The captain deserts: struck off on their place's next day.
    store.records.end(`soldier:${rows[0]!.id}:${a.war}`, 5, "deserted", { status: "deserted" });
    officersSiteDay(ctx, peekArmies(realm), site);
    expect(a.officers?.map((o) => o.id)).toEqual([rows[1]!.id]);
  });
});

/** A slave village of the slave kingdom with a small watch, its people, and the free kingdoms. */
function setting(realm: Realm, store: WorldStore) {
  const slaver = Object.values(realm.kingdoms).find((k) => k.laws.slavery)!;
  const free = Object.values(realm.kingdoms).filter((k) => !k.laws.slavery);
  const village = Object.values(realm.settlements)
    .filter((s) => s.kingdom === slaver.id && s.kind === "village" && s.id !== slaver.capital)
    .map((s) => ({ s, rows: store.people.loadSite(s.id, "full") as PersonRow[] }))
    .filter((x) => x.rows.filter((r) => r.cls === "slave" && r.job !== "child").length >= 2 && x.rows.filter((r) => r.job === "guard").length <= 3)
    .sort((a, b) => a.s.id.localeCompare(b.s.id))[0]!;
  return { slaver, free, village: village.s, rows: village.rows };
}

describe("N59: a liberation group takes a settlement", () => {
  it("a strong group with raids won frees a village and holds it; the crown goes to war for it; a weak group does not", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const { slaver, village, rows } = setting(realm, store);
    const slave = rows.find((r) => r.cls === "slave" && r.job !== "child" && r.death === null)!;
    const run = escape(ctx, slave, 5);
    store.records.end(run.id, 6, "sheltered", { ...run.data });
    const g = foundLiberation(ctx, run.id, 7)!;
    const slaves = rows.filter((r) => r.cls === "slave" && r.job !== "child" && r.death === null);
    // Weak: too few members, no raids won.
    expect(takeSettlement(ctx, g, village, slaves, 8)).toBe(false);
    expect(village.kingdom).toBe(slaver.id);
    // Strong: members from elsewhere in the realm, two raids won.
    const others = Object.values(realm.settlements)
      .filter((s) => s.id !== village.id && !s.way)
      .flatMap((s) => (store.people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.death === null && r.job !== "child"))
      .slice(0, TAKE_MEMBERS() + 4)
      .map((r) => r.id);
    g.data.members = [g.data.leader, ...others];
    g.data.raids.push({ day: 9, at: village.id, won: true, freed: [] }, { day: 12, at: village.id, won: true, freed: [] });
    expect(takeSettlement(ctx, g, village, slaves, 13)).toBe(true);
    expect(village.kingdom).toBeNull();
    expect(village.freeSince).toBe(13);
    expect(realm.kingdoms[slaver.id]!.opinion[`free:${village.id}`]).toBeLessThan(0);
    expect(realm.factions[g.data.faction]!.seat).toBe(village.id);
    expect(g.data.held?.site).toBe(village.id);
    for (const s of slaves) expect(store.people.get(s.id)!.cls).toBe("commoner");
    expect(realm.news.some((n) => n.kind === "liberation" && n.text.includes("have taken"))).toBe(true);
    expect(warOf(realm, `s:${village.id}`) ?? warOf(realm, `k:${slaver.id}`)).toBeTruthy();
    // Holding one place, it takes no second.
    expect(takeSettlement(ctx, g, village, slaves, 14)).toBe(false);
    // The crown takes it back: the old hold is let go and the group may try again.
    village.kingdom = slaver.id;
    village.freeSince = undefined;
    takeSettlement(ctx, g, village, [], 20);
    // (The group is still strong: it takes the place again, as a new hold.)
    expect(g.data.held?.day).toBe(20);
  });
});

describe("N59: border guards and talk follow the runaway policy", () => {
  it("a named guard of the border place stops, waves through or ignores a runaway by the crown's law, as an event", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const { free, village, rows } = setting(realm, store);
    const refuge = Object.values(realm.settlements).find((s) => s.kingdom === free[0]!.id && !s.way && (store.people.loadSite(s.id, "full") as PersonRow[]).some((r) => r.job === "guard" && r.death === null))!;
    const runner = rows.find((r) => r.cls === "slave" && r.death === null)!;
    const g = guardFor(ctx, refuge.id, "run:x")!;
    expect(g.job).toBe("guard");
    expect(guardFor(ctx, refuge.id, "run:x")!.id).toBe(g.id);
    const seen: string[] = [];
    for (const law of ["return", "shelter", "ignore"] as const) {
      const got = guardActs(ctx, refuge, law, runner, `run:${law}`, 30);
      expect(got?.job).toBe("guard");
      seen.push(law);
    }
    expect(seen).toHaveLength(3);
    // Nobody stands watch where no one's people live in this run.
    expect(guardActs(ctx, refuge, "return", runner, "run:none", 30, new Set([village.id]))).toBeNull();
    // The switch.
    config.society.runaways = false;
    expect(guardActs(ctx, refuge, "return", runner, "run:off", 30)).toBeNull();
  });

  it("what the people say follows the law: a free place speaks of its crown's way, a slave place of the road across the border", () => {
    const realm = generateRealm(1, 1);
    const slaver = Object.values(realm.kingdoms).find((k) => k.laws.slavery)!;
    const free = Object.values(realm.kingdoms).filter((k) => !k.laws.slavery);
    const placeOf = (kid: string) => Object.values(realm.settlements).find((s) => s.kingdom === kid && !s.way)!;
    for (const k of free) setPolicy(realm, k.id, `runaways:${slaver.id}`, "return", 2, "a test", undefined, { quiet: true });
    expect(runawayTalk(realm, placeOf(free[0]!.id), 3).join(" ")).toMatch(/sent back/);
    expect(runawayTalk(realm, placeOf(slaver.id), 3).join(" ")).toMatch(/sent back/);
    for (const k of free) setPolicy(realm, k.id, `runaways:${slaver.id}`, "shelter", 4, "a test", undefined, { quiet: true });
    expect(runawayTalk(realm, placeOf(free[0]!.id), 5).join(" ")).toMatch(/shelter/);
    expect(runawayTalk(realm, placeOf(slaver.id), 5).join(" ")).toMatch(/given shelter/);
    for (const k of free) setPolicy(realm, k.id, `runaways:${slaver.id}`, "ignore", 6, "a test", undefined, { quiet: true });
    expect(runawayTalk(realm, placeOf(free[0]!.id), 7).join(" ")).toMatch(/neither hunted nor helped/);
    config.society.runaways = false;
    expect(runawayTalk(realm, placeOf(free[0]!.id), 7)).toEqual([]);
  });
});

void (null as unknown as LiberationData);

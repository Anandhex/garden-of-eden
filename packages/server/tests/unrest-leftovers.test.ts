import { CrowdSim } from "@garden-of-eden/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { addGrievance } from "../src/game/chatter/grievance.js";
import { crowdDayAt, priceFactor } from "../src/game/events-calendar.js";
import { curfewGuards, marksToDraw } from "../src/game/marks/rules.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { setPolicy } from "../src/game/realm/policy.js";
import { readyToTalk } from "../src/game/realm/rise.js";
import { rosterFor } from "../src/game/realm/townsfolk.js";
import type { Realm } from "../src/game/realm/types.js";
import { creedFacts, revolt, sabotage, setCreed, type Band, type BandData } from "../src/game/unrest/bands.js";
import { orderGrievances } from "../src/game/unrest/day.js";
import { peekPlayerUnrest, playerUnrestDay, soundOut, stopPlayer } from "../src/game/unrest/encounters.js";
import { leadsLiberation, liberationHistory } from "../src/game/unrest/leader.js";
import { guardSeat, orderDefend, orderFree } from "../src/game/unrest/orders.js";
import { defended, foundPlayerFaction, playerFactionOf, START_LOYALTY } from "../src/game/unrest/player.js";
import { escape, foundLiberation, raidDay, type LiberationData } from "../src/game/unrest/runaways.js";
import { checkCreed, writeCreed } from "../src/game/unrest/words.js";
import type { PlayerState } from "../src/npc/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { siteMap } from "../src/web/sites.js";
import { FakeProvider, say } from "./helpers.js";

/**
 * The unrest leftovers of N56–N59: a band's creed in its own words and the marks a band leaves on the map (N56); a defend order and a
 * liberation group's own order to free slaves (N57); curfew guards on the map, longer slave hours, prices, the watch stopping the player
 * and bands sounding them out (N58); and a liberation leader who talks from their own history (N59). Every person is a real row.
 */
vi.setConfig({ testTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.chatter = true;
  config.society.unrest = true;
  config.society.runaways = true;
});

function world(seed = 1): { realm: Realm; store: WorldStore; ctx: LifeCtx } {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  return { realm, store, ctx: { realm, store } };
}

const rowsOf = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);

function player(site: string, money = 2000, renown = 0): PlayerState {
  return { name: "Wren", money, renown, hp: 30, maxHp: 30, site, society: {} } as unknown as PlayerState;
}

/** A band of real townsfolk sworn against the head of a village with a watch. */
function bandAt(ctx: LifeCtx, o: { slavery?: boolean } = {}): { band: Band; site: string } {
  const { realm, store } = ctx;
  const s = Object.values(realm.settlements)
    .filter((x) => x.kind === "village" && x.leader && realm.figures[x.leader]?.alive && rowsOf(store, x.id).some((r) => r.job === "guard"))
    .filter((x) => o.slavery === undefined || !!realm.kingdoms[x.kingdom ?? ""]?.laws.slavery === o.slavery)
    .sort((a, b) => a.id.localeCompare(b.id))[0]!;
  const members = rowsOf(store, s.id)
    .filter((r) => r.job !== "child" && r.job !== "guard" && !["noble", "royal", "gentry"].includes(r.cls))
    .slice(0, 6)
    .map((r) => r.id)
    .sort();
  const head = realm.figures[s.leader!]!;
  for (const m of members) addGrievance(store, { who: m, against: head.id, cause: `curfew:${s.id}:1`, weight: 0.4, day: 1 });
  const data: BandData = { target: head.id, as: "figure", targetName: head.name, creed: "Down with the lord", leader: members[0]!, members, joined: {}, secret: "sec:test", event: "ev:test", grew: 1, threats: 0 };
  const band: Band = { id: `band:${s.id}:${head.id}:1`, kind: "band", site: s.id, a: members[0]!, b: head.id, since: 1, status: "open", ended: null, data };
  store.records.put(band);
  return { band, site: s.id };
}

describe("N56: the band's own creed, and its marks on the map", () => {
  it("the model's creed is kept only when it names the target and invents nobody; the template stands otherwise", async () => {
    const { realm, store, ctx } = world();
    const { band } = bandAt(ctx);
    const facts = creedFacts(ctx, band, 2);
    expect(facts.wrongs[0]).toMatch(/curfew/);
    expect(facts.place).toBe(realm.settlements[band.site!]!.name);
    const key = realm.figures[band.data.target]!.name.split(" ")[0]!;
    // Kept: names the target, nobody else.
    const good = await writeCreed(new FakeProvider([say(JSON.stringify({ creed: `No more curfews for ${key}'s pleasure!` }))]), facts);
    expect(good).toBe(`No more curfews for ${key}'s pleasure`);
    // Dropped: no target, or a made-up name.
    expect(checkCreed("Down with all of them, every last one", facts)).toBeNull();
    expect(checkCreed(`Down with ${key}, says Bartholomew`, facts)).toBeNull();
    expect(setCreed(ctx, band.id, good!)).toBe(true);
    expect(store.records.get<BandData>(band.id)!.data.creed).toBe(good);
    expect(store.records.get<BandData>(band.id)!.data.worded).toBe(true);
    // Once worded, it isn't worded again.
    expect(setCreed(ctx, band.id, "something else entirely")).toBe(false);
  });

  it("sabotage scorches the granary or mill on the map, and a rising put down leaves a gibbet in the square", () => {
    const { realm, store, ctx } = world();
    const { band, site } = bandAt(ctx);
    const m = siteMap(realm.settlements[site]!, "village", realm);
    const s = sabotage(ctx, band, 5)!;
    expect(s).toBeTruthy();
    const marks = marksToDraw(realm, store, site, 5, m);
    expect(marks.some((x) => x.kind === "sabotaged" && x.label!.includes(s.what))).toBe(true);
    const out = revolt(ctx, store.records.get<BandData>(band.id)! as Band, 6, () => 0.999);
    expect(out.outcome).toBe("crushed");
    const after = marksToDraw(realm, store, site, 7, m);
    expect(after.some((x) => x.kind === "gibbet")).toBe(true);
    // A season on, the gibbet is down.
    expect(marksToDraw(realm, store, site, 7 + config.daysPerYear, m).some((x) => x.kind === "gibbet")).toBe(false);
  });
});

describe("N58: the curfew on the map, slave hours, prices, the watch and the bands meet the player", () => {
  it("a curfew posts guards at the ways out; a crackdown where slavery is law drives slaves longer, makes blades dear, and its slaves blame their masters", () => {
    const { realm, store, ctx } = world();
    const k = Object.values(realm.kingdoms).find((x) => x.laws.slavery)!;
    const site = Object.values(realm.settlements)
      .filter((s) => s.kingdom === k.id && s.kind === "village" && rowsOf(store, s.id).filter((r) => r.cls === "slave" && r.job !== "child").length >= 3)
      .sort((a, b) => a.id.localeCompare(b.id))[0]!.id;
    const m = siteMap(realm.settlements[site]!, "village", realm);
    expect(curfewGuards(realm, site, 3, m)).toEqual([]);
    setPolicy(realm, k.id, "curfew", "dusk", 3, "a test", 20, { quiet: true });
    setPolicy(realm, k.id, "crackdown", "on", 3, "a test", 20, { quiet: true });
    expect(curfewGuards(realm, site, 4, m).length).toBeGreaterThan(0);
    expect(marksToDraw(realm, store, site, 4, m).some((x) => x.kind === "guards")).toBe(true);
    // The townsfolk's day: slaves up an hour earlier.
    const w = { day: 4, realm, player: { site }, recentEvents: [] } as never;
    const d = crowdDayAt(w, site);
    expect(d.slaveHours).toBe(true);
    const roster = rosterFor(realm, site, m, 4)!;
    const sim = new CrowdSim({ id: m.id, w: m.w, h: m.h, tiles: m.tiles, buildings: m.buildings, zones: m.zones }, roster);
    const slave = roster.people.find((p) => p.job === "slave")!;
    const up = (hard: boolean) => sim.plan(slave, 4, { ...d, curfew: false, slaveHours: hard }).find((e) => e.doing === "up before dawn")!.at;
    const bed = (hard: boolean) => sim.plan(slave, 4, { ...d, curfew: false, slaveHours: hard }).filter((e) => e.doing === "asleep").at(-1)!.at;
    expect(up(true)).toBeLessThan(up(false));
    expect(bed(true)).toBeGreaterThan(bed(false));
    // Prices where the player is.
    const pw = { day: 4, realm, player: { site }, recentEvents: [] } as never;
    expect(priceFactor("iron sword", pw)).toBeGreaterThan(1.2);
    // The wrong of a crackdown, for a slave, is their master's.
    let n = 0;
    for (let day = 7; day < 40 && n === 0; day += 4) {
      store.people.putSiteDay(site, day, { crackdown: true, curfew: false });
      n += orderGrievances(ctx, site, day);
    }
    const hours = store.social.openAt(site).filter((g) => g.cause_ref.startsWith("hours:"));
    for (const g of hours) expect(store.people.get(g.who)!.master_id).toBe(g.against);
  });

  it("under a crackdown the watch stops the player and takes a fine; a band sounds out a player with a name, who can then join", () => {
    const { realm, store, ctx } = world();
    const { band, site } = bandAt(ctx);
    const k = realm.settlements[site]!.kingdom!;
    const p = player(site, 100, 20);
    // No crackdown: never stopped.
    for (let d = 2; d < 30; d++) expect(stopPlayer(ctx, p, site, d)).toBeNull();
    setPolicy(realm, k, "crackdown", "on", 30, "a test", 90, { quiet: true });
    let line: string | null = null;
    let day = 30;
    for (; day < 90 && !line; day++) line = stopPlayer(ctx, p, site, day);
    expect(line).toMatch(/of the watch stops you/);
    const stop = peekPlayerUnrest(p).stopped!.at(-1)!;
    expect(store.people.get(stop.guard)!.job).toBe("guard");
    expect(p.money).toBe(100 - stop.fine);
    // Once a day at most.
    expect(stopPlayer(ctx, p, site, stop.day)).toBeNull();
    // The band sounds them out (their name is known; the watch just shook them down).
    let asked: string | null = null;
    for (let d = 2; d < 60 && !asked; d++) asked = soundOut(ctx, p, store.records.get<BandData>(band.id)! as Band, d);
    expect(asked).toMatch(/draws you aside/);
    expect(asked).toContain(band.data.targetName);
    expect(peekPlayerUnrest(p).approached![band.id]!.by).toBe(band.data.leader);
    // Never twice.
    expect(soundOut(ctx, p, store.records.get<BandData>(band.id)! as Band, 61)).toBeNull();
    // A nobody nobody likes isn't asked.
    const q = player(site, 100, 0);
    for (let d = 2; d < 60; d++) expect(soundOut(ctx, q, store.records.get<BandData>(band.id)! as Band, d)).toBeNull();
    expect(Array.isArray(playerUnrestDay(ctx, q, site, 62))).toBe(true);
  });
});

describe("N57: defend the seat, and a liberation group frees slaves on the player's order", () => {
  it("those loyal enough stand guard; a raid on the seat while they do is fought", () => {
    const { realm, store, ctx } = world();
    const { site } = bandAt(ctx);
    const p = player(site);
    expect(foundPlayerFaction(ctx, p, { kind: "rebels", name: "The Hedge", creed: "Bread", seat: site }, 2).ok).toBe(true);
    const st = playerFactionOf(realm, p)!;
    for (const r of rowsOf(store, site).filter((x) => x.job !== "child" && x.job !== "guard").slice(0, 5)) st.members[r.id] = { joined: 2, wage: 2, loyalty: 90, rank: "member", why: [] };
    const r = orderDefend(ctx, p, 3);
    expect(r.ok).toBe(true);
    expect(r.went.length).toBeGreaterThan(0);
    expect(orderDefend(ctx, p, 4).ok).toBe(false);
    // Nobody on guard after it lapses.
    expect(defended(ctx, st, "nobody", 1, st.guard!.until + 1)).toBe(false);
    realm.settlements[site]!.lastRaided = 5;
    const won = guardSeat(ctx, st, 5);
    expect(won).not.toBeNull();
    expect(st.guard!.fought!.length).toBe(1);
    expect(st.victories + st.defeats).toBe(1);
    // The same raid isn't fought twice.
    expect(guardSeat(ctx, st, 6)).toBeNull();
  });

  it("a liberation group goes by night to a slave place and frees real slaves, who join it; it is liberation news", () => {
    const { realm, store, ctx } = world();
    const k = Object.values(realm.kingdoms).find((x) => x.laws.slavery)!;
    const site = Object.values(realm.settlements)
      .filter((s) => s.kingdom === k.id && s.kind === "village" && rowsOf(store, s.id).filter((r) => r.cls === "slave" && r.job !== "child").length >= 4)
      .sort((a, b) => a.id.localeCompare(b.id))[0]!.id;
    const p = player(site);
    expect(foundPlayerFaction(ctx, p, { kind: "liberation", name: "The Open Gate", creed: "No chains", seat: site }, 2).ok).toBe(true);
    const st = playerFactionOf(realm, p)!;
    for (const r of rowsOf(store, site).filter((x) => x.job !== "child" && x.cls === "commoner").slice(0, 6)) st.members[r.id] = { joined: 2, wage: 2, loyalty: 95, rank: "member", why: [] };
    // A rebel band can't.
    let won: ReturnType<typeof orderFree> | null = null;
    for (let d = 3; d < 40 && !won?.won; d++) won = orderFree(ctx, p, site, d);
    expect(won!.won).toBe(true);
    expect(won!.freed.length).toBeGreaterThanOrEqual(2);
    for (const id of won!.freed) {
      const r = store.people.get(id)!;
      expect(r.cls).toBe("commoner");
      expect(r.master_id).toBeNull();
      expect(st.members[id]!.loyalty).toBeGreaterThan(START_LOYALTY());
    }
    expect(realm.news.some((n) => n.kind === "liberation" && n.at === site)).toBe(true);
    // Once a night.
    const day = realm.news.filter((n) => n.kind === "liberation").at(-1)!.day;
    expect(orderFree(ctx, p, site, day).ok).toBe(false);
  });
});

describe("N59: a liberation leader talks, from their own history", () => {
  it("the runaway who founds a group is ready to talk at once, and their file says where they ran from, to whom they belonged, and their raids", () => {
    const { realm, store, ctx } = world();
    const k = Object.values(realm.kingdoms).find((x) => x.laws.slavery)!;
    const village = Object.values(realm.settlements)
      .filter((s) => s.kingdom === k.id && s.kind === "village" && rowsOf(store, s.id).filter((r) => r.cls === "slave" && r.job !== "child" && r.master_id).length >= 4)
      .sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const slave = rowsOf(store, village.id).find((r) => r.cls === "slave" && r.job !== "child" && r.master_id)!;
    const run = escape(ctx, slave, 3);
    const g = foundLiberation(ctx, run.id, 4)!;
    const fig = realm.figures[store.people.get(slave.id)!.figure!]!;
    expect(leadsLiberation(realm, fig)).toBe(g.data.faction);
    expect(readyToTalk(realm, {}, "nowhere").map((f) => f.id)).toContain(fig.id);
    // A raid (whatever comes of it) is a deed of theirs.
    const deeds = fig.deeds.length;
    let raid = null;
    for (let d = 5; d < 30 && !raid; d++) raid = raidDay(ctx, store.records.get<LiberationData>(g.id)!, d, new Set([village.id]));
    expect(raid).toBeTruthy();
    expect(fig.deeds.length).toBe(deeds + 1);
    const h = liberationHistory(realm, store, fig)!;
    expect(h.backstory).toContain(village.name);
    expect(h.backstory).toContain(store.people.get(slave.master_id!)!.name);
    expect(h.backstory).toContain(realm.factions[g.data.faction]!.name);
    expect(h.role).toContain(realm.factions[g.data.faction]!.name);
    expect(h.goals[0]).toContain(k.name);
    expect(h.backstory.length).toBeLessThanOrEqual(500);
  });
});

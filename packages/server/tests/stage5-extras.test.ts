import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import type { PlayerState } from "../src/npc/types.js";
import { dragonWakes } from "../src/game/peoples/day.js";
import { generatePeoples } from "../src/game/peoples/generate.js";
import { bargainWithDragon, buyOffPrice, dragonTributeAt } from "../src/game/peoples/bargain.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { seededRng } from "../src/game/dice.js";
import { sign } from "../src/game/realm/diplomacy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { totalCoin } from "../src/game/realm/ledger.js";
import { policyOf, setPolicy } from "../src/game/realm/policy.js";
import type { Realm } from "../src/game/realm/types.js";
import { ambush, sabotage, type Band, type BandData } from "../src/game/unrest/bands.js";
import { catchRunaway, postRunawayBounties, runawayTreatiesDay, takeBounty, CLAUSE_EVERY } from "../src/game/unrest/bounty.js";
import { freeSerfsSiteDay, FREED_SHARE } from "../src/game/unrest/freed.js";
import { unrestState } from "../src/game/unrest/memory.js";
import { orderTrade, orderWar, split } from "../src/game/unrest/orders.js";
import { foundPlayerFaction, playerFactionOf } from "../src/game/unrest/player.js";
import { caughtBy, escape, type RunawayData } from "../src/game/unrest/runaways.js";
import { careOf } from "../src/game/upkeep/model.js";
import { cleanStreets, payForStreets, petitionHead } from "../src/game/upkeep/player.js";
import { declareWar } from "../src/game/realm/diplomacy.js";
import { armiesRealmDay, peekArmies, type SoldierData } from "../src/game/war/armies.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * Stage 5's last parts: ambush and sabotage (N56), a player faction's other orders and splits (N57), freed serfs (N58), runaway bounties
 * and the treaty clause (N59), dragon bargains (N54) and the player and the streets (N71). Every person in them is a real row.
 */
vi.setConfig({ testTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.unrest = true;
  config.society.runaways = true;
  config.society.armies = true;
  config.society.upkeep = true;
  config.society.peoples = true;
});

function world(seed = 1): { realm: Realm; store: WorldStore; ctx: LifeCtx } {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  return { realm, store, ctx: { realm, store } };
}

const rowsOf = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);

function player(site: string, money = 2000): PlayerState {
  return { name: "Wren", money, renown: 20, hp: 30, maxHp: 30, site, society: {} } as unknown as PlayerState;
}

/** A band of real townsfolk sworn against the head of a place with a watch. */
function bandAt(ctx: LifeCtx): { band: Band; site: string } {
  const { realm, store } = ctx;
  const s = Object.values(realm.settlements)
    .filter((x) => x.kind === "village" && x.leader && realm.figures[x.leader]?.alive && rowsOf(store, x.id).some((r) => r.job === "guard"))
    .sort((a, b) => a.id.localeCompare(b.id))[0]!;
  const members = rowsOf(store, s.id)
    .filter((r) => r.job !== "child" && r.job !== "guard" && !["noble", "royal", "gentry"].includes(r.cls))
    .slice(0, 6)
    .map((r) => r.id)
    .sort();
  const head = realm.figures[s.leader!]!;
  const data: BandData = { target: head.id, as: "figure", targetName: head.name, creed: "Down with the lord", leader: members[0]!, members, joined: {}, secret: "sec:test", event: "ev:test", grew: 1, threats: 0 };
  const band: Band = { id: `band:${s.id}:${head.id}:1`, kind: "band", site: s.id, a: members[0]!, b: head.id, since: 1, status: "open", ended: null, data };
  store.records.put(band);
  return { band, site: s.id };
}

describe("N56: ambush and sabotage", () => {
  it("a band ambushes one of the watch (a real row), and it is news; sabotage costs the lord's place its stores", () => {
    const { realm, store, ctx } = world();
    const { band, site } = bandAt(ctx);
    const a = ambush(ctx, band, rowsOf(store, site), 5)!;
    expect(a).not.toBeNull();
    expect(store.people.get(a.on)!.job).toBe("guard");
    for (const id of a.by) expect(band.data.members).toContain(id);
    // Won: the guard may be dead; lost: one of the band is dead or before the court.
    if (a.won) expect(a.dead.every((d) => d === a.on)).toBe(true);
    else expect(a.dead.length + store.records.openAt("case", site).length).toBeGreaterThan(0);
    expect(realm.news.some((n) => n.kind === "band" && /ambush/.test(n.text))).toBe(true);
    expect(band.data.watched).toBeGreaterThan(5);
    const food = realm.settlements[site]!.food;
    const sb = sabotage(ctx, band, 6)!;
    expect(band.data.members).toContain(sb.by);
    expect(realm.settlements[site]!.food).toBeLessThan(food);
  });
});

describe("N58: freed serfs", () => {
  it("a crown that gives way frees a share of its serfs, real rows by lot, once per grant", () => {
    const { realm, store, ctx } = world();
    const k = Object.values(realm.kingdoms).find((x) => x.laws.serfdom)!;
    expect(k).toBeDefined();
    const site = Object.values(realm.settlements)
      .filter((s) => s.kingdom === k.id && rowsOf(store, s.id).filter((r) => r.cls === "serf").length >= 10)
      .sort((a, b) => a.id.localeCompare(b.id))[0]!.id;
    const serfs = rowsOf(store, site).filter((r) => r.cls === "serf").length;
    (unrestState(realm).manumit ??= {})[k.id] = 5;
    expect(freeSerfsSiteDay(ctx, site, 4)).toHaveLength(0);
    const freed = freeSerfsSiteDay(ctx, site, 5);
    expect(freed.length).toBeGreaterThan(0);
    expect(freed.length).toBeLessThan(serfs);
    expect(Math.abs(freed.length / serfs - FREED_SHARE())).toBeLessThan(0.25);
    for (const id of freed) expect(store.people.get(id)!.cls).toBe("commoner");
    expect(freeSerfsSiteDay(ctx, site, 6)).toHaveLength(0);
  });
});

describe("N59: bounties and the treaty clause", () => {
  it("a runaway's bounty goes on the board; the player takes it, catches them where they make for, and is paid", () => {
    const { realm, store, ctx } = world();
    const slaver = Object.values(realm.kingdoms).find((k) => k.laws.slavery)!;
    const slave = Object.values(realm.settlements)
      .filter((s) => s.kingdom === slaver.id)
      .flatMap((s) => rowsOf(store, s.id).filter((r) => r.cls === "slave" && r.job !== "child"))
      .sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const run = escape(ctx, slave, 5);
    const refuge = Object.values(realm.settlements).find((s) => s.kingdom && !realm.kingdoms[s.kingdom]!.laws.slavery)!;
    store.records.patch<RunawayData>(run.id, { data: { refuge: refuge.id, arrives: 9 } });
    realm.settlements[run.data.from]!.treasury = 500;
    expect(postRunawayBounties(ctx, 5)).toEqual([`bounty:${run.id}`]);
    const job = store.jobs.job(`bounty:${run.id}`)!;
    expect(job.target).toBe(slave.id);
    const p = player(refuge.id, 0);
    expect(takeBounty(ctx, job.id, 6).ok).toBe(true);
    const coin0 = totalCoin(realm);
    const r = catchRunaway(ctx, p, run.id, refuge.id, 7, (id, why) => caughtBy(ctx, id, 7, why));
    expect(r.ok).toBe(true);
    expect(p.money).toBe(run.data.bounty);
    expect(totalCoin(realm)).toBe(coin0 - run.data.bounty);
    expect(store.people.get(slave.id)!.away).toBeNull();
    expect(store.records.get(run.id)!.status).toBe("caught");
    expect(store.jobs.job(job.id)!.status).toBe("done");
  });

  it("a slave kingdom whose runaways were sheltered buys a clause in its treaty: the free neighbour turns to returning them", () => {
    const { realm, store, ctx } = world();
    const slaver = Object.values(realm.kingdoms).find((k) => k.laws.slavery)!;
    const free = Object.values(realm.kingdoms).filter((k) => !k.laws.slavery).sort((a, b) => a.id.localeCompare(b.id));
    for (const f of free) {
      setPolicy(realm, f.id, `runaways:${slaver.id}`, "shelter", 1, "a test");
      sign(realm, "trade", `k:${slaver.id}`, `k:${f.id}`, 1, 2000, "a test");
    }
    // No runaway of theirs sheltered yet: nothing to ask for.
    expect(runawayTreatiesDay(realm, 5, store)).toHaveLength(0);
    // Each free kingdom shelters one.
    const slaves = Object.values(realm.settlements).filter((s) => s.kingdom === slaver.id).flatMap((s) => rowsOf(store, s.id).filter((r) => r.cls === "slave" && r.job !== "child")).sort((a, b) => a.id.localeCompare(b.id));
    free.forEach((f, i) => {
      const run = escape(ctx, slaves[i]!, 4);
      store.records.end(run.id, 4, "sheltered", { ...run.data, refuge: f.capital });
    });
    let got = 0;
    for (let d = 5; d < 5 + CLAUSE_EVERY() * 4 && got === 0; d += CLAUSE_EVERY()) got = runawayTreatiesDay(realm, d, store).length;
    expect(got).toBeGreaterThan(0);
    const t = realm.treaties.find((x) => x.clauses?.includes("return_runaways"))!;
    const fk = realm.kingdoms[(t.a === `k:${slaver.id}` ? t.b : t.a).slice(2)]!;
    expect(policyOf(realm, fk.id, `runaways:${slaver.id}`)).toBe("return");
    expect(realm.news.some((n) => n.kind === "treaty" && /send back runaway/.test(n.text))).toBe(true);
  });
});

describe("N57: a player faction's other orders, splits", () => {
  it("a trading house trades for profit; a company hires out to a war as sellswords; a passed-over lieutenant splits off", () => {
    const { realm, store, ctx } = world();
    const site = Object.values(realm.settlements).filter((s) => s.kind === "town" && s.kingdom).sort((a, b) => a.id.localeCompare(b.id))[0]!.id;
    realm.settlements[site]!.treasury = 2000;
    const adults = rowsOf(store, site).filter((r) => r.job !== "child" && r.job !== "guard" && !["noble", "royal", "gentry", "slave"].includes(r.cls));
    // The house.
    const p = player(site);
    expect(foundPlayerFaction(ctx, p, { kind: "trading_house", name: "Wren & Co", creed: "Fair weights", seat: site }, 2).ok).toBe(true);
    const st = playerFactionOf(realm, p)!;
    for (const r of adults.slice(0, 5)) st.members[r.id] = { joined: 2, wage: 3, loyalty: 90, rank: "member", why: [] };
    const coin0 = totalCoin(realm);
    const t = orderTrade(ctx, p, site, 3);
    expect(t.ok).toBe(true);
    expect(t.profit).toBeGreaterThan(0);
    expect(realm.factions[st.id]!.wealth).toBe(t.profit);
    expect(totalCoin(realm)).toBe(coin0);
    // A split: an ambitious lieutenant gone cold, with two others who think little of the player.
    const lt = adults[0]!;
    store.people.update(lt.id, { traits: JSON.stringify({ ambition: 0.95, greed: 0.2, bravery: 0.5, loyalty: 0.2, potential: 0.5 }) });
    st.members[lt.id] = { ...st.members[lt.id]!, rank: "lieutenant", loyalty: 20 };
    st.members[adults[1]!.id]!.loyalty = 30;
    let nf: string | null = null;
    for (let d = 4; d < 80 && !nf; d++) nf = split(ctx, st, d);
    expect(nf).not.toBeNull();
    expect(realm.factions[nf!]!.parent).toBe(st.id);
    expect(st.members[lt.id]).toBeUndefined();
    expect(store.people.get(lt.id)!.faction).toBe(nf);

    // The company: hired out to a crown at war.
    const p2 = player(site);
    p2.name = "Ash";
    const site2 = Object.values(realm.settlements).filter((s) => s.kind === "town" && s.kingdom && s.id !== site).sort((a, b) => a.id.localeCompare(b.id))[0]!.id;
    expect(foundPlayerFaction(ctx, p2, { kind: "company", name: "The Grey Company", creed: "Coin and steel", seat: site2 }, 2).ok).toBe(true);
    const co = playerFactionOf(realm, p2)!;
    for (const r of rowsOf(store, site2).filter((x) => x.job !== "child" && x.job !== "guard").slice(0, 4)) co.members[r.id] = { joined: 2, wage: 3, loyalty: 95, rank: "member", why: [] };
    const [ka, kb] = Object.keys(realm.kingdoms).sort();
    declareWar(realm, [`k:${ka}`], [`k:${kb}`], 3, "a test war");
    armiesRealmDay(realm, 3);
    const war = orderWar(ctx, p2, ka!, 4);
    expect(war.ok).toBe(true);
    const a = peekArmies(realm).find((x) => x.party === `k:${ka}`)!;
    for (const id of war.went) {
      const sol = store.records.get<SoldierData>(`soldier:${id}:${a.war}`)!;
      expect(sol.data.how).toBe("mercenary");
      expect(store.people.get(id)!.away).toContain(a.id);
    }
  });
});

describe("N54: dragon bargains; N71: the player and the streets", () => {
  it("a place under a dragon's tribute can buy it off at the lair, or plead", () => {
    const { realm } = world();
    const st = generatePeoples(realm, 1)!;
    const s = dragonWakes(realm, st, st.dragon!, st.lairs[st.dragon!]!, 5, seededRng(5))!;
    const b = dragonTributeAt(realm, s, 6)!;
    expect(b.dragon).toBe(st.dragon);
    const p = player(s, 5000);
    const before = realm.figures[b.dragon]!.wealth;
    const r = bargainWithDragon(realm, p, s, "buyoff", 6);
    expect(r.ok).toBe(true);
    expect(p.money).toBe(5000 - buyOffPrice(b));
    expect(realm.figures[b.dragon]!.wealth).toBe(before + buyOffPrice(b));
    expect(dragonTributeAt(realm, s, 7)).toBeNull();
    // Pleading, at another place under the same dragon: heard (tribute halved) or burned.
    const t2 = sign(realm, "tribute", `s:${s}`, `p:${b.dragon}`, 20, 40, "again", 40);
    const p2 = player(s, 0);
    const pl = bargainWithDragon(realm, p2, s, "plead", 20);
    if (pl.ok) expect(t2.amount).toBe(20);
    else expect(p2.hp).toBe(15);
    expect(bargainWithDragon(realm, p2, s, "plead", 21).lines[0]).toMatch(/not hear you again/);
  });

  it("the player pays for the streets, petitions the head, and sweeps", () => {
    const { realm } = world();
    const s = Object.values(realm.settlements).filter((x) => x.kind === "village" && x.leader && realm.figures[x.leader]?.alive).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    s.care = 30;
    s.treasury = 1000;
    const p = player(s.id, 500);
    const r = payForStreets(realm, p, s.id, 100, 5);
    expect(r.ok).toBe(true);
    expect(p.money).toBe(400);
    expect(careOf(s)).toBeGreaterThan(30);
    const c1 = careOf(s);
    const pet = petitionHead(realm, p, s.id, 6);
    if (pet.ok) expect(careOf(s)).toBeGreaterThanOrEqual(c1);
    expect(petitionHead(realm, p, s.id, 7).lines[0]).toMatch(/this season already/);
    const c2 = careOf(s);
    expect(cleanStreets(realm, p, s.id, 8).ok).toBe(true);
    expect(careOf(s)).toBeGreaterThan(c2);
    expect(cleanStreets(realm, p, s.id, 8).ok).toBe(false);
  });
});

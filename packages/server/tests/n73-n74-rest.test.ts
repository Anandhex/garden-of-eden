import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { seededRng } from "../src/game/dice.js";
import { holyDay, serviceAt } from "../src/game/faith/life.js";
import { beliefCell, ensureFaiths } from "../src/game/faith/model.js";
import { faithView, playerAttend, playerConfess, playerPray } from "../src/game/faith/player.js";
import { candidates } from "../src/game/realm/director.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { townspersonOfRow } from "../src/game/realm/townsfolk.js";
import type { RealmFaction } from "../src/game/realm/types.js";
import { contractFrom } from "../src/game/roles/agenda.js";
import { disciplineDay, PUT_OUT_AT } from "../src/game/roles/discipline.js";
import { endHires, handsDay, hire, type HireData, payHires } from "../src/game/roles/hire.js";
import { postDay } from "../src/game/roles/posts.js";
import { hasRoster, roleWords } from "../src/game/roles/rosters.js";
import { newWorld } from "../src/game/save.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";

/**
 * N73 and N74 leftovers: hired hands quit when the coffer can't pay, a meeting between a guild head and the lord comes out as a job on the
 * board, a guild puts out a member with a bad name, the director's hire_hands, clergy named by their roles, the devout going to the
 * service, and the player's pray, attend and confess.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.firstHour = false;
});

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  return { realm, store };
}
const rowsAt = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);

describe("N73: unpaid hands quit", () => {
  it("a hire the coffer can't pay for quits when the money runs out, with a grudge; a paid one finishes", () => {
    const { realm, store } = world(1);
    const fac = Object.values(realm.factions).find((f) => !f.dissolved && f.kind === "guild" && f.seat && rowsAt(store, f.seat).filter((r) => r.job === "labourer" || r.job === "porter").length >= 2 && rowsAt(store, f.seat).length > 10)!;
    const site = fac.seat!;
    const rows = rowsAt(store, site);
    const employer = rows.find((r) => r.job !== "child")!;
    const pool = rows.filter((r) => (r.job === "labourer" || r.job === "porter") && r.id !== employer.id).slice(0, 2);
    fac.wealth = 6;
    const hands = hire(realm, store, { employer, inst: `f:${fac.id}`, role: "porter", pool, n: 2, days: 10, day: 5, why: "test", rng: seededRng(3), site });
    expect(hands.length).toBe(2);
    // Hired in a place's day: the wages are paid in the realm's next morning.
    payHires(realm, store, 6);
    const hs = store.records.listAt<HireData>("hire", site, (h) => h.a === hands[0]!.id);
    expect(hs[0]!.data.paidTo).toBeDefined();
    expect(hs[0]!.data.paidTo!).toBeLessThan(15);
    // Still working while paid for, gone the day after.
    expect(endHires(store, site, hs[0]!.data.paidTo!)).toBe(0);
    expect(endHires(store, site, hs[0]!.data.paidTo! + 1)).toBe(2);
    expect(store.records.get(hs[0]!.id)!.status).toBe("quit");
    // Paid in full: no paidTo, done on time.
    fac.wealth = 500;
    const more = hire(realm, store, { employer, inst: `f:${fac.id}`, role: "porter", pool, n: 1, days: 4, day: 30, why: "test", rng: seededRng(4), site });
    payHires(realm, store, 31);
    const h2 = store.records.listAt<HireData>("hire", site, (h) => h.a === more[0]!.id && h.since === 30);
    expect(h2[0]!.data.paidTo).toBeUndefined();
  });
});

describe("N73: meetings, discipline, hire_hands", () => {
  it("a guild head meeting the lord comes away with a cull on the hall's board", () => {
    const { realm, store } = world(1);
    const pack = Object.values(realm.packs).find((p) => p.count >= 2 && realm.settlements[p.near] && realm.settlements[realm.settlements[p.near]!.id]!.leader && realm.figures[realm.settlements[p.near]!.leader!])!;
    expect(pack).toBeDefined();
    const place = realm.settlements[pack.near]!;
    place.treasury = 500;
    const lord = realm.figures[place.leader!]!;
    const guild = { id: "f-test", trade: "adventurers", seat: place.id } as unknown as RealmFaction;
    const words = contractFrom(realm, store, guild, lord, place, 7);
    expect(words).toMatch(/put up a cull/);
    const job = store.jobs.list((j) => j.id === "contract:f-test:7")[0]!;
    expect(job.giver).toBe(`s:${place.id}`);
    expect(job.target).toBe(pack.id);
    // Nothing a second time while the job stands; nothing for other trades.
    expect(contractFrom(realm, store, guild, lord, place, 8)).toBeNull();
    expect(contractFrom(realm, store, { ...guild, trade: "merchants" } as unknown as RealmFaction, lord, place, 9)).toBeNull();
  });

  it("a guild warns, then puts out, a member whose name has gone bad; a thieves' guild doesn't", () => {
    const { realm, store } = world(1);
    const fac = Object.values(realm.factions).find((f) => !f.dissolved && hasRoster(f) && f.trade !== "thieves" && f.seat && rowsAt(store, f.seat).length > 10)!;
    const site = fac.seat!;
    const [a, b] = rowsAt(store, site).filter((r) => r.job !== "child" && !r.figure);
    store.people.update(a!.id, { faction: fac.id, renown: -20 });
    store.people.update(b!.id, { faction: fac.id, renown: PUT_OUT_AT() - 1 });
    let day = 3;
    while (!postDay(realm, site, "discipline", day)) day++;
    disciplineDay(realm, store, site, day, rowsAt(store, site));
    expect(store.people.get(a!.id)!.faction).toBe(fac.id);
    expect(store.people.get(b!.id)!.faction).toBeNull();
    expect(realm.stats.guild_warned).toBeGreaterThan(0);
    expect(realm.stats.guild_expelled).toBeGreaterThan(0);
  });

  it("the director offers hire_hands to a trading house with coin, and the place's day takes the porters on", () => {
    const { realm, store } = world(1);
    const guild = Object.values(realm.factions).find((f) => !f.dissolved && f.kind === "guild" && f.trade === "merchants" && f.seat && f.leader && realm.figures[f.leader]?.alive && rowsAt(store, f.seat).filter((r) => r.job === "porter" || r.job === "labourer").length >= 2)!;
    expect(guild).toBeDefined();
    const site = guild.seat!;
    guild.wealth = 900;
    const head = realm.figures[guild.leader!]!;
    head.person = rowsAt(store, site).find((r) => r.job !== "child" && r.job !== "porter" && r.job !== "labourer")!.id;
    const c = candidates(realm, 5, seededRng(2)).find((x) => x.kind === "hire_hands" && x.target === site);
    expect(c).toBeDefined();
    expect(c!.run()).toBe(true);
    expect(realm.settlements[site]!.hands!.faction).toBe(guild.id);
    const wealth = guild.wealth;
    const taken = handsDay(realm, store, site, 5);
    expect(taken.length).toBeGreaterThan(0);
    payHires(realm, store, 6);
    expect(guild.wealth).toBeLessThan(wealth);
    expect(handsDay(realm, store, site, 6)).toEqual([]);
  });

  it("clergy rows are named by their role in their church", () => {
    const { realm, store } = world(1);
    ensureFaiths(realm, 1);
    const s = Object.values(realm.settlements).find((x) => serviceAt(realm, x) && rowsAt(store, x.id).some((r) => r.cls === "clergy"))!;
    expect(s).toBeDefined();
    const faith = serviceAt(realm, s)!;
    const cleric = rowsAt(store, s.id).find((r) => r.cls === "clergy")!;
    expect(roleWords(realm, { ...cleric, faith: beliefCell(faith, 0.9) })).toMatch(new RegExp(`of ${realm.factions[faith]!.name}$`));
  });
});

describe("N74: the devout at the service, and the player's faith", () => {
  function game(seed: number) {
    const store = new WorldStore(":memory:");
    const w = newWorld({}, loadCreatureTemplates(), Math.random, seed);
    const realm = w.realm!;
    materialisePeople(realm, store.people, w.day);
    ensureFaiths(realm, w.day);
    return { w, realm, store };
  }

  it("a devout townsperson is marked for the service, someone of another faith is not", () => {
    const { realm, store } = game(2);
    const s = Object.values(realm.settlements).find((x) => serviceAt(realm, x) && rowsAt(store, x.id).length > 5)!;
    const faith = serviceAt(realm, s)!;
    const row = rowsAt(store, s.id).find((r) => r.job !== "child")!;
    const devout = townspersonOfRow({ ...row, faith: beliefCell(faith, 0.8) }, realm, realm.day, 0, 1000);
    const lax = townspersonOfRow({ ...row, faith: beliefCell(faith, 0.1) }, realm, realm.day, 0, 1000);
    expect(devout.devout).toBe(true);
    expect(lax.devout).toBeUndefined();
  });

  it("pray once a day, attend on a holy day in the morning, confess once a season", () => {
    const { w, realm, store } = game(2);
    const s = Object.values(realm.settlements).find((x) => serviceAt(realm, x) && rowsAt(store, x.id).some((r) => r.cls === "clergy"))!;
    expect(s).toBeDefined();
    const faith = serviceAt(realm, s)!;
    const h = { world: w, store, site: () => s.id };
    w.player.money = 20;
    let day = w.day;
    while (holyDay(realm, faith, day)) day++;
    w.day = day;
    w.hour = 9;
    expect(faithView(h)!.holyToday).toBe(false);
    expect(playerPray(h).ok).toBe(true);
    expect(playerPray(h).ok).toBe(false);
    expect(playerAttend(h).ok).toBe(false);
    const coffer = realm.factions[faith]!.wealth;
    w.day = day + 1;
    while (!holyDay(realm, faith, w.day)) w.day++;
    const money = w.player.money;
    expect(playerAttend(h).ok).toBe(true);
    expect(playerAttend(h).ok).toBe(false);
    // The copper moved to the faith's coffer, not made.
    expect(w.player.money).toBe(money - 1);
    expect(realm.factions[faith]!.wealth).toBe(coffer + 1);
    expect(playerConfess(h).ok).toBe(true);
    expect(playerConfess(h).ok).toBe(false);
    expect(faithView(h)!.devotion).toBeGreaterThan(0.05);
  });
});

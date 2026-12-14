import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { epidemicsDay, seedOutbreak } from "../src/game/epidemic/day.js";
import { epidemicsOf } from "../src/game/epidemic/model.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { declareWar } from "../src/game/realm/diplomacy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { totalCoin } from "../src/game/realm/ledger.js";
import { pickStartSite } from "../src/game/realm/start.js";
import type { Realm, War } from "../src/game/realm/types.js";
import { RANSOM, RANSOM_EVERY, type PrisonerData } from "../src/game/war/aftermath.js";
import { armiesRealmDay, peekArmies, soldiersSiteDay, type SoldierData } from "../src/game/war/armies.js";
import { campOfArmy } from "../src/game/war/campaign.js";
import { CAMP_DISEASE, campFeverRealmDay, feverGoesHome } from "../src/game/war/fever.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N55's last leftovers (war/aftermath.ts, war/fever.ts): war graves at the battlefield, ransoms for prisoners, and camp fever as part of
 * N61's outbreaks (a sick camp sickens its place, and soldiers carry it home).
 */
beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.armies = true;
  config.society.epidemics = true;
});

function setup(seed = 1): { realm: Realm; store: WorldStore; ctx: LifeCtx; start: string; mine: string; foe: string; w: War } {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const ctx: LifeCtx = { realm, store };
  const start = pickStartSite(realm, realm.seed);
  const mine = realm.settlements[start]!.kingdom!;
  const foe = Object.keys(realm.kingdoms).find((k) => k !== mine)!;
  const w = declareWar(realm, [`k:${foe}`], [`k:${mine}`], 3, "a test war");
  return { realm, store, ctx, start, mine, foe, w };
}

function levy(ctx: LifeCtx, realm: Realm, w: War, mine: string, start: string, n = 20) {
  armiesRealmDay(realm, 3);
  const a = peekArmies(realm).find((x) => x.war === w.id && x.party === `k:${mine}`)!;
  a.levy[start] = n;
  soldiersSiteDay(ctx, { site: start, deaths: [] }, 3);
  return a;
}

describe("N55: war graves at the battlefield", () => {
  it("the dead of a battle are buried where they fell, the day after, the same whether the place is lived or caught up", () => {
    const { realm, store, ctx, start, w } = setup();
    w.battles.push({ day: 5, at: start, winner: "attackers", losses: 14, text: "" });
    // On the battle's own day, nothing yet.
    expect(soldiersSiteDay(ctx, { site: start, deaths: [] }, 5).graves).toHaveLength(0);
    const out = soldiersSiteDay(ctx, { site: start, deaths: [] }, 6);
    expect(out.graves).toEqual([`wargrave:${w.id}:5`]);
    const g = store.marks.of(start).get(out.graves[0]!)!;
    expect(g.kind).toBe("war_grave");
    expect(g.label).toContain("14 dead");
    expect(g.since).toBe(6);
    // Dug once.
    expect(soldiersSiteDay(ctx, { site: start, deaths: [] }, 7).graves).toHaveLength(0);
    // A place worked out later digs the same grave, dated the same.
    const other = setup();
    other.w.battles.push({ day: 5, at: other.start, winner: "attackers", losses: 14, text: "" });
    const late = soldiersSiteDay(other.ctx, { site: other.start, deaths: [] }, 20).graves;
    expect(late).toEqual(out.graves);
    expect(other.store.marks.of(other.start).get(late[0]!)).toEqual(g);
  });
});

describe("N55: ransoms", () => {
  it("a prisoner is bought back by their home place before the peace: coin moved to the captor's crown, never made", () => {
    const { realm, store, ctx, start, mine, foe, w } = setup();
    levy(ctx, realm, w, mine, start);
    // Taken in a lost battle: the battle test's dice decide who, so take one by hand as the battle would.
    w.battles.push({ day: 4, at: start, winner: "attackers", losses: 3, text: "" });
    let caught: string | undefined;
    for (let seedTry = 1; seedTry < 400 && !caught; seedTry++) {
      realm.seed = seedTry;
      const out = soldiersSiteDay(ctx, { site: start, deaths: [] }, 4);
      caught = out.captured.find((id) => store.records.get<PrisonerData>(`prisoner:${id}:${w.id}`));
      if (!caught) for (const x of store.records.list<SoldierData>("soldier", (y) => y.data.war === w.id && y.site === start)) store.records.patch<SoldierData>(x.id, { data: { battles: 0 } });
    }
    expect(caught).toBeDefined();
    const pr = store.records.get<PrisonerData>(`prisoner:${caught}:${w.id}`)!;
    expect(pr.data.captor).toBe(`k:${foe}`);
    expect(pr.data.ransom).toBe(RANSOM[pr.data.rank as keyof typeof RANSOM] * (pr.data.knight ? 2 : 1));
    // A poor place can't pay: they stay held.
    const home = realm.settlements[start]!;
    const payer = pr.data.knight || ["lieutenant", "captain"].includes(pr.data.rank) ? realm.settlements[realm.kingdoms[mine]!.capital]! : home;
    payer.treasury = 0;
    const first = 4 + RANSOM_EVERY();
    expect(soldiersSiteDay(ctx, { site: start, deaths: [] }, first).ransomed).not.toContain(caught);
    expect(store.records.get(pr.id)!.status).toBe("held");
    // With coin, the next try buys them back.
    payer.treasury = 500;
    const coin0 = totalCoin(realm);
    const captorCap = realm.settlements[realm.kingdoms[foe]!.capital]!;
    const before = captorCap.treasury;
    const out = soldiersSiteDay(ctx, { site: start, deaths: [] }, first + RANSOM_EVERY());
    expect(out.ransomed).toContain(caught);
    expect(store.records.get(pr.id)!.status).toBe("ransomed");
    expect(store.people.get(caught!)!.away).toBeNull();
    expect(captorCap.treasury - before).toBe(pr.data.ransom);
    expect(totalCoin(realm)).toBe(coin0);
    expect(w.end).toBeUndefined();
  });
});

describe("N55 with N61: camp fever in the realm's outbreaks", () => {
  it("a sick camp before a place starts the camp fever there; a sick place sickens the camp", () => {
    const { realm, ctx, start, mine, w } = setup();
    const a = levy(ctx, realm, w, mine, start);
    const c = campOfArmy(a)!;
    c.arrived = true;
    c.target = start;
    c.sick = 0.5;
    let struck = false;
    for (let d = 5; d < 200 && !struck; d++) {
      campFeverRealmDay(realm, [a], d);
      struck = epidemicsOf(realm).outbreaks.some((o) => o.site === start && o.disease === CAMP_DISEASE && o.camp === a.id);
    }
    expect(struck).toBe(true);
    // The other way: a camp with no fever at a sick place takes it in.
    const o = epidemicsOf(realm).outbreaks.find((x) => x.site === start)!;
    o.share = 0.2;
    c.sick = 0;
    campFeverRealmDay(realm, [a], 300);
    expect(c.sick).toBeGreaterThan(0);
  });

  it("soldiers stood down from a fevered camp bring the camp fever home; a clean camp brings nothing", () => {
    const { realm, ctx, start, mine, w } = setup();
    const a = levy(ctx, realm, w, mine, start, 30);
    expect(a.raised[start]).toBeGreaterThan(0);
    const c = campOfArmy(a) ?? (a.camp = { pos: { x: 0, y: 0 }, muster: start, target: null, supply: 0, morale: 50, marchDays: 0, arrived: true });
    c.sick = 0;
    expect(feverGoesHome(realm, a, 40)).toEqual([]);
    c.sick = 0.5;
    const struck = feverGoesHome(realm, a, 40);
    expect(struck).toContain(start);
    const ob = epidemicsOf(realm).outbreaks.find((o) => o.site === start && o.camp === a.id)!;
    expect(ob.disease).toBe(CAMP_DISEASE);
    expect(ob.via).toMatch(/soldiers home/);
  });

  it("the peace stands the army down and its fever goes home through armiesRealmDay", () => {
    const { realm, ctx, start, mine, w } = setup();
    const a = levy(ctx, realm, w, mine, start, 30);
    a.camp!.sick = 0.5;
    w.end = 10;
    w.winner = "none";
    armiesRealmDay(realm, 10);
    expect(a.status).toBe("disbanded");
    expect(epidemicsOf(realm).outbreaks.some((o) => o.camp === a.id && o.site === start)).toBe(true);
  });

  it("camp fever dies down even in the most crowded place in winter: it never smoulders for years (outbreaks-burn-out)", () => {
    const { realm } = setup();
    const big = Object.values(realm.settlements).sort((a, b) => b.population - a.population)[0]!;
    // As packed and filthy as a place can be.
    big.care = 0;
    // Start it in winter, with a big flare.
    const winter = Math.round(config.daysPerYear * 0.9);
    const o = seedOutbreak(realm, big.id, CAMP_DISEASE, winter, { via: "a test camp" }, 40)!;
    for (let d = winter + 1; d < winter + config.daysPerYear && o.ended === undefined; d++) epidemicsDay(realm, d);
    expect(o.ended).toBeDefined();
    expect(o.ended! - o.since).toBeLessThan(config.daysPerYear);
  });
});

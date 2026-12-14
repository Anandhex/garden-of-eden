import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { parseDeath } from "../src/game/people/death.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { declareWar } from "../src/game/realm/diplomacy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { totalCoin } from "../src/game/realm/ledger.js";
import { armiesSeen } from "../src/game/realm/view.js";
import { setPolicy } from "../src/game/realm/policy.js";
import { pickStartSite } from "../src/game/realm/start.js";
import type { Realm, War } from "../src/game/realm/types.js";
import { armiesRealmDay, peekArmies, soldiersSiteDay, type SoldierData, type WarDeadData } from "../src/game/war/armies.js";
import { campaignDay, campOfArmy } from "../src/game/war/campaign.js";
import { PAY_EVERY, type PensionData } from "../src/game/war/pay.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";

/**
 * N55's last parts (war/pay.ts): sellswords hired from places outside the war, wages sent home through the ledger, loot, pensions, camp
 * fever and memorials. Every soldier is a real row with a record.
 */
beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.armies = true;
});

function setup(seed = 1): { realm: Realm; store: WorldStore; ctx: LifeCtx; start: string; mine: string; w: War } {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const ctx: LifeCtx = { realm, store };
  const start = pickStartSite(realm, realm.seed);
  const mine = realm.settlements[start]!.kingdom!;
  const foe = Object.keys(realm.kingdoms).find((k) => k !== mine)!;
  // The foe's capital is rich: it will hire.
  realm.settlements[realm.kingdoms[foe]!.capital]!.treasury = 2000;
  const w = declareWar(realm, [`k:${foe}`], [`k:${mine}`], 3, "a test war");
  return { realm, store, ctx, start, mine, w };
}

describe("N55: mercenaries and wages", () => {
  it("a rich crown hires sellswords from places outside the war: real rows with soldier records, paid through the ledger", () => {
    const { realm, store, ctx, w } = setup();
    const coin0 = totalCoin(realm);
    armiesRealmDay(realm, 3);
    const a = peekArmies(realm).find((x) => x.war === w.id && x.side === "attackers")!;
    expect(a.hire).toBeDefined();
    const sites = Object.keys(a.hire!);
    expect(sites.length).toBeGreaterThan(0);
    for (const s of sites) {
      const k = realm.settlements[s]!.kingdom;
      expect([...w.attackers, ...w.defenders]).not.toContain(`k:${k}`);
    }
    const hired = sites.flatMap((s) => soldiersSiteDay(ctx, { site: s, deaths: [] }, 4).hired);
    expect(hired.length).toBeGreaterThan(0);
    for (const id of hired) {
      const r = store.people.get(id)!;
      const sol = store.records.get<SoldierData>(`soldier:${id}:${w.id}`)!;
      expect(r.away).toContain(sol.data.army);
      expect(sol.data.how).toBe("mercenary");
      expect(sol.data.wage).toBeGreaterThan(0);
    }
    // Coin moved, never made.
    expect(totalCoin(realm)).toBe(coin0);
    // The player sees their own kingdom's army on the realm map, and not a far one they have no word of.
    const capId = realm.kingdoms[a.party.slice(2)]!.capital;
    expect(armiesSeen(realm, capId).some((x) => x.id === a.id)).toBe(true);
    // Pay day: wages leave the capital for the soldiers' home places.
    const caps = peekArmies(realm).filter((x) => x.war === w.id).map((x) => realm.settlements[realm.kingdoms[x.party.slice(2)]!.capital]!);
    const before = caps.reduce((n, c) => n + c.treasury, 0);
    const day = 4 * PAY_EVERY();
    for (const s of sites) soldiersSiteDay(ctx, { site: s, deaths: [] }, day);
    expect(caps.reduce((n, c) => n + c.treasury, 0)).toBeLessThan(before);
    expect(totalCoin(realm)).toBe(coin0);
    // An empty treasury: the sellswords are owed, and after two pay days unpaid they walk off home.
    for (const c of caps) c.treasury = 0;
    const walked: string[] = [];
    for (let d = day + PAY_EVERY(); d <= day + 3 * PAY_EVERY(); d += PAY_EVERY()) for (const s of sites) walked.push(...soldiersSiteDay(ctx, { site: s, deaths: [] }, d).deserted);
    const merc = hired.filter((id) => store.records.get<SoldierData>(`soldier:${id}:${w.id}`)!.data.status === "serving");
    expect(walked.length).toBeGreaterThan(0);
    expect(merc).toHaveLength(0);
    for (const id of walked) expect(store.people.get(id)!.away).toBeNull();
  });
});

describe("N55: camp fever, pensions, memorials", () => {
  it("a camp that sits hungry grows sick; its soldiers die of fever as war dead, never as plague", () => {
    const { realm, store, ctx, start, mine, w } = setup();
    armiesRealmDay(realm, 3);
    const a = peekArmies(realm).find((x) => x.war === w.id && x.party === `k:${mine}`)!;
    a.levy[start] = 40;
    soldiersSiteDay(ctx, { site: start, deaths: [] }, 3);
    a.status = "fighting";
    const c = campOfArmy(a)!;
    c.arrived = true;
    c.supply = 0;
    c.pos = { x: -10_000, y: -10_000 };
    for (let d = 4; d < 20; d++) campaignDay(realm, d, () => null);
    expect(c.sick).toBeGreaterThanOrEqual(0.3);
    c.sick = 0.5;
    const fever: string[] = [];
    for (let d = 20; d < 60 && fever.length === 0; d++) fever.push(...soldiersSiteDay(ctx, { site: start, deaths: [] }, d).fever);
    expect(fever.length).toBeGreaterThan(0);
    const rec = parseDeath(store.people.get(fever[0]!)!.death)!;
    expect(rec.cause).toBe("illness");
    expect(rec.war).toBe(w.id);
    expect(store.records.get<WarDeadData>(`wardead:${fever[0]}`)!.data.cause).toBe("camp_disease");
  });

  it("the fallen's widow gets a pension where the law grants it, and after the peace the place raises a memorial naming them", () => {
    const { realm, store, ctx, start, mine, w } = setup();
    setPolicy(realm, mine, "war_pensions", "widows", 3, "a test");
    armiesRealmDay(realm, 3);
    const a = peekArmies(realm).find((x) => x.war === w.id && x.party === `k:${mine}`)!;
    a.levy[start] = 40;
    soldiersSiteDay(ctx, { site: start, deaths: [] }, 3);
    // A married soldier falls in battle (a fresh realm's rows have no marriages yet: wed one).
    const sol = store.records.list<SoldierData>("soldier", (s) => s.data.war === w.id && s.site === start)[0]!;
    const wife = (store.people.loadSite(start, "full") as PersonRow[]).find((x) => x.gender === "female" && x.death === null && x.job !== "child" && !x.spouse)!;
    store.people.update(sol.a!, { spouse: wife.id });
    store.people.update(wife.id, { spouse: sol.a! });
    const r = store.people.get(sol.a!)!;
    const record = { cause: "battle" as const, day: 5, site: start, event: `battle:5:${start}`, war: w.id, side: "defenders" as const };
    store.people.update(r.id, { death: JSON.stringify(record) });
    w.battles.push({ day: 5, at: start, winner: "attackers", losses: 1, text: "" });
    const out = soldiersSiteDay(ctx, { site: start, deaths: [{ id: r.id, name: r.name, record }] as never }, 5);
    expect(out.fallen).toContain(r.id);
    expect(out.pensions).toEqual([wife.id]);
    const pension = store.records.get<PensionData>(`pension:${r.id}`)!;
    expect(pension.a).toBe(wife.id);
    // Paid each season from the crown.
    const season = Math.max(4, Math.round(config.daysPerYear / 4));
    const payDay = Math.ceil(6 / season) * season;
    soldiersSiteDay(ctx, { site: start, deaths: [] }, payDay);
    expect(store.records.get<PensionData>(pension.id)!.data.paid).toBeGreaterThan(0);
    // The peace, and two days on, a memorial with their name.
    w.end = payDay + 1;
    w.winner = "attackers";
    soldiersSiteDay(ctx, { site: start, deaths: [] }, w.end + 1);
    const m = soldiersSiteDay(ctx, { site: start, deaths: [] }, w.end + 2);
    expect(m.memorials).toHaveLength(1);
    const mark = store.marks.of(start).get(m.memorials[0]!)!;
    expect(mark.kind).toBe("memorial");
    expect(mark.label).toContain(r.name);
  });
});

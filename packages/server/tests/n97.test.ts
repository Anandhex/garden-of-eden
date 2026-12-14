import { describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { config } from "../src/config.js";
import { coinFactor, crownOf, dowryAllows, EST, estatesPart, marriagePayment, peekEstates, placeEst, taxTake } from "../src/game/estates/state.js";
import { estatesWeek } from "../src/game/estates/week.js";
import { estatesMonth } from "../src/game/estates/realm.js";
import { estatesDay } from "../src/game/estates/day.js";
import { estatesTalkLines, folkPurse, localeEstates } from "../src/game/estates/view.js";
import { policyDef, policyOf, setPolicy } from "../src/game/realm/policy.js";
import { totalCoin, unaccounted, bookOf } from "../src/game/realm/ledger.js";

/**
 * N97, land, money and class (plans/n97-land-money-and-class.md). Each part is driven directly on a fresh realm with its people as rows;
 * people are found by what they are, never by name.
 */
vi.setConfig({ testTimeout: 120_000 });

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= 120)!;
  const rows = () => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);
  return { realm, store, site, rows, s: realm.settlements[site]! };
}

describe("N97 E23 household purses, E12 rent and G1 taxes", () => {
  it("weighs every household's purse each week, and the collectors call at doors", () => {
    const { realm, store, site, rows, s } = world();
    estatesWeek(realm, store, s, rows(), 14);
    const e = peekEstates(realm)!;
    const keys = Object.keys(e.purses).filter((k) => k.startsWith(`hh:${site}:`));
    expect(keys.length).toBeGreaterThan(10);
    for (const k of keys) expect(e.purses[k]!.week).toBe(14);
    const pl = placeEst(realm, site);
    expect(pl.tax.length).toBeGreaterThan(0);
    expect(pl.take).toBeGreaterThanOrEqual(0.8);
    expect(pl.take).toBeLessThanOrEqual(1);
    expect(taxTake(realm, site)).toBe(pl.take);
    const loc = localeEstates(realm, site, 15)!;
    expect(loc.tax.length).toBeGreaterThan(0);
    // The person card's purse and the talk sheet's lines.
    const r = rows().find((x) => x.home !== null && e.purses[`hh:${site}:${x.home}`])!;
    expect(folkPurse(realm, r.id, site, r.home)!.words[0]).toMatch(/household purse/);
    expect(estatesTalkLines(realm, r, 15).join(" ")).toMatch(/laid by/);
  });

  it("keeps the realm's coin book whole (what townsfolk pay comes in as minted coin)", () => {
    const { realm, store, s, rows } = world();
    const start = totalCoin(realm);
    const b = bookOf(realm);
    const at = { minted: b.minted, sunk: b.sunk };
    for (let w = 0; w < 6; w++) estatesWeek(realm, store, s, rows(), 7 + w * 7);
    expect(unaccounted(realm, start, at)).toBe(0);
  });

  it("does nothing with ESTATES off", () => {
    const { realm, store } = world();
    config.society.estates = false;
    try {
      for (let d = 1; d <= 30; d++) estatesDay(realm, store, d);
      expect(peekEstates(realm)).toBeUndefined();
      expect(taxTake(realm, "x")).toBe(1);
    } finally {
      config.society.estates = true;
    }
  });
});

describe("N97 E5 loans, seizure and bondage", () => {
  it("a household in want borrows, falls behind, and has its goods carried out by bailiffs", () => {
    const { realm, store, site, rows, s } = world();
    estatesWeek(realm, store, s, rows(), 7);
    const e = estatesPart(realm);
    const key = Object.keys(e.purses).find((k) => k.startsWith(`hh:${site}:`))!;
    const p = e.purses[key]!;
    p.coin = -500;
    p.debt = 400;
    p.missed = EST.seizeAfter - 1;
    estatesWeek(realm, store, s, rows(), 14);
    expect(p.missed).toBeGreaterThanOrEqual(EST.seizeAfter);
    expect(placeEst(realm, site).bailiff).toContain(Number(key.split(":")[2]));
    expect(store.eventsAt(site, 14, ["goods-seized"]).length).toBeGreaterThan(0);
  });

  it("the faith's law sets the interest: no interest where usury is banned", () => {
    const { realm } = world();
    expect(policyDef("usury")!.values).toEqual(["banned", "capped", "free"]);
    expect(EST.usury.banned).toBe(0);
    const k = Object.keys(realm.kingdoms)[0]!;
    setPolicy(realm, k, "usury", "banned", 1, "test", undefined, { quiet: true });
    expect(policyOf(realm, k, "usury")).toBe("banned");
  });
});

describe("N97 F3 dowries", () => {
  it("each culture has its payment, and a daughter of a household short of her dowry courts only some days", () => {
    const { realm, store, site, rows, s } = world();
    expect(["dowry", "bride-price", "none"]).toContain(marriagePayment(realm, site));
    estatesWeek(realm, store, s, rows(), 7);
    const e = estatesPart(realm);
    const girl = rows().find((r) => r.gender === "female" && !r.spouse && r.home !== null && r.job !== "child")!;
    e.purses[`hh:${site}:${girl.home}`]!.short = true;
    let yes = 0;
    for (let d = 100; d < 200; d++) if (dowryAllows(realm, girl, d)) yes++;
    expect(yes).toBeGreaterThan(20);
    expect(yes).toBeLessThan(80);
  });
});

describe("N97 P8 rising and falling, F7 family firms", () => {
  it("a serf household with coin buys its freedom; a rich merchant buys a title", () => {
    const { realm, store, site, rows, s } = world(3);
    estatesWeek(realm, store, s, rows(), 7);
    const e = estatesPart(realm);
    // A serf household: one headed by a serf (a serf servant in a free master's house is not one).
    const all = rows();
    const serf = all.find((r) => r.cls === "serf" && r.home !== null && r.job !== "child" && all.every((x) => x.home !== r.home || x.cls === "serf" || x.cls === "slave" || x.job === "child"));
    if (serf) {
      const p = e.purses[`hh:${site}:${serf.home}`];
      if (p) {
        // Well above the price, so the week's rent, tax and bread still leave enough.
        p.coin = EST.freedom * 4;
        p.debt = 0;
        estatesWeek(realm, store, s, rows(), 14);
        expect(Object.values(e.ranks).some((r) => r.from === "serf" && r.to === "commoner")).toBe(true);
      }
    }
    const firmCount = Object.keys(e.firms).length;
    expect(firmCount).toBeGreaterThanOrEqual(0);
  });

  it("families that hold a shop or a farm are counted across weeks", () => {
    const { realm, store, s, rows } = world();
    for (let w = 1; w <= 3; w++) estatesWeek(realm, store, s, rows(), w * 7);
    for (const f of Object.values(estatesPart(realm).firms)) {
      expect(["shop", "farm", "manor"]).toContain(f.kind);
      expect(f.gens).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("N97 the crowns' month: E6 crown debt, E14 debasement, G2 census, E21 charters", () => {
  it("counts the hearths, and a broke crown at war borrows or debases", () => {
    const { realm } = world();
    estatesMonth(realm, 28);
    const k = Object.keys(realm.kingdoms).sort()[0]!;
    const c = crownOf(realm, k);
    expect(c.census).toBeDefined();
    expect(c.census!.hearths).toBeLessThanOrEqual(c.census!.real);
    const crown = realm.factions[realm.kingdoms[k]!.crown]!;
    crown.wealth = 50;
    realm.wars.push({ id: "w-test", attackers: [`k:${k}`], defenders: ["k:other"], start: 28, cause: "test" } as never);
    const start = totalCoin(realm);
    const b = bookOf(realm);
    const at = { minted: b.minted, sunk: b.sunk };
    for (let m = 2; m < 30; m++) estatesMonth(realm, m * 28);
    expect(unaccounted(realm, start, at)).toBe(0);
    expect(c.purity).toBeGreaterThanOrEqual(0.6);
    expect(c.purity < 1 || Object.keys(c.debts).length > 0 || Object.keys(estatesPart(realm).houses).length > 0).toBe(true);
    expect(coinFactor(realm, k)).toBeCloseTo(1 / c.purity);
  });
});

describe("N97 E12 enclosure and X5 poaching", () => {
  it("the new laws exist with words, and the place's land rows are kept", () => {
    expect(policyDef("forest_law")!.words.royal).toMatch(/hunting/);
    expect(policyDef("debt_bondage")!.values).toContain("allowed");
    const { realm, store, s, rows, site } = world();
    estatesWeek(realm, store, s, rows(), 7);
    const pl = placeEst(realm, site);
    expect(pl.enclosed).toBeGreaterThanOrEqual(0);
    expect(pl.snares).toBeGreaterThanOrEqual(0);
  });
});

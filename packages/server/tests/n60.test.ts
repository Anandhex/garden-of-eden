import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { unitFor } from "../src/game/dice.js";
import { abundanceAt, CAPACITY, ecologyOf, gameShare, newRegion, oreYield, packHunger } from "../src/game/ecology/model.js";
import { ecologyDay, natureDay, PROSPECT_AT } from "../src/game/ecology/step.js";
import { advanceRealm } from "../src/game/realm/day.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { pickStartSite } from "../src/game/realm/start.js";
import type { Realm } from "../src/game/realm/types.js";
import { seasonOf } from "../src/game/weather.js";
import { tileOf } from "@garden-of-eden/shared";

/**
 * N60: ecology. Wolves and deer rise and fall out of step; a village that overhunts finds empty woods and wolves at its herds; the start
 * town's mine runs low and its prospectors go looking for more.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.society.ecology = true;
});

const year = () => config.daysPerYear;

describe("N60 step 1: regions and stocks", () => {
  it("gives every standing place a region, with more deer where there's forest", () => {
    const realm = generateRealm(1, 1);
    ecologyDay(realm, 2);
    const eco = ecologyOf(realm);
    for (const s of Object.values(realm.settlements)) if (!s.abandoned && !s.nomadic) expect(eco.regions[s.id], s.id).toBeTruthy();
    expect(CAPACITY.forest.deer).toBeGreaterThan(CAPACITY.plains.deer);
    const forest = Object.values(realm.settlements).find((s) => s.terrain === "forest" && s.kind === "village");
    const plains = Object.values(realm.settlements).find((s) => s.terrain === "plains" && s.kind === "village");
    if (forest && plains) expect(eco.regions[forest.id]!.cap.deer).toBeGreaterThan(eco.regions[plains.id]!.cap.deer);
    // A pack is part of its stock: never more wolves in the pack than on the land.
    for (const p of Object.values(realm.packs)) if (p.species === "wolf") expect(eco.regions[p.near]!.stock.wolves).toBeGreaterThanOrEqual(p.count - 0.001);
  });
});

describe("N60 step 2: the model", () => {
  it("wolves and deer rise and fall out of step (the wolves' peaks come after the deer's)", () => {
    const realm = generateRealm(1, 1);
    const s = Object.values(realm.settlements).find((x) => x.terrain === "forest" && !x.abandoned)!;
    const r = newRegion(realm, s);
    // Out of balance to begin with: plenty of deer, few wolves.
    r.stock.deer = r.cap.deer * 0.9;
    r.stock.wolves = r.cap.wolves * 0.3;
    const deer: number[] = [];
    const wolves: number[] = [];
    for (let d = 1; d <= year() * 6; d++) {
      natureDay(r, unitFor(7, "eco-test", d), { season: seasonOf(d) });
      deer.push(r.stock.deer);
      wolves.push(r.stock.wolves);
    }
    // Both move (no flat line) and stay within bounds (no blow-up).
    const range = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
    expect(range(deer)).toBeGreaterThan(r.cap.deer * 0.1);
    expect(range(wolves)).toBeGreaterThan(r.cap.wolves * 0.1);
    expect(Math.max(...deer)).toBeLessThanOrEqual(r.cap.deer * 1.2);
    expect(Math.max(...wolves)).toBeLessThanOrEqual(r.cap.wolves * 3);
    expect(Math.min(...deer)).toBeGreaterThan(0);
    // The cross-correlation of the two peaks at a positive lag: wolves follow deer.
    const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
    const md = mean(deer);
    const mw = mean(wolves);
    const corr = (lag: number) => {
      let n = 0;
      let sum = 0;
      for (let i = 0; i < deer.length && i + lag < deer.length; i++) {
        if (i + lag < 0) continue;
        sum += (deer[i]! - md) * (wolves[i + lag]! - mw);
        n++;
      }
      return sum / Math.max(1, n);
    };
    let best = 0;
    // Within half a year either way (the seasons repeat every year, so a year's lag is no lag).
    const half = Math.floor(year() / 2);
    for (let lag = -half; lag <= half; lag++) if (corr(lag) > corr(best)) best = lag;
    expect(best).toBeGreaterThan(0);
  });
});

/** A village with a wolf pack in the woods round it. */
function wolfVillage(realm: Realm): string {
  const p = Object.values(realm.packs)
    .filter((x) => x.species === "wolf" && realm.settlements[x.near]?.kind === "village" && !realm.settlements[x.near]?.abandoned)
    .sort((a, b) => a.id.localeCompare(b.id))[0]!;
  return p.near;
}

describe("N60 step 3: people's draws", () => {
  it("a village that overhunts finds empty woods, and wolves at its herds", () => {
    const run = (press: number) => {
      const realm = generateRealm(1, 1);
      const site = wolfVillage(realm);
      ecologyDay(realm, 1);
      ecologyOf(realm).regions[site]!.pressure = press;
      advanceRealm(realm, year() * 2);
      const r = ecologyOf(realm).regions[site]!;
      const attacks = ecologyOf(realm).regions[site]!.attacks ?? 0;
      return { realm, site, r, attacks };
    };
    const normal = run(1);
    const hard = run(12);
    expect(hard.site).toBe(normal.site);
    // Empty woods: the deer near nothing, where the same village hunting as usual still has them.
    expect(hard.r.low!.deer!.share).toBeLessThan(0.1);
    expect(normal.r.stock.deer / normal.r.cap.deer).toBeGreaterThan(0.2);
    expect(gameShare(hard.realm, hard.site)).toBeLessThan(gameShare(normal.realm, normal.site));
    // Wolves at the herds: hungry packs came for the village more often.
    expect(hard.r.hungryAttacks ?? 0).toBeGreaterThan(normal.r.hungryAttacks ?? 0);
    expect(hard.attacks).toBeGreaterThan(normal.attacks);
    expect(hard.r.taken!.deer!).toBeGreaterThan(normal.r.taken!.deer!);
  });

  it("a pack is hungry only when its prey is short", () => {
    const realm = generateRealm(1, 1);
    const site = wolfVillage(realm);
    ecologyDay(realm, 1);
    const r = ecologyOf(realm).regions[site]!;
    const pack = Object.values(realm.packs).find((p) => p.near === site && p.species === "wolf")!;
    r.stock.deer = r.cap.deer * 0.8;
    expect(packHunger(realm, pack)).toBe(0);
    r.stock.deer = r.cap.deer * 0.02;
    expect(packHunger(realm, pack)).toBeGreaterThan(0.8);
  });
});

describe("N60 step 4: light wildlife reads the stocks", () => {
  it("draws fewer deer where the land's deer are few", () => {
    const realm = generateRealm(1, 1);
    const site = wolfVillage(realm);
    ecologyDay(realm, 1);
    const s = realm.settlements[site]!;
    const r = ecologyOf(realm).regions[site]!;
    const at = { x: tileOf(s.pos.x), y: tileOf(s.pos.y) };
    r.stock.deer = r.cap.deer * 0.6;
    expect(abundanceAt(realm, at.x, at.y, { class: "beast" })).toBe(1);
    r.stock.deer = r.cap.deer * 0.1;
    expect(abundanceAt(realm, at.x, at.y, { class: "beast" })).toBeLessThan(0.3);
    // Birds aren't thinned.
    expect(abundanceAt(realm, at.x, at.y, { class: "bird" })).toBe(1);
  });
});

describe("N60 step 5: deposits and prospectors", () => {
  it("the start town's mine runs low and its prospectors go looking for more; worked out, it closes", () => {
    const realm = generateRealm(1, 1);
    const site = pickStartSite(realm, 1);
    const s = realm.settlements[site]!;
    s.buildings.mine = Math.max(1, s.buildings.mine ?? 0);
    ecologyDay(realm, 2);
    const d = ecologyOf(realm).deposits[site]!;
    expect(d).toBeTruthy();
    expect(oreYield(realm, site)).toBe(1);
    // Years of digging later, the ore is nearly down to the prospecting mark.
    d.ore = Math.ceil(d.start * PROSPECT_AT()) + (s.buildings.mine ?? 1) * 2;
    for (let day = 3; day <= 8; day++) ecologyDay(realm, day);
    expect(d.prospecting).toBeDefined();
    expect(ecologyOf(realm).prospects.map((p) => p.site)).toContain(site);
    expect(realm.news.some((n) => n.at === site && /prospectors have gone out/.test(n.text))).toBe(true);
    // The yield falls as the last fifth goes, and an empty mine closes and isn't dug again.
    d.ore = Math.round(d.start * 0.1);
    expect(oreYield(realm, site)).toBeCloseTo(0.5, 1);
    d.ore = 1;
    ecologyDay(realm, 9);
    expect(d.ore).toBe(0);
    expect(d.closed).toBe(9);
    expect(oreYield(realm, site)).toBe(0);
    expect(realm.news.some((n) => n.at === site && /worked out/.test(n.text))).toBe(true);
  });
});

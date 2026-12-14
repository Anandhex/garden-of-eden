import { tileOf } from "@garden-of-eden/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { unitFor } from "../src/game/dice.js";
import { abundanceAt, CATCHMENT, ecologyOf, newRegion, regionAtPoint, regionIdAt, treeDensityAt } from "../src/game/ecology/model.js";
import { ecologyDay, GROUP_OF_SPECIES, natureDay, playerTake } from "../src/game/ecology/step.js";
import { residents } from "../src/game/realm/figures.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { pickStartSite } from "../src/game/realm/start.js";
import { seasonOf } from "../src/game/weather.js";

/**
 * N60, what the first cut left: boar and fox stocks, regions of chunks with wild cells beyond a day's walk, the player's kills and
 * gatherings drawing the stocks, the tree density, and miners moving on when a seam runs out.
 */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

beforeEach(() => {
  config.realm = true;
  config.society.ecology = true;
});

const year = () => config.daysPerYear;
const at = (realm: ReturnType<typeof generateRealm>, id: string) => ({ x: tileOf(realm.settlements[id]!.pos.x), y: tileOf(realm.settlements[id]!.pos.y) });

describe("N60 rest: boar and fox stocks", () => {
  it("every land keeps boar and foxes, and a pack of boars is part of the boar stock", () => {
    const realm = generateRealm(1, 1);
    ecologyDay(realm, 2);
    for (const r of Object.values(ecologyOf(realm).regions)) {
      expect(r.cap.boar, r.site).toBeGreaterThan(0);
      expect(r.cap.foxes, r.site).toBeGreaterThan(0);
      expect(r.stock.boar).toBeGreaterThanOrEqual(0);
    }
    for (const p of Object.values(realm.packs)) if (p.species === "boar") expect(ecologyOf(realm).regions[p.near]!.stock.boar).toBeGreaterThanOrEqual(p.count - 0.001);
  });

  it("foxes follow the small game: they rise and fall, never blow up, and the game doesn't vanish", () => {
    const realm = generateRealm(1, 1);
    const s = Object.values(realm.settlements).find((x) => x.terrain === "plains" && !x.abandoned)!;
    const r = newRegion(realm, s);
    r.stock.small_game = r.cap.small_game * 0.9;
    r.stock.foxes = r.cap.foxes * 0.2;
    const foxes: number[] = [];
    const game: number[] = [];
    for (let d = 1; d <= year() * 5; d++) {
      natureDay(r, unitFor(5, "eco-test", d), { season: seasonOf(d) });
      foxes.push(r.stock.foxes);
      game.push(r.stock.small_game);
    }
    expect(Math.max(...foxes) - Math.min(...foxes)).toBeGreaterThan(r.cap.foxes * 0.05);
    expect(Math.max(...foxes)).toBeLessThanOrEqual(r.cap.foxes * 1.8 + 0.01);
    expect(Math.min(...game)).toBeGreaterThan(r.cap.small_game * 0.02);
  });

  it("a land saved before boar and foxes were modelled is filled in on the next day", () => {
    const realm = generateRealm(1, 1);
    ecologyDay(realm, 2);
    const r = Object.values(ecologyOf(realm).regions)[0]!;
    delete (r.stock as Partial<typeof r.stock>).boar;
    delete (r.cap as Partial<typeof r.cap>).foxes;
    ecologyDay(realm, 3);
    expect(Number.isFinite(r.stock.boar)).toBe(true);
    expect(r.cap.foxes).toBeGreaterThan(0);
    expect(Number.isFinite(r.stock.foxes)).toBe(true);
  });
});

describe("N60 rest: regions of chunks", () => {
  it("a point near a place is in that place's region; far country is a wild cell", () => {
    const realm = generateRealm(1, 1);
    const id = Object.values(realm.settlements).find((s) => !s.abandoned && !s.nomadic)!.id;
    const p = at(realm, id);
    expect(regionIdAt(realm, p.x + 10, p.y)).toBe(id);
    const far = regionIdAt(realm, p.x + CATCHMENT() * 40, p.y + CATCHMENT() * 40);
    expect(far.startsWith("wild:")).toBe(true);
    // The same cell for neighbouring points, a different one a cell away.
    expect(regionIdAt(realm, p.x + CATCHMENT() * 40 + 5, p.y + CATCHMENT() * 40)).toBe(far);
    expect(regionIdAt(realm, p.x + CATCHMENT() * 40 + 32 * 64 * 2, p.y + CATCHMENT() * 40)).not.toBe(far);
  });

  it("a wild cell is made when the player first draws on it, drawn down, regrown, and left alone otherwise", () => {
    const realm = generateRealm(1, 1);
    ecologyDay(realm, 2);
    const eco = ecologyOf(realm);
    const id = Object.values(realm.settlements).find((s) => !s.abandoned && !s.nomadic)!.id;
    const p = at(realm, id);
    const x = p.x + CATCHMENT() * 40;
    const y = p.y + CATCHMENT() * 40;
    expect(regionAtPoint(realm, x, y)).toBeUndefined();
    expect(playerTake(realm, x, y, "deer", 1)).toBeNull(); // no terrain, nothing made
    const share = playerTake(realm, x, y, "deer", 5, "forest")!;
    const w = regionAtPoint(realm, x, y)!;
    expect(w.wild?.terrain).toBe("forest");
    expect(share).toBeLessThan(1);
    expect(w.draws["player"]).toBe(5);
    const before = w.stock.deer;
    playerTake(realm, x, y, "deer", before * 0.9, "forest");
    const low = w.stock.deer;
    expect(low).toBeLessThan(before * 0.2);
    for (let d = 3; d <= 3 + year(); d++) ecologyDay(realm, d);
    expect(w.stock.deer).toBeGreaterThan(low);
    expect(Object.keys(eco.wild ?? {})).toEqual([w.site]);
  });
});

describe("N60 rest: the player's draws", () => {
  it("a kill at a place's land comes off that land's stock, the nearer to the cull the emptier the woods look", () => {
    const realm = generateRealm(1, 1);
    ecologyDay(realm, 2);
    const id = Object.values(realm.settlements).find((s) => s.terrain === "forest" && !s.abandoned && !s.nomadic)!.id;
    const r = ecologyOf(realm).regions[id]!;
    const p = at(realm, id);
    const before = r.stock.deer;
    playerTake(realm, p.x, p.y, GROUP_OF_SPECIES.red_deer!, 3);
    expect(r.stock.deer).toBeCloseTo(before - 3, 1);
    expect(r.draws["player"]).toBe(3);
    expect(r.taken!.deer!).toBeGreaterThanOrEqual(3);
    // Hunted bare, the light wildlife draws almost nothing there.
    playerTake(realm, p.x, p.y, "deer", r.stock.deer);
    expect(abundanceAt(realm, p.x, p.y, { class: "beast" })).toBe(0);
  });

  it("boar, foxes, herbs and fish can be taken too", () => {
    const realm = generateRealm(1, 1);
    ecologyDay(realm, 2);
    const id = Object.values(realm.settlements).find((s) => !s.abandoned && !s.nomadic)!.id;
    const p = at(realm, id);
    const r = ecologyOf(realm).regions[id]!;
    for (const g of ["boar", "foxes", "herbs", "fish"] as const) {
      const was = r.stock[g];
      playerTake(realm, p.x, p.y, g, 0.5);
      expect(r.stock[g], g).toBeLessThanOrEqual(was);
    }
    expect(GROUP_OF_SPECIES.boar).toBe("boar");
    expect(GROUP_OF_SPECIES.fox).toBe("foxes");
  });
});

describe("N60 rest: tree density", () => {
  it("thins as the land's timber is cut, and is 1 without the ecology", () => {
    const realm = generateRealm(1, 1);
    const id = Object.values(realm.settlements).find((s) => !s.abandoned && !s.nomadic)!.id;
    const p = at(realm, id);
    expect(treeDensityAt(realm, p.x, p.y)).toBe(1);
    ecologyDay(realm, 2);
    const r = ecologyOf(realm).regions[id]!;
    r.stock.timber = r.cap.timber;
    expect(treeDensityAt(realm, p.x, p.y)).toBe(1);
    r.stock.timber = r.cap.timber * 0.4;
    const mid = treeDensityAt(realm, p.x, p.y);
    expect(mid).toBeLessThan(1);
    r.stock.timber = 0;
    expect(treeDensityAt(realm, p.x, p.y)).toBe(0.2);
    expect(mid).toBeGreaterThan(0.2);
  });
});

describe("N60 rest: miners move on", () => {
  it("when a seam runs out its miners (named figures) take other work or go to another mine, once", () => {
    const realm = generateRealm(1, 1);
    const site = pickStartSite(realm, 1);
    const s = realm.settlements[site]!;
    s.buildings.mine = Math.max(1, s.buildings.mine ?? 0);
    // Another place with a mine still giving ore, nearest first.
    const other = Object.values(realm.settlements).filter((o) => o.id !== site && !o.abandoned && !o.nomadic).sort((a, b) => Math.hypot(a.pos.x - s.pos.x, a.pos.y - s.pos.y) - Math.hypot(b.pos.x - s.pos.x, b.pos.y - s.pos.y))[0]!;
    other.buildings.mine = Math.max(1, other.buildings.mine ?? 0);
    const folk = residents(realm, site).filter((f) => f.role !== "beast" && f.role !== "village head").slice(0, 8);
    expect(folk.length).toBeGreaterThan(3);
    for (const f of folk) f.role = "miner";
    const ids = folk.map((f) => f.id);
    const figuresBefore = Object.keys(realm.figures).length;
    ecologyDay(realm, 2);
    const d = ecologyOf(realm).deposits[site]!;
    d.ore = 1;
    ecologyDay(realm, 3);
    expect(d.closed).toBe(3);
    expect(d.movedOn).toBeDefined();
    expect(d.movedOn!.elsewhere + d.movedOn!.here).toBe(folk.length);
    for (const id of ids) {
      const f = realm.figures[id]!;
      expect(f.role).not.toBe("miner");
      expect(f.alive).toBe(true);
      if (f.home === other.id) expect(unitFor(realm.seed, "miner-moves", id, 3)).toBeLessThan(0.5);
      else expect(f.home).toBe(site);
    }
    expect(d.movedOn!.elsewhere).toBe(ids.filter((id) => realm.figures[id]!.home === other.id).length);
    expect(realm.news.some((n) => n.at === site && /worked out/.test(n.text) && /miners have/.test(n.text))).toBe(true);
    // Nobody made up, and it isn't done twice.
    expect(Object.keys(realm.figures).length).toBe(figuresBefore);
    const moved = { ...d.movedOn! };
    ecologyDay(realm, 4);
    expect(d.movedOn).toEqual(moved);
  });
});

describe("N60 rest: determinism", () => {
  it("the same seed gives the same stocks, wild cells and miners", () => {
    const run = () => {
      const realm = generateRealm(2, 1);
      ecologyDay(realm, 2);
      const id = Object.values(realm.settlements).find((s) => !s.abandoned && !s.nomadic)!.id;
      const p = at(realm, id);
      playerTake(realm, p.x + CATCHMENT() * 40, p.y + CATCHMENT() * 40, "deer", 2, "hills");
      for (let d = 3; d < 40; d++) ecologyDay(realm, d);
      return JSON.stringify(ecologyOf(realm));
    };
    expect(run()).toBe(run());
  });
});

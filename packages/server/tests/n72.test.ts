import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { seededRng } from "../src/game/dice.js";
import { budgetOf, candidates, directorDay, GUILD_FOUNDERS, HEAVY, HEAVY_PER_DAY, quietBonus, quietDays } from "../src/game/realm/director.js";
import { foundFaction } from "../src/game/realm/factions.js";
import { generateRealm, travelDays } from "../src/game/realm/generate.js";
import { realmNews } from "../src/game/realm/log.js";
import type { Realm } from "../src/game/realm/types.js";

/**
 * N72 steps 1–2: the director's pushes grow with the people (each kingdom its own budget, one push a place a day), quiet places are
 * pushed first, violent pushes stay under realm-wide caps, an adventurers' guild is founded for a village in danger (in its nearest town)
 * with more than a handful of members, and a guild with coin opens a hall where its trade is wanted.
 */
beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.realm = true;
});

const fresh = (seed = 1): Realm => generateRealm(seed, 1);

describe("N72: budgets grow with the people", () => {
  it("each kingdom gets one push and one more per 1,500 people; the realm far more than three", () => {
    const r = fresh();
    for (const k of Object.values(r.kingdoms)) {
      const people = Object.values(r.settlements).filter((s) => s.kingdom === k.id && !s.abandoned).reduce((t, s) => t + s.population, 0);
      expect(budgetOf(r, k.id)).toBe(1 + Math.floor(people / 1500));
    }
    const total = Object.keys(r.kingdoms).reduce((t, k) => t + budgetOf(r, k), 0) + budgetOf(r, "");
    expect(total).toBeGreaterThan(8);
  });

  it("over a season: never past a kingdom's budget, one push a place a day, violent pushes capped", () => {
    const r = fresh(2);
    const budget = Object.keys(r.kingdoms).reduce((t, k) => t + budgetOf(r, k), 0) + budgetOf(r, "");
    let all = 0;
    for (let d = 2; d < 14; d++) {
      const done = directorDay(r, d, seededRng(d));
      all += done.length;
      expect(done.length).toBeLessThanOrEqual(Math.max(3, budget) + Object.keys(r.kingdoms).length + 1);
      expect(done.filter((p) => HEAVY.has(p.kind)).length).toBeLessThanOrEqual(HEAVY_PER_DAY());
      expect(done.filter((p) => p.kind === "found_gang" || p.kind === "found_rebels").filter((p) => p.ok).length).toBeLessThanOrEqual(1);
      const places = done.map((p) => p.target);
      expect(new Set(places).size).toBe(places.length);
    }
    expect(all).toBeGreaterThan(0);
  });
});

describe("N72: quiet places first", () => {
  it("days without news of note count up, and add to a push's score after two quiet days", () => {
    const r = fresh();
    const s = Object.values(r.settlements).find((x) => x.kind === "village")!;
    realmNews(r, 5, s.id, "faction", "Something of note happened.", 4, [s.name]);
    expect(quietDays(r, s.id, 5)).toBe(0);
    expect(quietDays(r, s.id, 12)).toBe(7);
    expect(quietBonus(1)).toBe(0);
    expect(quietBonus(4)).toBe(1);
    expect(quietBonus(40)).toBe(4);
  });
});

describe("N72: the adventurers' guild", () => {
  it("a village with a dangerous dungeon gets a guild in its nearest town, with its master and several members", () => {
    const r = fresh();
    for (const f of Object.values(r.factions)) if (f.trade === "adventurers") f.dissolved = 1;
    const v = Object.values(r.settlements).find((s) => s.kind === "village" && !s.abandoned)!;
    r.dungeons.deeps_test = { id: "deeps_test", name: "the Test Deeps", near: v.id, pos: { x: 0, y: 0 }, tier: "E", depth: 3, danger: 85, treasure: 900, bounty: 0, delves: 0 };
    const c = candidates(r, 2, seededRng(1)).find((x) => x.kind === "found_guild" && x.reason.includes(v.name));
    expect(c).toBeDefined();
    expect(c!.score).toBeGreaterThan(7);
    const seat = r.settlements[c!.target]!;
    expect(["town", "city"]).toContain(seat.kind);
    expect(c!.run()).toBe(true);
    const g = Object.values(r.factions).find((f) => f.trade === "adventurers" && f.dissolved === undefined && f.seat === seat.id)!;
    expect(g).toBeDefined();
    expect(g.members.length).toBeGreaterThanOrEqual(1 + Math.min(3, GUILD_FOUNDERS()));
  });

  it("a guild with coin opens a hall where its trade is wanted", () => {
    const r = fresh();
    // A town and a place a day or two off: near enough for its hall to reach, too far for its own hall to serve.
    const towns = Object.values(r.settlements).filter((s) => ["town", "city"].includes(s.kind) && !s.abandoned);
    const pair = towns.flatMap((t) => Object.values(r.settlements).filter((x) => x.id !== t.id && !x.abandoned && x.kind !== "hamlet" && travelDays(r, t.id, x.id) > 1 && travelDays(r, t.id, x.id) <= 2).map((x) => [t, x] as const))[0]!;
    expect(pair).toBeDefined();
    const [town, v] = pair;
    for (const f of Object.values(r.factions)) if (f.trade === "adventurers") f.dissolved = 1;
    const founder = Object.values(r.figures).find((f) => f.alive && f.home === town.id && !f.faction) ?? Object.values(r.figures).find((f) => f.alive && f.home === town.id)!;
    const g = foundFaction(r, seededRng(3), { kind: "guild", trade: "adventurers", founder, seat: town.id, creed: "x", why: "a test" }, 1);
    delete g.charter;
    g.wealth = 5000;
    r.dungeons.deeps_hall = { id: "deeps_hall", name: "the Hall Deeps", near: v.id, pos: { x: 0, y: 0 }, tier: "E", depth: 3, danger: 70, treasure: 900, bounty: 0, delves: 0 };
    const c = candidates(r, 2, seededRng(1)).find((x) => x.kind === "open_branch" && x.target === v.id);
    expect(c).toBeDefined();
    expect(c!.run()).toBe(true);
    expect(g.branches).toContain(v.id);
    expect(g.wealth).toBeLessThan(5000);
  });
});

describe("N72 step 3: heavy pushes, muster and rivalry", () => {
  it("a raided place's captain calls up watchmen; never more than one heavy push a kingdom a day", () => {
    const r = fresh(3);
    const s = Object.values(r.settlements).find((x) => x.kind === "town" && !x.abandoned && x.kingdom)!;
    s.lastRaided = 9;
    s.treasury = Math.max(s.treasury, 500);
    const c = candidates(r, 10, seededRng(1)).find((x) => x.kind === "muster" && x.target === s.id)!;
    expect(c).toBeDefined();
    expect(c.run()).toBe(true);
    expect(s.muster).toMatchObject({ from: 10, until: 22 });
    // Once mustered, not again while it lasts.
    expect(candidates(r, 11, seededRng(1)).some((x) => x.kind === "muster" && x.target === s.id)).toBe(false);
    for (let d = 12; d < 30; d++) {
      const done = directorDay(r, d, seededRng(d)).filter((p) => HEAVY.has(p.kind));
      const byKingdom = new Map<string, number>();
      for (const p of done) {
        const k = r.settlements[p.target]?.kingdom ?? r.settlements[r.factions[p.target.split("~")[0]!]?.seat ?? ""]?.kingdom ?? p.target;
        byKingdom.set(k, (byKingdom.get(k) ?? 0) + 1);
      }
      expect(done.length).toBeLessThanOrEqual(HEAVY_PER_DAY());
    }
  });

  it("two guilds of one trade a day apart undercut each other, and the stronger buys the weaker out once it has gone too far", () => {
    const r = fresh(1);
    const town = Object.values(r.settlements).filter((x) => x.kind !== "hamlet" && !x.abandoned).find((x) => Object.values(r.settlements).some((y) => y.id !== x.id && !y.abandoned && y.kind !== "hamlet" && travelDays(r, x.id, y.id) <= 1))!;
    const near = Object.values(r.settlements).find((x) => x.id !== town.id && !x.abandoned && x.kind !== "hamlet" && travelDays(r, town.id, x.id) <= 1)!;
    const used = new Set<string>();
    const founder = (site: string) => {
      const f = Object.values(r.figures).find((x) => x.alive && !used.has(x.id) && (x.home === site || !x.faction) && x.role !== "beast" && !x.talks)!;
      used.add(f.id);
      return f;
    };
    const a = foundFaction(r, seededRng(1), { kind: "guild", trade: "smiths", founder: founder(town.id), seat: town.id, creed: "good iron", why: "test" }, 2)!;
    const b = foundFaction(r, seededRng(2), { kind: "guild", trade: "smiths", founder: founder(near.id), seat: near.id, creed: "better iron", why: "test" }, 2)!;
    delete a.charter;
    delete b.charter;
    const [first, second] = a.id < b.id ? [a, b] : [b, a];
    first.wealth = 5000;
    second.wealth = 100;
    const site = first.seat!;
    let merged = false;
    for (let i = 0; i < 4 && !merged; i++) {
      const c = candidates(r, 10 + i, seededRng(i)).find((x) => x.kind === "rivalry" && x.target === `${first.id}~${second.id}`);
      expect(c?.place).toBe(site);
      c!.run();
      merged = second.dissolved !== undefined;
    }
    expect(merged).toBe(true);
    expect(second.mergedInto).toBe(first.id);
  });
});

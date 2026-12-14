import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import type { PlayerState } from "../src/npc/types.js";
import { seededRng } from "../src/game/dice.js";
import { cultureOfKingdom } from "../src/game/culture/model.js";
import { declareWarOn, suePeace, warRefusal } from "../src/game/kingdoms/court.js";
import { cultureYear, distinctness, GROW_YEARS } from "../src/game/kingdoms/culture.js";
import { candidates, foundKingdom, HELD_OUT, NEEDS } from "../src/game/kingdoms/day.js";
import { leagueOf, leaguesWeek } from "../src/game/kingdoms/league.js";
import { kingdomsOf, noteBirth } from "../src/game/kingdoms/model.js";
import { unionOf, unionsYear, UNION } from "../src/game/kingdoms/union.js";
import type { Marriage } from "../src/game/realm/crowns.js";
import { declareWar, endWar, sign, warOf } from "../src/game/realm/diplomacy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { travelDays } from "../src/game/realm/generate.js";
import { breakAway } from "../src/game/realm/politics.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";

/** N64 rest: leagues of free places, a culture of its own, war and peace from the court, union by royal marriage. */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.society.newKingdoms = true;
  config.society.cultures = true;
  config.maxKingdoms = 12;
});

const year = () => config.daysPerYear;

/** Two towns of one kingdom on a road, broken away together on day 10. */
function twoFree(realm: Realm): { a: Settlement; b: Settlement } {
  const all = Object.values(realm.settlements).filter((x) => x.kingdom && x.kind !== "capital" && !x.way && !x.abandoned).sort((x, y) => x.id.localeCompare(y.id));
  const under = (x: Settlement, id: string): boolean => {
    for (let c: Settlement | undefined = x; c; c = c.liege ? realm.settlements[c.liege] : undefined) if (c.id === id) return true;
    return false;
  };
  for (const a of all) {
    const b = all.find((x) => x !== a && x.kingdom === a.kingdom && !under(x, a.id) && !under(a, x.id) && travelDays(realm, a.id, x.id) <= 1);
    if (!b) continue;
    for (const s of [a, b]) {
      breakAway(realm, s, 10, seededRng(1));
      noteBirth(realm, s.id, "breakaway");
    }
    for (const w of realm.wars) if (w.end === undefined) endWar(realm, w, 20, "defenders", "test");
    return { a, b };
  }
  throw new Error("no two towns on a road");
}

describe("N64 allied free clusters", () => {
  it("free neighbours band into a league with a pact, and together rise as one kingdom through the strongest", () => {
    const realm = generateRealm(1, 1);
    const { a, b } = twoFree(realm);
    leaguesWeek(realm, 28);
    const lg = leagueOf(realm, a.id)!;
    expect(lg).toBeDefined();
    expect(lg.members.sort()).toEqual([a.id, b.id].sort());
    expect(realm.treaties.some((t) => t.kind === "mutual_defense" && t.a.startsWith("s:") && t.b.startsWith("s:"))).toBe(true);
    // Neither is enough alone; together they are.
    for (const s of [a, b]) {
      s.population = Math.ceil(NEEDS.population * 0.6);
      s.treasury = NEEDS.treasury * 0.6;
      s.buildings.walls = 1;
      realm.figures[s.leader!]!.renown = NEEDS.renown + 10;
    }
    a.population += 5;
    const day = 10 + HELD_OUT() + 7;
    const seatIds = candidates(realm, day).map((s) => s.id);
    expect(seatIds).toEqual([a.id]);
    const k = foundKingdom(realm, a, day);
    expect(b.kingdom).toBe(k.id);
    expect(b.liege).toBe(a.id);
    expect(lg.ended?.how).toBe("kingdom");
    expect(leagueOf(realm, b.id)).toBeUndefined();
  });

  it("a member that is taken leaves, and a league of one is dissolved", () => {
    const realm = generateRealm(1, 1);
    const { a, b } = twoFree(realm);
    leaguesWeek(realm, 28);
    const lg = leagueOf(realm, a.id)!;
    b.kingdom = Object.keys(realm.kingdoms)[0]!;
    leaguesWeek(realm, 35);
    expect(lg.ended?.how).toBe("dissolved");
    expect(kingdomsOf(realm).leagues?.length).toBe(1);
  });
});

describe("N64 a culture of its own", () => {
  it("a new kingdom writes its own culture and grows it year by year", () => {
    const realm = generateRealm(1, 1);
    const { a } = twoFree(realm);
    a.population = NEEDS.population + 50;
    a.treasury = NEEDS.treasury * 3;
    a.buildings.walls = 1;
    realm.figures[a.leader!]!.renown = NEEDS.renown + 10;
    const day = 100;
    const old = Object.values(realm.kingdoms).find((k) => a.kingdom === null && k.opinion[`free:${a.id}`] !== undefined)!;
    const k = foundKingdom(realm, a, day);
    expect(k.culture).toBe(`c:${k.id}`);
    const c = cultureOfKingdom(realm, k.id)!;
    const parent = cultureOfKingdom(realm, old.id)!;
    expect(c.tongue.id).not.toBe(parent.tongue.id);
    expect(c.customs).toEqual(parent.customs);
    const start = distinctness(realm, k.id);
    for (let y = 1; y <= GROW_YEARS() + 2; y++) cultureYear(realm, day + y * year());
    const g = kingdomsOf(realm).cultures![k.id]!;
    expect(g.grown).toBe(GROW_YEARS());
    expect(g.changes.length).toBeGreaterThanOrEqual(GROW_YEARS() - 2);
    expect(distinctness(realm, k.id)).toBeGreaterThan(start + 2);
    expect(JSON.parse(JSON.stringify(realm.society!.cultures))[`c:${k.id}`].festivals.summer[0]).toBe("Held-Out Day");
  });
});

describe("N64 war and peace from the court", () => {
  const p = { name: "Ann" } as PlayerState;
  function setup() {
    const realm = generateRealm(1, 1);
    const { a } = twoFree(realm);
    a.population = NEEDS.population + 50;
    a.treasury = NEEDS.treasury * 3;
    a.buildings.walls = 1;
    realm.figures[a.leader!]!.renown = NEEDS.renown + 10;
    const k = foundKingdom(realm, a, 100, { player: "Ann" });
    for (const w of realm.wars) if (w.end === undefined) endWar(realm, w, 101, "none", "test");
    const foes = Object.values(realm.kingdoms).filter((x) => x.id !== k.id && !x.fallen);
    return { realm, k, foe: foes[0]!, other: foes[1]! };
  }

  it("declares war, refuses a second, and refuses a sworn ally", () => {
    const { realm, k, foe, other } = setup();
    sign(realm, "marriage_alliance", `k:${k.id}`, `k:${other.id}`, 110, 1000, "test");
    expect(warRefusal(realm, other.id, 110)).toMatch(/sworn/);
    const r = declareWarOn(realm, p, foe.id, 110);
    expect(r.ok).toBe(true);
    expect(warOf(realm, `k:${k.id}`)?.war.defenders).toContain(`k:${foe.id}`);
    expect(declareWarOn(realm, p, foe.id, 111).ok).toBe(false);
  });

  it("sues for peace: a beaten enemy yields, a winning one wants tribute, an even one wants time", () => {
    const { realm, k, foe } = setup();
    declareWarOn(realm, p, foe.id, 110);
    const w = warOf(realm, `k:${k.id}`)!.war;
    foe.opinion[k.id] = -80;
    foe.weariness = 0;
    k.weariness = 0;
    expect(suePeace(realm, p, 112).ok).toBe(false);
    w.score = 40;
    expect(suePeace(realm, p, 127).ok).toBe(true);
    expect(w.end).toBeDefined();
    expect(w.winner).toBe("attackers");
    expect(warRefusal(realm, foe.id, 130)).toMatch(/peace/);
    // Lost war: the player pays as the loser.
    const r2 = setup();
    declareWarOn(r2.realm, p, r2.foe.id, 110);
    const w2 = warOf(r2.realm, `k:${r2.k.id}`)!.war;
    w2.score = -40;
    expect(suePeace(r2.realm, p, 112).ok).toBe(true);
    expect(w2.winner).toBe("defenders");
    expect(kingdomsOf(r2.realm).court?.peaces).toBe(1);
  });
});

describe("N64 merging by royal marriage", () => {
  function marriage(realm: Realm, day: number) {
    const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen && !k.species);
    const [ka, kb] = ks as [typeof ks[0], typeof ks[0]];
    const fa = realm.figures[ka.ruler!]!;
    const fb = realm.figures[kb.ruler!]!;
    const kid = Object.values(realm.figures).find((f) => f.alive && f.id !== fa.id && f.id !== fb.id)!;
    kid.parents = [fa.id, fb.id];
    ka.opinion[kb.id] = 60;
    kb.opinion[ka.id] = 60;
    const m: Marriage = { id: "m_x", a: fa.id, b: fb.id, ka: ka.id, kb: kb.id, day, treaty: "t_x" };
    (((realm.society ??= {}).crowns ??= { day: -1, marriages: [], raised: {} }) as { marriages: Marriage[] }).marriages.push(m);
    return { ka, kb, m };
  }

  it("a long marriage with an heir and warm crowns folds the smaller into the larger", () => {
    const realm = generateRealm(1, 1);
    const { ka, kb, m } = marriage(realm, 0);
    const soon = 2 * year();
    expect(unionOf(realm, m, soon)).toBeNull();
    const later = (UNION.years + 1) * year();
    const u = unionOf(realm, m, later)!;
    expect(u).not.toBeNull();
    const before = Object.values(realm.kingdoms).filter((k) => !k.fallen).length;
    const kept = u.keep;
    let day = later;
    for (let i = 0; i < 80 && !u.join.fallen; i++, day += year()) unionsYear(realm, day);
    expect(u.join.fallen).toBe(true);
    expect(Object.values(realm.kingdoms).filter((k) => !k.fallen).length).toBe(before - 1);
    expect(Object.values(realm.settlements).some((s) => s.kingdom === u.join.id)).toBe(false);
    expect(kingdomsOf(realm).unions?.[0]).toMatchObject({ kept: kept.id, joined: u.join.id });
    expect([ka.id, kb.id]).toContain(kept.id);
  });

  it("not without an heir, or while the crowns are at war", () => {
    const realm = generateRealm(1, 1);
    const { ka, kb, m } = marriage(realm, 0);
    const later = (UNION.years + 1) * year();
    for (const f of Object.values(realm.figures)) if (f.parents?.includes(m.a)) f.parents = [];
    expect(unionOf(realm, m, later)).toBeNull();
    const { m: m2 } = marriage(realm, 0);
    m2.id = "m_y";
    expect(unionOf(realm, m2, later)).not.toBeNull();
    declareWar(realm, [`k:${ka.id}`], [`k:${kb.id}`], later, "test");
    expect(unionOf(realm, m2, later)).toBeNull();
  });
});

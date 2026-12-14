import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { seededRng } from "../src/game/dice.js";
import { historyOf } from "../src/game/items/notable.js";
import { mageEnchantsDay, magicRealmDay } from "../src/game/magic/day.js";
import { enchantmentOf, enchantPower, ENCHANT_CAP, makeEnchanted, peekEnchanted } from "../src/game/magic/enchant.js";
import { mageBonus, magicAt, magicOf } from "../src/game/magic/model.js";
import { isCursed, magicPlacesOf, placeMagic, LEY_BOOST } from "../src/game/magic/places.js";
import { drawOnStones, enchantAtStones, searchCursed } from "../src/game/magic/placesPlayer.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { playerPower } from "../src/game/realm/wilds.js";
import { seasonDays } from "../src/game/weather.js";
import type { PlayerState } from "../src/npc/types.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N51 magical places and things: ley stones and cursed ruins from the land's own old places, which change how strong magic is near them;
 * the gifted player drawing on the stones and enchanting there, the dangers of a cursed ruin; enchanted items as notable items made by
 * real mages for real figures, worth something in a fight and capped.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.society.magic = true;
});

function player(o: Partial<PlayerState> = {}): PlayerState {
  return { name: "Wren", money: 500, hp: 40, maxHp: 40, mp: 0, maxMp: 20, level: 3, attributes: { strength: 12 }, skills: {}, inventory: { "iron sword": 1 }, equipment: { weapon: "iron sword" }, standing: {}, factions: [], ...o } as unknown as PlayerState;
}

describe("N51 magical places", () => {
  it("ley stones and cursed ruins come from the roadside's own stones and ruins, the same on every run", () => {
    const a = magicPlacesOf(generateRealm(1, 1));
    const b = magicPlacesOf(generateRealm(1, 1));
    expect(a).toEqual(b);
    expect(a.some((m) => m.kind === "ley")).toBe(true);
    for (const m of a) {
      expect(m.id).toMatch(m.kind === "ley" ? /^stones:/ : /^ruin:/);
      expect(m.near).not.toBeNull();
    }
  });

  it("magic is stronger near ley stones, and near a cursed ruin the forbidden schools gain while healing loses", () => {
    let found = false;
    for (let seed = 1; seed <= 8 && !found; seed++) {
      const realm = generateRealm(seed, 1);
      const places = magicPlacesOf(realm);
      const ley = places.find((m) => m.kind === "ley")!;
      expect(placeMagic(realm, ley.near!, "divination")).toBeGreaterThanOrEqual(LEY_BOOST());
      const cursed = places.find((m) => m.kind === "cursed");
      if (!cursed) continue;
      found = true;
      expect(isCursed(realm.seed, cursed.id)).toBe(true);
      expect(placeMagic(realm, cursed.near!, "necromancy")).toBeGreaterThan(placeMagic(realm, cursed.near!, "healing"));
      expect(magicAt(realm, cursed.near!, "necromancy")).toBeGreaterThan(magicAt(realm, cursed.near!, "healing") - 0.6);
      for (const sc of ["necromancy", "healing", "fire"]) {
        expect(magicAt(realm, cursed.near!, sc)).toBeGreaterThanOrEqual(0.5);
        expect(magicAt(realm, cursed.near!, sc)).toBeLessThanOrEqual(2);
      }
    }
    expect(found).toBe(true);
  });

  it("the gifted draw on the stones (once in a few days); the ungifted feel cold stone", () => {
    const realm = generateRealm(1, 1);
    const ley = magicPlacesOf(realm).find((m) => m.kind === "ley")!;
    const plain = player({ society: { magic: { gift: 0, schools: {} } } } as never);
    expect(drawOnStones(realm, plain, ley.id, 5, seededRng(1))[0]).toMatch(/cold/);
    const p = player({ society: { magic: { gift: 2, schools: {} } } } as never);
    expect(drawOnStones(realm, p, ley.id, 5, seededRng(1))[0]).toMatch(/strength comes back/);
    expect(p.mp).toBe(20);
    p.mp = 0;
    expect(drawOnStones(realm, p, ley.id, 6, seededRng(1))[0]).toMatch(/spent/);
    expect(p.mp).toBe(0);
    // Wild stones in the deep wilds: the power may come wild.
    const wild = player({ society: { magic: { gift: 2, schools: {} } } } as never);
    let burned = false;
    for (let i = 0; i < 20 && !burned; i++) {
      const before = wild.hp;
      drawOnStones(realm, wild, `w:stones:${i}`, 10, seededRng(i));
      burned = wild.hp < before;
    }
    expect(burned).toBe(true);
  });

  it("a player who knows a school to rank 2 enchants their blade at the stones: it becomes a notable item, and it counts in a fight", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    const ley = magicPlacesOf(realm).find((m) => m.kind === "ley")!;
    const p = player({ mp: 20, society: { magic: { gift: 2, schools: { fire: 2 } } } } as never);
    const before = playerPower(p, realm);
    const lines = enchantAtStones(realm, store, p, ley.id, 7);
    expect(lines[0]).toMatch(/keen now/);
    expect(p.mp).toBe(10);
    const key = p.equipment!.weapon!;
    expect(key).toMatch(/#i\d+$/);
    expect(p.inventory[key]).toBe(1);
    expect(p.inventory["iron sword"]).toBeUndefined();
    const e = enchantmentOf(realm, key)!;
    expect(e.kind).toBe("keen");
    expect(e.power).toBe(2);
    const row = store.notables.get(key.split("#")[1]!)!;
    expect(row.holder).toBe("player");
    expect(historyOf(row).some((h) => h.kind === "enchanted")).toBe(true);
    expect(playerPower(p, realm)).toBe(before + 4);
    // Without the realm (old callers), nothing changes.
    expect(playerPower(p)).toBe(before);
    expect(enchantAtStones(realm, store, p, ley.id, 8)[0]).toMatch(/already enchanted|strength/);
  });

  it("a cursed ruin may strike the one who searches it, and may hold a forbidden book", () => {
    let realm = generateRealm(1, 1);
    let cursed = magicPlacesOf(realm).find((m) => m.kind === "cursed");
    for (let seed = 2; !cursed && seed < 10; seed++) {
      realm = generateRealm(seed, 1);
      cursed = magicPlacesOf(realm).find((m) => m.kind === "cursed");
    }
    expect(cursed).toBeDefined();
    let struck = false;
    let book = false;
    for (let i = 0; i < 30; i++) {
      const p = player();
      const lines = searchCursed(realm, p, cursed!.id, seededRng(i))!;
      expect(lines[0]).toMatch(/cursed/);
      struck ||= p.hp < 40;
      book ||= (p.inventory["grimoire_necromancy"] ?? 0) > 0;
    }
    expect(struck && book).toBe(true);
    // An ordinary ruin is no business of magic.
    const plainRuin = "ruin:none:1";
    expect(isCursed(realm.seed, plainRuin) ? "cursed" : searchCursed(realm, player(), plainRuin, seededRng(1))).toSatisfy((x: unknown) => x === "cursed" || x === null);
  });
});

describe("N51 enchanted items", () => {
  it("court wizards and battle mages enchant a thing a year for real figures; the realm's share stays small, and the same seed makes the same items", () => {
    const run = () => {
      const realm = generateRealm(1, 1);
      const store = new WorldStore(":memory:");
      materialisePeople(realm, store.people, 1);
      // Appoint the court wizards and battle mages.
      magicRealmDay(realm, 0);
      const st = magicOf(realm);
      if (!Object.values(st.mages).some((m) => m.role === "battle")) {
        const f = Object.values(realm.figures).find((x) => x.alive && x.role === "captain" && !st.mages[x.id] && x.home && realm.settlements[x.home]?.kingdom)!;
        st.mages[f.id] = { schools: { fire: 2, warding: 1 }, role: "battle", kingdom: realm.settlements[f.home!]!.kingdom! };
      }
      const made: string[] = [];
      for (let d = 1; d <= 8 * seasonDays(); d++) made.push(...mageEnchantsDay(realm, store, d));
      return { realm, store, made };
    };
    const a = run();
    const b = run();
    expect(a.made).toEqual(b.made);
    expect(a.made.length).toBeGreaterThan(0);
    const all = peekEnchanted(a.realm);
    for (const id of a.made) {
      const e = all[id]!;
      const row = a.store.notables.get(id)!;
      // Every one is held by a real figure, made by a real mage.
      expect(a.realm.figures[row.holder!]).toBeDefined();
      expect(a.realm.figures[e.by]).toBeDefined();
      expect(a.realm.figures[row.holder!]!.items).toContain(id);
    }
    const perKingdom = new Map<string, number>();
    for (const e of Object.values(all)) {
      const k = magicOf(a.realm).mages[e.by]!.kingdom!;
      perKingdom.set(k, (perKingdom.get(k) ?? 0) + 1);
    }
    for (const n of perKingdom.values()) expect(n).toBeLessThanOrEqual(4);
  });

  it("an enchanted thing adds to its bearer's power, capped; in the realm's fights it counts half a battle mage inside the +15% cap", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    const figs = Object.values(realm.figures).filter((f) => f.alive).slice(0, 6);
    const ids = figs.map((f) => makeEnchanted(realm, store, "iron sword", "D", { holder: f.id, school: "fire", power: 3, by: f.id, byName: f.name, day: 1 })!);
    for (let i = 0; i < figs.length; i++) figs[i]!.items = [ids[i]!];
    expect(enchantPower(realm, ids.map((id) => `iron sword [D] #${id}`))).toBe(ENCHANT_CAP());
    expect(mageBonus(realm, figs.slice(0, 1))).toBeCloseTo(1.04);
    expect(mageBonus(realm, figs)).toBeCloseTo(1.15);
    expect(mageBonus(realm, [])).toBe(1);
  });
});

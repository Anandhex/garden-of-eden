import { CALLINGS, isGreat, pavedQuarter } from "@garden-of-eden/shared";
import { houseLook, layCity, layDressing, layStage, layYards, pavedTiles, PROPS, ringOf, squareThings, type CityNow } from "@garden-of-eden/shared/view";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ITEMS } from "../src/game/items.js";
import { FINE, FINE_KINDS, finePart, peekFine } from "../src/game/fine/state.js";
import { fineSigns } from "../src/game/fine/view.js";
import { fineHere, nextTrade, wantedShops } from "../src/game/fine/week.js";
import { homeRows } from "../src/game/liveness/common.js";
import { mageGuildAt } from "../src/game/magic/guild.js";
import { mageLight } from "../src/game/magic/light.js";
import { pavedOf } from "../src/game/town/dressing.js";
import { coffeeWanted } from "../src/game/table/week.js";
import { siteMap } from "../src/web/sites.js";
import { worldAt } from "./worlds.js";

/** N135: great cities: what each is known for, its walls and moat, its paved streets and lamps, and its fine shops. */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

let w: ReturnType<typeof worldAt>;
const all = () => Object.values(w.realm.settlements).filter((s) => !s.abandoned && !s.way);
const known = (c: string) => all().find((s) => s.calling === c)!;
const mapOf = (id: string) => siteMap(w.realm.settlements[id]!, "village", w.realm);
const now = (part: Partial<CityNow> = {}): CityNow => ({ magic: 0, shops: [], coffee: [], ...part });
beforeAll(() => {
  w = worldAt(1, 1);
});

describe("N135 callings", () => {
  it("every crown's seat holds court, and a world has a fortress, a mages' city and an academy town", () => {
    for (const s of all().filter((x) => x.kind === "capital")) expect(s.calling, s.id).toBe("court");
    for (const c of ["fortress", "arcane", "academy"]) expect(known(c), c).toBeDefined();
    for (const s of all()) if (s.calling) expect(CALLINGS).toContain(s.calling);
    expect(all().filter((s) => (s.kind === "village" || s.kind === "hamlet") && s.calling)).toHaveLength(0);
  });

  it("a great building has a door on the street and stands clear of the rest", () => {
    for (const s of all().filter((x) => x.calling)) {
      const m = mapOf(s.id);
      const great = m.buildings.filter((b) => isGreat(b.kind));
      for (const b of great) {
        expect(b.front, `${s.id} ${b.kind}`).toBeDefined();
        for (const o of m.buildings) if (o !== b) expect(b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h, `${s.id} ${b.kind}/${o.kind}`).toBe(false);
      }
    }
    expect(mapOf(known("academy").id).buildings.some((b) => b.kind === "academy")).toBe(true);
  });

  it("a place without a calling has the map it always had", () => {
    const s = all().find((x) => x.kind === "town" && !x.calling) ?? all().find((x) => x.kind === "village")!;
    expect(mapOf(s.id).buildings.some((b) => isGreat(b.kind))).toBe(false);
  });
});

describe("N135 walls, moat and streets", () => {
  it("the fortress has a wet moat with a dry way over at every gate", () => {
    const m = mapOf(known("fortress").id);
    const r = ringOf(m as never)!;
    expect(r).not.toBeNull();
    const row = m.tiles[r.y1 + 3]!.slice(r.x0, r.x1 + 1);
    expect(row.filter((t) => t === "water").length).toBeGreaterThan((r.x1 - r.x0) * 0.7);
    for (let x = r.x0; x <= r.x1; x++) if (m.tiles[r.y1]![x] === "path") expect(m.tiles[r.y1 + 3]![x], `gate at ${x}`).not.toBe("water");
  });

  it("towers stand on the wall, and a bridge is laid where the moat is crossed", () => {
    const s = known("fortress");
    const m = mapOf(s.id);
    const props = layCity(m as never, s.kind, 0.6, now({ calling: "fortress" }), new Set());
    expect(props).toEqual(layCity(m as never, s.kind, 0.6, now({ calling: "fortress" }), new Set()));
    for (const p of props) expect(PROPS, p.k).toHaveProperty(p.k);
    const b = m.buildings;
    const inHouse = (x: number, y: number) => b.some((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    for (const p of props.filter((q) => q.k === "walltower")) expect(m.tiles[Math.floor(p.y)]![Math.floor(p.x)] === "wall" || inHouse(p.x, p.y)).toBe(true);
    expect(props.some((p) => p.k === "bridgedeck")).toBe(true);
    for (const p of props.filter((q) => q.k === "bridgedeck")) expect(m.tiles[Math.floor(p.y)]![Math.floor(p.x)]).not.toBe("water");
  });

  it("the good quarters are paved and the poor ones are not", () => {
    expect(pavedQuarter("city", "noble")).toBe(true);
    expect(pavedQuarter("city", "slums")).toBe(false);
    expect(pavedQuarter("village", "market")).toBe(false);
    const s = known("fortress");
    const m = mapOf(s.id);
    expect(pavedOf(w.realm, s.id, m).size).toBeGreaterThan(500);
    for (const k of pavedTiles(m as never, s.kind)) expect(m.tiles[Math.floor(k / m.w)]![k % m.w]).toBe("path");
    expect(pavedTiles(mapOf(w.start) as never, w.realm.settlements[w.start]!.kind).size).toBe(0);
  });

  it("what stands in a square is walked round, and lamps keep off the street", () => {
    const s = known("arcane");
    const m = mapOf(s.id);
    const place = { culture: "river", terrain: s.terrain, size: s.kind, calling: "arcane" as const };
    const yards = layYards(m as never, layStage(m as never), place);
    for (const t of squareThings(m as never, s.kind, "arcane")) expect(t.k).toBe("magefountain");
    expect(yards.blocked.size).toBeGreaterThan(0);
    const lamps = (magic: 0 | 1) => layCity(m as never, s.kind, 0.6, now({ magic }), yards.blocked).filter((p) => p.k === "streetlamp" || p.k === "magelamp");
    expect(new Set(lamps(0).map((p) => p.k))).toEqual(new Set(["streetlamp"]));
    expect(new Set(lamps(1).map((p) => p.k))).toEqual(new Set(["magelamp"]));
    for (const p of lamps(1)) expect(m.tiles[Math.floor(p.y)]![Math.floor(p.x)]).toBe("grass");
  });

  it("a drain runs only down a stone street", () => {
    const s = known("fortress");
    const m = mapOf(s.id);
    const p = { culture: "river", terrain: s.terrain, size: s.kind, wealth: 0.7, care: 0.8, season: "summer", snow: false };
    const stone = pavedTiles(m as never, s.kind);
    const stage = layStage(m as never);
    const drains = layDressing(m as never, stage, layYards(m as never, stage, p), p).filter((q) => q.k === "gutter");
    expect(drains.length).toBeGreaterThan(0);
    for (const q of drains) expect(stone.has(Math.floor(q.y) * m.w + Math.floor(q.x))).toBe(true);
  });

  it("a castle is stone whatever the country builds in", () => {
    const l = { culture: "forest", terrain: "snow", wealth: 0.5, size: "city", care: 0.6 } as never;
    expect(houseLook(l, { id: 1, kind: "castle", template: "house_a~forest.snow" })).toMatchObject({ wall: "stone", roof: "slate", stilts: 0 });
  });
});

describe("N135 fine shops, coffee and magic light", () => {
  it("only where there is money, and more in a greater place", () => {
    const at = (kind: "village" | "town" | "city" | "capital", prosperity = 50) => wantedShops({ kind, prosperity });
    expect(at("village")).toBe(0);
    expect(at("city", 10)).toBe(0);
    expect(at("capital")).toBeGreaterThan(at("city"));
    expect(at("city")).toBeGreaterThan(at("town"));
    expect(coffeeWanted({ kind: "village", prosperity: 80 })).toBe(0);
    expect(coffeeWanted({ kind: "city", prosperity: 50, calling: "arcane" })).toBe(2);
  });

  it("are kept by the household whose home each is, and sell what the game knows", () => {
    const s = known("fortress");
    fineHere(w.realm, w.store, s.id, w.realm.day);
    const shops = peekFine(w.realm, s.id)!.shops;
    expect(shops.length).toBeGreaterThan(0);
    const rows = homeRows(w.realm, w.store, s.id, w.realm.day);
    const map = mapOf(s.id);
    for (const x of shops) {
      expect(map.buildings[x.lot]?.kind).toBe("house");
      expect(rows.find((r) => r.id === x.keeper)?.home).toBe(x.lot);
      expect(fineSigns(w.realm, s.id).get(x.lot)).toContain(x.name);
    }
    const before = JSON.stringify(finePart(w.realm).places[s.id]);
    fineHere(w.realm, w.store, s.id, w.realm.day);
    expect(JSON.stringify(finePart(w.realm).places[s.id])).toBe(before);
    for (const k of FINE_KINDS) {
      expect(PROPS).toHaveProperty(`bay_${k}`);
      for (const item of FINE[k].wares) expect(ITEMS, item).toHaveProperty([item]);
    }
  });

  it("an enchanter opens, and the streets are lit by magic, only where a mages' guild works", () => {
    const s = known("arcane");
    const guild = mageGuildAt(w.realm, s.id);
    if (!guild) {
      expect(mageLight(w.realm, s.id)).toBe(0);
      expect(nextTrade(w.realm, s, [])).not.toBe("enchanter");
      const id = "n135-mages";
      const some = Object.values(w.realm.factions)[0]!;
      w.realm.factions[id] = { ...some, id, kind: "guild", trade: "mages", seat: s.id, branches: [], dissolved: undefined } as never;
      expect(mageLight(w.realm, s.id)).toBe(2);
      expect(nextTrade(w.realm, s, FINE_KINDS.filter((k) => k !== "enchanter"))).toBe("enchanter");
      delete w.realm.factions[id];
      expect(mageLight(w.realm, s.id)).toBe(0);
    } else expect(mageLight(w.realm, s.id)).toBe(2);
  });
});

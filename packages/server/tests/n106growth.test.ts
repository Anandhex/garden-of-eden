/**
 * N106: a place that has filled its map grows outwards into the open land: new lanes and houses round what stands, nobody's home moved,
 * the place where it was on the land, and what is remembered by tile (graves, the player, the animals) on the ground it was on.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { housesOf } from "../src/game/realm/houses.js";
import type { SettlementKind } from "../src/game/realm/types.js";
import { landOf } from "../src/game/road/ground.js";
import { placeNear, type PlacedMap } from "../src/game/road/placed.js";
import { newWorld } from "../src/game/save.js";
import { siteState } from "../src/game/site.js";
import { Town } from "../src/game/town.js";
import { siteMap, type SiteMap } from "../src/web/sites.js";
import { always, FakeProvider } from "./helpers.js";

beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.realm = true;
});

/** Every tile the player can walk to from where they come in. */
function walkable(m: SiteMap): Set<number> {
  const queue = [m.start.y * m.w + m.start.x];
  const seen = new Set(queue);
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    const x = c % m.w;
    const y = (c - x) / m.w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const j = (y + dy) * m.w + x + dx;
      if (x + dx < 0 || y + dy < 0 || x + dx >= m.w || y + dy >= m.h || seen.has(j) || m.isSolid(x + dx, y + dy)) continue;
      seen.add(j);
      queue.push(j);
    }
  }
  return seen;
}

describe("N106 a place grows outwards", () => {
  it("every house built is on the map, every building and street stays where it was, and each door can be walked to", () => {
    const realm = generateRealm(1, 1);
    for (const kind of ["hamlet", "village", "town"] as SettlementKind[]) {
      const s = Object.values(realm.settlements).find((x) => x.kind === kind && !x.way)!;
      const first = siteMap(s, "village", realm);
      const start = housesOf(s);
      let was = first;
      for (let k = 1; k <= 10; k++) {
        s.houses = start + Math.round((start * 2.5 * k) / 10);
        const now = siteMap(s, "village", realm);
        const [dx, dy] = [now.core.x - was.core.x, now.core.y - was.core.y];
        expect(now.buildings.filter((b) => b.kind === "house").length, `${s.name} ${s.houses}`).toBe(s.houses);
        was.buildings.forEach((b, i) => expect(now.buildings[i], `${s.name} building ${i}`).toMatchObject({ kind: b.kind, x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }));
        let gone = 0;
        was.tiles.forEach((row, y) => row.forEach((t, x) => (t === "path" || t === "door") && now.tiles[y + dy]![x + dx] !== t && gone++));
        expect(gone, `${s.name}: streets lost`).toBe(0);
        was = now;
      }
      expect(was.w * was.h, `${s.name} never outgrew its map`).toBeGreaterThan(first.w * first.h);
      expect([was.core.w, was.core.h]).toEqual([first.w, first.h]);
      const seen = walkable(was);
      expect(was.buildings.filter((b) => b.front && !seen.has(b.front.y * was.w + b.front.x)).map((b) => b.name)).toEqual([]);
      for (const e of was.exits) expect(seen.has(e.y * was.w + e.x)).toBe(true);
      // The same place made from the start with as many houses is the same map (nothing hangs on the order it was looked at).
      expect(s.mapGrown).toEqual({ x: was.core.x, y: was.core.y, w: was.w, h: was.h });
    }
  });

  it("on the land it stays where it was, and graves, animals and the player keep their ground", () => {
    const templates = loadCreatureTemplates();
    const store = new WorldStore(":memory:");
    const town = new Town({ personas: {}, creatureTemplates: templates, world: newWorld({}, templates, always(0.5), 1), llm: new FakeProvider(), store, generate: false });
    town.openLand = true;
    const realm = town.world.realm!;
    const site = town.site();
    const s = realm.settlements[site]!;
    const land = landOf(realm);
    const f = land.footprints.get(site)!;
    const lay = (): PlacedMap => {
      placeNear(realm, land, { x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 }, 0);
      return land.placed.get(site)!;
    };
    const before = lay();
    const house = before.map.buildings.findIndex((b) => b.kind === "house");
    const spot = (p: PlacedMap) => ({ x: p.x0 + p.map.buildings[house]!.x, y: p.y0 + p.map.buildings[house]!.y });
    const home = spot(before);
    const at = { ...before.map.buildings[house]!.front! };
    town.world.position = { ...at };
    const grave = { x: at.x + 1, y: at.y + 1 };
    store.marks.add({ id: "grave:test", site, kind: "grave", ...grave, w: 1, h: 1, building: null, ref: null, label: "a grave", since: 1, ends: null, data: null });
    // Until it has taken in land on its west or north side, which moves its tiles' numbers.
    for (let k = 0; k < 40 && !(s.mapGrown?.x || s.mapGrown?.y); k++) {
      s.houses = housesOf(s) + 10;
      siteMap(s, "village", realm);
    }
    const c = s.mapGrown!;
    expect(c.x + c.y).toBeGreaterThan(0);
    const after = lay();
    expect(after.rev).not.toBe(before.rev);
    expect(spot(after)).toEqual(home);
    town.followGrowth(site);
    expect(town.world.position).toEqual({ x: at.x + c.x, y: at.y + c.y });
    expect(siteState(town.world, site).corner).toEqual({ x: c.x, y: c.y });
    expect(store.marks.get(site, "grave:test")).toMatchObject({ x: grave.x + c.x, y: grave.y + c.y });
    // Read afresh, and with nothing new, the same.
    store.marks.dropCache();
    expect(store.marks.get(site, "grave:test")).toMatchObject({ x: grave.x + c.x, y: grave.y + c.y });
    town.followGrowth(site);
    expect(town.world.position).toEqual({ x: at.x + c.x, y: at.y + c.y });
    store.close();
  });
});

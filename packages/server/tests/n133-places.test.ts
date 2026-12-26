import { readFileSync } from "node:fs";
import { houseLook, layDressing, layStage, layYards, PROPS, packDressing, templateForStyle, styleIdFor, TERRAIN_STYLES, type Locale, type PlaceNow } from "@garden-of-eden/shared/view";
import { describe, expect, it } from "vitest";
import { PROPS_COPY, propsText } from "../../shared/scripts/props.js";
import { PLAIN_VILLAGE, siteMap } from "../src/web/sites.js";

/** N133: what stands about in a place, and how its houses are built. */
const map = siteMap({ ...PLAIN_VILLAGE, id: "n133", name: "Testing", kind: "village", population: 90, houses: 18 } as never, "village");
const stage = layStage(map as never);
const place = (part: Partial<PlaceNow> = {}): PlaceNow => ({ culture: "river", terrain: "valley", size: "village", wealth: 0.5, care: 0.65, season: "summer", snow: false, ...part });
const dress = (part: Partial<PlaceNow> = {}) => {
  const p = place(part);
  return layDressing(map as never, stage, layYards(map as never, stage, p), p);
};
const kinds = (part: Partial<PlaceNow>): Set<string> => new Set(dress(part).map((p) => p.k));
const DIRT = new Set(["rubbish", "heap", "dung", "mudpatch", "slops", "stain", "broken"]);
const dirt = (care: number): number => dress({ care }).filter((p) => DIRT.has(p.k)).length;

describe("N133 yards and lanes", () => {
  it("are always the same for the same place", () => {
    expect(packDressing(dress())).toEqual(packDressing(dress()));
  });

  it("are fuller than a few things, of kinds the catalog knows", () => {
    const all = dress();
    expect(all.length).toBeGreaterThan(80);
    for (const p of all) expect(PROPS, p.k).toHaveProperty(p.k);
  });

  it("differ by people and by land", () => {
    const own = (a: Partial<PlaceNow>, b: Partial<PlaceNow>) => [...kinds(a)].filter((k) => !kinds(b).has(k)).length;
    expect(own({ culture: "steppe", terrain: "plains" }, { culture: "imperial" })).toBeGreaterThan(3);
    expect(own({ culture: "coastal", terrain: "coast" }, { culture: "highland", terrain: "hills" })).toBeGreaterThan(3);
    expect(own({ terrain: "marsh" }, { terrain: "hills" })).toBeGreaterThan(0);
  });

  it("show how the streets are kept", () => {
    expect(dirt(0.1)).toBeGreaterThan(dirt(0.65) + 10);
    expect(dirt(0.95)).toBeLessThanOrEqual(dirt(0.65));
  });

  it("shut nobody in: every door that could be reached still can be", () => {
    const m = map as unknown as { w: number; h: number; tiles: string[][]; buildings: Array<{ x: number; y: number; w: number; h: number }> };
    const solid = new Set<number>();
    for (const b of m.buildings) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) solid.add(y * m.w + x);
    const reach = (shut: ReadonlySet<number>) => {
      const from = stage.spots.square ?? Object.values(stage.spots)[0];
      const start = Math.floor(from!.y) * m.w + Math.floor(from!.x);
      const seen = new Set([start]);
      const next = [start];
      while (next.length) {
        const n = next.pop()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const x = (n % m.w) + dx;
          const y = Math.floor(n / m.w) + dy;
          const k = y * m.w + x;
          if (x < 0 || y < 0 || x >= m.w || y >= m.h || seen.has(k) || solid.has(k) || shut.has(k)) continue;
          seen.add(k);
          next.push(k);
        }
      }
      return seen;
    };
    /** The houses someone can walk up to. */
    const served = (seen: ReadonlySet<number>) =>
      m.buildings.filter((b) => {
        for (let x = b.x - 1; x <= b.x + b.w; x++) for (let y = b.y - 1; y <= b.y + b.h; y++) if (seen.has(y * m.w + x)) return true;
        return false;
      }).length;
    for (const culture of ["river", "highland", "imperial", "steppe"]) {
      const { blocked } = layYards(map as never, stage, place({ culture }));
      expect(blocked.size, culture).toBeGreaterThan(0);
      expect(served(reach(blocked)), culture).toBe(served(reach(new Set())));
    }
  });

  it("are the same things in the Unity client (npm run props)", () => {
    expect(readFileSync(PROPS_COPY, "utf8")).toBe(propsText());
  });
});

describe("N133 houses", () => {
  const at = (culture: string, terrain: string): Locale => ({ culture, terrain, wealth: 0.5, size: "village" });
  const look = (culture: string, terrain: string, species?: string) =>
    houseLook(at(culture, terrain), { id: 4, kind: "house", template: templateForStyle("house", "", "m:4", styleIdFor({ culture, terrain, species, kind: "village" })) }, "m:4")!;

  it("follow the land", () => {
    expect(look("river", "desert").form).toBe("flat");
    expect(look("river", "jungle").stilts).toBeGreaterThan(0.4);
    expect(look("river", "snow").pitch).toBeGreaterThan(look("river", "valley").pitch);
    expect(look("river", "mountain").wall).toBe("stone");
    expect(look("river", "volcanic").wall).toBe("darkstone");
    expect(new Set(TERRAIN_STYLES.map((t) => { const l = look("river", t); return `${l.wall} ${l.roof} ${l.form} ${l.stilts > 0}`; })).size).toBeGreaterThan(8);
  });

  it("follow the people, on felt and under turf", () => {
    expect(look("steppe", "steppe")).toMatchObject({ form: "round", wall: "felt" });
    expect(look("river", "hills", "dwarf")).toMatchObject({ wall: "darkstone", roof: "slate" });
    expect(look("river", "forest", "goblin").form).toBe("round");
  });

  it("are not given to stalls, or where nothing is known of the place", () => {
    expect(houseLook(at("river", "valley"), { id: 1, kind: "market", template: "market" })).toBeNull();
    expect(houseLook(null, { id: 1, kind: "house", template: "house_a" })).toBeNull();
  });
});

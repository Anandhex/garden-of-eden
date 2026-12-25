import { CHUNK, chunkAt, Ground, landLike, landOfKind, NEW_LANDS, OLD_LANDS, TERRAINS, TILES_PER_UNIT } from "@garden-of-eden/shared";
import { afterEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { cropFor, loadCrops } from "../src/game/farm/crops.js";
import { CAPACITY } from "../src/game/ecology/model.js";
import { loadSpecies } from "../src/game/nature/species.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { hasNewLands } from "../src/game/realm/lands.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { buildHome } from "../src/game/supply/model.js";
import { roster } from "../src/game/wild/roster.js";
import { weatherAtSite } from "../src/game/weather.js";
import { siteMap } from "../src/web/sites.js";

/** N131: desert, snow, high mountains and the other later lands, in worlds made since. */
const was = config.lands;
afterEach(() => {
  config.lands = was;
});
const made = (seed: number, lands = true) => {
  config.lands = lands;
  return generateRealm(seed);
};
const places = (r: ReturnType<typeof made>) => Object.values(r.settlements).sort((a, b) => a.id.localeCompare(b.id));

describe("N131 which places get them", () => {
  it("gives every new world desert, snow and high mountains, each more than one place, and still the old lands", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const r = made(seed);
      const n = (t: string) => places(r).filter((s) => s.terrain === t).length;
      for (const t of ["desert", "snow", "mountain"]) expect(n(t), `${seed} ${t}`).toBeGreaterThan(1);
      expect(places(r).filter((s) => (OLD_LANDS as readonly string[]).includes(s.terrain)).length, `${seed} old`).toBeGreaterThan(places(r).length / 4);
    }
  });

  it("has villages and towns in them, not only hamlets", () => {
    const kinds = new Set([1, 2, 3, 4, 5, 6].flatMap((seed) => places(made(seed)).filter((s) => (NEW_LANDS as readonly string[]).includes(s.terrain)).map((s) => s.kind)));
    for (const k of ["hamlet", "village", "town", "city"]) expect(kinds).toContain(k);
  });

  it("puts the snow north of the desert, and shows every one of the nine somewhere", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const r = made(seed);
      const mean = (t: string) => {
        const ys = places(r).filter((s) => s.terrain === t).map((s) => s.pos.y);
        return ys.reduce((a, b) => a + b, 0) / ys.length;
      };
      expect(mean("snow"), String(seed)).toBeLessThan(mean("desert"));
      for (const s of places(r)) seen.add(s.terrain);
    }
    for (const t of NEW_LANDS) expect(seen).toContain(t);
  });

  it("is the same from the same seed", () => {
    expect(places(made(4)).map((s) => s.terrain)).toEqual(places(made(4)).map((s) => s.terrain));
  });

  it("can be turned off, and then a world has the six old lands alone", () => {
    const r = made(1, false);
    expect(hasNewLands(r)).toBe(false);
    expect(hasNewLands(made(1))).toBe(true);
  });

  it("leaves a world made before as it was, whatever the switch says", () => {
    const old = JSON.parse(JSON.stringify(made(2, false))) as ReturnType<typeof made>;
    config.lands = true;
    roadDataOf(old);
    for (const s of places(old).slice(0, 5)) siteMap(s, "village", old);
    expect(hasNewLands(old)).toBe(false);
  });
});

describe("N131 what is true of them", () => {
  it("says something of every land, and each is like an old one", () => {
    for (const t of TERRAINS) {
      expect(OLD_LANDS).toContain(landLike(t));
      expect(landOfKind(t).where.length).toBeGreaterThan(5);
      expect(CAPACITY[t], t).toBeDefined();
    }
  });

  it("has little rain in the desert, much in the jungle, and most snow in the snow country", () => {
    const r = made(1);
    const s = places(r)[0]!;
    const share = (land: (typeof TERRAINS)[number], what: string[]) => {
      s.terrain = land;
      let n = 0;
      for (let d = 1; d <= 720; d++) if (what.includes(weatherAtSite(r, s.id, d))) n++;
      return n / 720;
    };
    expect(share("desert", ["rain", "storm", "snow"])).toBeLessThan(share("plains", ["rain", "storm", "snow"]) / 2);
    expect(share("jungle", ["rain", "storm"])).toBeGreaterThan(share("desert", ["rain", "storm"]) * 3);
    expect(share("snow", ["snow"])).toBeGreaterThan(share("plains", ["snow"]));
    expect(share("desert", ["snow"])).toBeLessThan(0.02);
  });

  it("sows what each will bear", () => {
    const crops = loadCrops();
    const sown = (t: string) => new Set(Array.from({ length: 300 }, (_, k) => cropFor("field", k % 3, 1 + (k % 5), t, k * 7919)).filter((c): c is string => !!c));
    for (const t of TERRAINS) expect(sown(t).size, t).toBeGreaterThan(1);
    expect(sown("snow")).not.toContain("wheat");
    expect(sown("desert")).toContain("barley");
    for (const c of Object.values(crops)) for (const t of c.likes) expect(c.dislikes, c.id).not.toContain(t);
  });

  it("has beasts and herbs of its own in every one", () => {
    const book = loadSpecies();
    for (const t of NEW_LANDS) {
      const beasts = Object.values(book.animals).filter((a) => (a.biomes[t] ?? 0) > 0);
      expect(beasts.length, t).toBeGreaterThan(4);
      expect(Object.values(book.plants).filter((p) => (p.biomes[t] ?? 0) > 0 && p.products.length > 0).length, t).toBeGreaterThan(1);
      expect(Object.values(roster()).filter((k) => k.group === "game" && (k.terrains[t] ?? 0) > 0).length, t).toBeGreaterThan(0);
    }
    for (const id of ["camel", "reindeer", "ibex", "saiga", "tapir", "bighorn_sheep"]) for (const t of OLD_LANDS) expect(book.animals[id]!.biomes[t] ?? 0, id).toBe(0);
  });

  it("builds in stone up high and in earth in the desert", () => {
    const r = made(1);
    const s = places(r).find((x) => x.terrain === "desert")!;
    expect(buildHome(r, { ...s, id: "nowhere" }, 0.3, 0.9).mat[1]).toBe("wattle");
    expect(buildHome(r, { ...s, id: "nowhere", terrain: "mountain" }, 0.3, 0.9).mat[1]).toBe("stone");
  });

  it("lies on its own ground, out on the open land", () => {
    const r = made(1);
    const data = roadDataOf(r);
    for (const [t, own] of [["desert", Ground.sand], ["snow", Ground.snow], ["mountain", Ground.scree]] as const) {
      const near = places(r).filter((x) => x.terrain === t).slice(0, 3);
      const n = near.flatMap((s) => [-2, 2].flatMap((d) => [...chunkAt(data, Math.floor((s.pos.x * TILES_PER_UNIT) / CHUNK) + d, Math.floor((s.pos.y * TILES_PER_UNIT) / CHUNK) + d).tiles])).filter((g) => g === own).length;
      expect(n, t).toBeGreaterThan(100);
    }
  });
});

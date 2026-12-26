import { readFileSync } from "node:fs";
import { cropFlora, FLORA, FLORA_FORMS, FLORA_LANDS, FLORA_SPOTS, floraFor, floraIndex, floraKind, floraLook, underFor, type FloraAsk, type FloraTile } from "@garden-of-eden/shared";
import { OBJECT_IDS, TERRAIN_IDS } from "@garden-of-eden/shared/view";
import { describe, expect, it } from "vitest";
import { FLORA_SHAPES, paintFlora } from "../../client/src/adapter/web/flora/paint.js";
import { FLORA_COPY, floraText, LANDS_COPY, landsText } from "../../shared/scripts/flora.js";
import { floraCountry, floraTile, patchFlora, seatGround } from "../src/view/flora.js";
import { worldAt } from "./worlds.js";

/** N129: what grows where, for whom and when. */
const meadow = (part: Partial<FloraAsk> = {}, tile: (i: number, j: number) => FloraTile = () => "grass"): FloraAsk => {
  const w = part.w ?? 48;
  const h = part.h ?? 48;
  return { seed: 5, x0: 0, y0: 0, w, h, land: "plains", warm: 0.5, tiles: Array.from({ length: w * h }, (_, n) => tile(n % w, (n / w) | 0)), ...part };
};
const kinds = (a: FloraAsk): Set<string> => new Set(floraFor(a).filter((n) => n > 0).map((n) => floraKind(n)!.id));
const shared = (a: Set<string>, b: Set<string>): number => [...a].filter((x) => b.has(x)).length / Math.min(a.size, b.size);

describe("N129 the catalog", () => {
  it("names every kind once, with a known form, land and spot and good colours", () => {
    expect(FLORA.length).toBeGreaterThan(200);
    expect(new Set(FLORA.map((k) => k.id)).size).toBe(FLORA.length);
    for (const k of FLORA) {
      expect(FLORA_FORMS, k.id).toContain(k.form);
      for (const l of Object.keys(k.land)) expect(FLORA_LANDS, k.id).toContain(l);
      for (const s of k.on) expect(FLORA_SPOTS, k.id).toContain(s);
      for (const c of [k.leaf, k.young, k.bark, ...(k.autumn ?? []), ...(k.flower?.c ?? []), ...(k.fruit?.c ?? [])]) if (c) expect(c, k.id).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("is the same in the Unity client (npm run flora)", () => {
    expect(readFileSync(FLORA_COPY, "utf8")).toBe(floraText());
    expect(readFileSync(LANDS_COPY, "utf8")).toBe(landsText());
  });

  it("has something for every spot in every land it belongs to, warm and cold", () => {
    for (const land of FLORA_LANDS)
      for (const warm of [0.1, 0.5, 0.9]) {
        expect(kinds(meadow({ land, warm })).size, `${land} ${warm} grass`).toBeGreaterThan(5);
        expect(floraFor(meadow({ land, warm, w: 16, h: 16 }, () => "tree")).every((n) => n > 0 && floraKind(n)!.on.includes("tree")), `${land} ${warm} trees`).toBe(true);
      }
  });
});

describe("N129 where it grows", () => {
  it("is always the same for the same land", () => {
    expect(floraFor(meadow())).toEqual(floraFor(meadow()));
  });

  it("differs by country and by warmth", () => {
    const wood = (land: FloraAsk["land"], warm: number) => kinds(meadow({ land, warm, w: 96, h: 96 }, () => "tree"));
    expect(shared(wood("forest", 0.1), wood("coast", 0.9))).toBeLessThan(0.35);
    expect(shared(kinds(meadow({ land: "marsh", warm: 0.2 })), kinds(meadow({ land: "steppe", warm: 0.8 })))).toBeLessThan(0.5);
  });

  it("stands a tree on the ground round it (N134)", () => {
    const [snow, heath, grass] = ["terrain/snow", "terrain/heath", "terrain/grass"].map((id) => (TERRAIN_IDS as readonly string[]).indexOf(id)) as [number, number, number];
    const tree = (OBJECT_IDS as readonly (string | null)[]).indexOf("props/tree");
    const alone = (round: number, under: number) => {
      const ground = new Array<number>(25).fill(round);
      ground[12] = under;
      seatGround(ground, ground.map((_, n) => (n === 12 ? tree : 0)), 5);
      return ground[12];
    };
    expect(alone(heath, snow)).toBe(heath);
    expect(alone(snow, snow)).toBe(snow);
    // An old land's tree keeps its grass, whatever lies by it.
    expect(alone(heath, grass)).toBe(grass);
  });

  it("gives a people's gardens their own plants", () => {
    const beds = (folk: string) => kinds(meadow({ folk, w: 96, h: 96 }, (i, j) => (i % 4 === 0 && j % 4 === 0 ? "house" : "town")));
    const [a, b] = [beds("imperial"), beds("steppe")];
    expect([...a].filter((x) => !b.has(x)).length).toBeGreaterThan(2);
  });

  it("leaves streets and houses clear", () => {
    const a = meadow({}, (i) => (i % 3 === 0 ? "way" : i % 3 === 1 ? "house" : "grass"));
    floraFor(a).forEach((n, i) => a.tiles[i] !== "grass" && expect(n).toBe(0));
  });

  it("lays a second layer of its own land's things, never on a road or a house", () => {
    for (const land of FLORA_LANDS) {
      const a = meadow({ land, w: 64, h: 64 }, (i, j) => (i % 16 === 0 ? "way" : i % 16 === 8 && j % 16 < 4 ? "house" : (i * 7 + j * 5) % 11 === 0 ? "tree" : "grass"));
      const main = floraFor(a);
      const under = underFor(a, main);
      expect(under).toEqual(underFor(a, main));
      under.forEach((n, i) => (a.tiles[i] === "way" || a.tiles[i] === "house") && expect(n).toBe(0));
      expect(under.filter((n) => n > 0).length / under.length, land).toBeGreaterThan(0.25);
      expect(under.some((n) => floraKind(n)?.on.includes("litter")), `${land} litter`).toBe(true);
      expect(under.some((n) => floraKind(n)?.on.includes("shrub")), `${land} thickets`).toBe(true);
    }
  });

  it("grows what is sown: bare, shoots, green, ripe, reaped", () => {
    const named = (stage: number) => floraKind(cropFlora("wheat", stage))?.id;
    expect([1, 2, 4, 5, 6].map(named)).toEqual([undefined, "shoots", "wheat", "wheat_ripe", undefined]);
  });
});

describe("N129 the seasons", () => {
  const look = (id: string, at: number) => floraLook(floraKind(floraIndex(id))!, at, 0.5, 0.5);
  it("turn an oak, keep a spruce, and send the bluebells underground", () => {
    expect([0.02, 0.1, 0.35, 0.64, 0.85].map((at) => look("oak", at)?.state)).toEqual(["young", "young", "leaf", "turned", "bare"]);
    expect([0.1, 0.35, 0.64, 0.85].every((at) => ["leaf", "young"].includes(look("spruce", at)!.state))).toBe(true);
    expect(look("bluebell", 0.85)).toBeNull();
    expect(look("bluebell", 0.15)?.flower).toBeTruthy();
  });

  it("paint every kind, in every season and shape", () => {
    for (const k of FLORA)
      for (const at of [0.02, 0.12, 0.35, 0.62, 0.85]) {
        const l = floraLook(k, at, 0.4, 0.6);
        if (!l) continue;
        for (let s = 0; s < FLORA_SHAPES; s++) expect(() => paintFlora(k, l, s), `${k.id} ${at}`).not.toThrow();
      }
  });
});

describe("N129 the world", () => {
  it("knows the country of a settlement and sends its plants", () => {
    const w = worldAt(1, 1);
    const all = Object.keys(w.realm.settlements).map((id) => floraCountry(w.realm, id));
    expect(new Set(all.map((c) => c.land)).size).toBeGreaterThan(2);
    for (const c of all) (expect(c.warm).toBeGreaterThanOrEqual(0), expect(c.warm).toBeLessThanOrEqual(1));
    const host = { country: () => all[0]! };
    const tiles = new Array(256).fill(floraTile(0, 1));
    expect(patchFlora(host, { x0: 0, y0: 0, w: 16, h: 16 }, tiles).flora!.every((n) => n > 0)).toBe(true);
    expect(patchFlora({}, { x0: 0, y0: 0, w: 16, h: 16 }, tiles).flora).toBeUndefined();
  });
});

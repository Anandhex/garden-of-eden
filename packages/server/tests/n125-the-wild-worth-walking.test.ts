/** N125: out in the country there is something to hunt, something to pick, and something to be wary of. */
import { CHUNK, animalsInChunk, plantsInChunk, tileOf, type NatureCtx } from "@garden-of-eden/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { seededRng } from "../src/game/dice.js";
import { lightAnimals, loadSpecies, plantSpecs } from "../src/game/nature/species.js";
import { animalsNear, huntAnimal, huntReach, plantsNear, plantsSeen } from "../src/game/nature/wild.js";
import { syncBeasts } from "../src/game/realm/beasts.js";
import { bandParty, bandsAbout, bandThisHour, NOTICE, settledNear, WATCH } from "../src/game/road/bandsAbout.js";
import { landOf, nearestRoad, walkableAt } from "../src/game/road/ground.js";
import { hostilesStep } from "../src/game/road/hostiles.js";
import { driftStep, statePois } from "../src/game/road/wildPlaces.js";
import { newWorld } from "../src/game/save.js";
import { Town } from "../src/game/town.js";
import { always, FakeProvider } from "./helpers.js";

beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.realm = true;
});

const templates = loadCreatureTemplates();
const book = loadSpecies();
const ctx = (terrain: string, season = "summer"): NatureCtx => ({ terrain, season, frac: 0.4, water: () => false });

function town(seed = 1): Town {
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, always(0.5), seed);
  syncBeasts(world.realm!, store.beasts, world.day);
  return new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, generate: false });
}

function standAt(t: Town, x: number, y: number, hour = 12) {
  t.world.hour = hour;
  t.world.minute = 0;
  t.world.player.road = { x, y, steps: 0, from: t.world.player.site!, paid: {}, met: {}, seen: {} };
}

describe("N125 animals to hunt", () => {
  it("most stretches of forest hold game by day", () => {
    const specs = lightAnimals(book);
    const game = new Set(specs.filter((s) => s.game).map((s) => s.id));
    let withGame = 0;
    for (let cy = 0; cy < 10; cy++) for (let cx = 0; cx < 10; cx++) if (animalsInChunk(3, specs, cx, cy, 5, 9 * 60, ctx("forest")).some((g) => game.has(g.species))) withGame++;
    expect(withGame).toBeGreaterThan(50);
  });

  it("no stretch of country is without life for long, in any land (N132)", () => {
    const specs = lightAnimals(loadSpecies());
    for (const land of ["valley", "hills", "forest", "plains", "coast", "marsh"]) {
      let groups = 0;
      const seen = new Set<string>();
      for (let cy = 0; cy < 10; cy++) for (let cx = 0; cx < 10; cx++) for (const g of animalsInChunk(3, specs, cx, cy, 5, 9 * 60, { ...ctx(land), water: () => land === "marsh" || land === "coast" })) groups++, seen.add(g.species);
      expect(groups / 100, land).toBeGreaterThan(2.5);
      expect(seen.size, land).toBeGreaterThan(3);
    }
  });

  it("game can be taken from as far as it lets anyone come, and not from further", () => {
    for (const s of lightAnimals(book)) if (s.game) expect(huntReach(s.id)!).toBeGreaterThan(3);
    expect(huntReach("wren")).toBeNull();
    const t = town();
    const home = t.world.realm!.settlements[t.world.player.site!]!;
    t.walkMinutes = () => [];
    let tried = 0;
    let taken = 0;
    for (let r = 1; r < 14 && tried < 12; r++) for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      standAt(t, tileOf(home.pos.x) + dx * r * 90, tileOf(home.pos.y) + dy * r * 90, 9);
      const g = animalsNear(t, 60).find((x) => ["rabbit", "hare", "red_deer", "roe_deer", "partridge", "pheasant"].includes(x.species));
      if (!g) continue;
      standAt(t, g.x + 40, g.y, 9);
      const far = animalsNear(t, 80).find((x) => x.id === g.id);
      if (far && Math.hypot(far.x - t.world.player.road!.x, far.y - t.world.player.road!.y) > huntReach(g.species)! + 1) expect(huntAnimal(t, g.id).lines.join(" ")).toContain("too far off");
      // Walked up to: it backs off to just past where it bolts, which is near enough.
      standAt(t, g.x + 2, g.y, 9);
      const now = animalsNear(t, 80).find((x) => x.id === g.id);
      if (!now) continue;
      const said = huntAnimal(t, g.id).lines.join(" ");
      tried++;
      if (said.includes("You bring down")) taken++;
      expect(said).toMatch(/You bring down|You stalk|hunted bare/);
      expect(animalsNear(t, 80).some((x) => x.id === g.id)).toBe(false);
    }
    expect(tried).toBeGreaterThan(3);
    expect(taken).toBeGreaterThan(0);
  });
});

describe("N125 herbs to pick", () => {
  it("low plants stand between the rest, about one to every two hundred tiles", () => {
    const specs = plantSpecs(book);
    const low = new Set(specs.filter((s) => s.low).map((s) => s.id));
    let n = 0;
    for (let cy = 0; cy < 6; cy++) for (let cx = 0; cx < 6; cx++) {
      const here = plantsInChunk(3, specs, cx, cy, ctx("forest"));
      expect(new Set(here.map((p) => p.id)).size).toBe(here.length);
      n += here.filter((p) => low.has(p.species)).length;
    }
    const tiles = 36 * CHUNK * CHUNK;
    expect(tiles / n).toBeLessThan(200);
    expect(tiles / n).toBeGreaterThan(60);
  });

  it("every plant shown stands on open ground, where it can be walked up to", () => {
    const t = town();
    const home = t.world.realm!.settlements[t.world.player.site!]!;
    standAt(t, tileOf(home.pos.x) + 250, tileOf(home.pos.y) + 250);
    const seen = plantsSeen(t, 42);
    expect(seen.length).toBeGreaterThan(0);
    for (const p of seen) expect(walkableAt(landOf(t.world.realm!), p.x, p.y)).toBe(true);
    // What is shown is what can be gathered from beside it.
    const ready = seen.find((p) => p.ready);
    if (ready) {
      standAt(t, ready.x + 1, ready.y);
      expect(plantsNear(t, 3).some((p) => p.id === ready.id)).toBe(true);
    }
  });
});

describe("N125 bands of the wild off the road", () => {
  /** Stand off a pack's lair at an hour, with that pack whole. */
  function byLair(hour: number) {
    const t = town();
    const realm = t.world.realm!;
    const land = landOf(realm);
    for (const l of statePois(realm, land.data)) {
      const pack = l.kind === "lair" ? realm.packs[l.ref] : undefined;
      if (!pack || pack.species !== "wolf") continue;
      for (const [dx, dy] of [[120, 0], [0, 120], [-120, 0], [0, -120]] as const) {
        const at = { x: l.x + dx, y: l.y + dy };
        // Off the roads, so that only the band can come, not a pack out on its stretch.
        if (!walkableAt(land, at.x, at.y) || settledNear(t, at) || nearestRoad(land, at, 150)) continue;
        pack.count = pack.cap;
        syncBeasts(realm, t.store!.beasts, t.world.day);
        standAt(t, at.x, at.y, hour);
        if (bandsAbout(t, at).some((b) => b.pack.id === pack.id)) return { t, pack };
      }
    }
    throw new Error("no wolves' lair in open country");
  }

  /** Walk on the spot through the hours until a band comes out. */
  function meet(t: Town, hours: number[]): string[] {
    const lines: string[] = [];
    for (let day = 1; day < 12; day++) for (const h of hours) {
      t.world.day = day;
      t.world.hour = h;
      lines.push(...hostilesStep(t, seededRng(day * 100 + h)));
      if (Object.keys(t.roadCreatures).length > 0) return lines;
    }
    return lines;
  }

  it("they are tracked beasts, no more than the player could live through, and out once a day", () => {
    const { t } = byLair(22);
    meet(t, [20, 21, 22, 23]);
    const out = Object.values(t.roadCreatures);
    expect(out.length).toBeGreaterThan(0);
    expect(out.length).toBeLessThanOrEqual(bandParty(t));
    for (const c of out) {
      expect(c.beast).toBeTruthy();
      expect(t.store!.beasts.get(c.beast!)!.died).toBeNull();
    }
    const pack = out[0]!.packId!;
    for (const id of Object.keys(t.roadCreatures)) delete t.roadCreatures[id];
    for (let h = 0; h < 24; h++) {
      t.world.hour = h;
      expect(bandThisHour(t)?.owner).not.toBe(pack);
    }
  });

  it("by day they stop short and have not seen the player, until the player comes close", () => {
    const { t } = byLair(10);
    const lines = meet(t, [9, 10, 11, 12, 13, 14, 15]);
    const near = () => Math.min(...Object.values(t.roadCreatures).map((c) => Math.hypot(c.pos!.x - t.world.player.road!.x, c.pos!.y - t.world.player.road!.y)));
    expect(Object.keys(t.roadCreatures).length).toBeGreaterThan(0);
    for (let i = 0; i < 200; i++) lines.push(...hostilesStep(t, seededRng(i)));
    expect(near()).toBeGreaterThan(NOTICE);
    expect(t.roadRoused.size).toBe(0);
    expect(lines.join(" ")).not.toContain("comes on");
    // Up to the first of them: now they have seen the player.
    const c = Object.values(t.roadCreatures)[0]!;
    t.world.player.road!.x = c.pos!.x + 4;
    t.world.player.road!.y = c.pos!.y;
    const roused = hostilesStep(t, seededRng(7)).join(" ");
    expect(roused).toContain("has seen you, and comes on");
    expect(WATCH).toBeGreaterThan(NOTICE);
  });

  it("none come by the last houses", () => {
    const t = town();
    const f = landOf(t.world.realm!).footprints.get(t.site())!;
    standAt(t, f.x1 + 20, f.y0, 23);
    for (let h = 0; h < 24; h++) {
      t.world.hour = h;
      expect(bandThisHour(t)).toBeNull();
    }
  });
});

describe("N125 lost, but not stuck", () => {
  it("a step gone astray is never against rock or water", () => {
    const t = town();
    const land = landOf(t.world.realm!);
    const home = t.world.realm!.settlements[t.world.player.site!]!;
    t.world.player.map = { pois: {}, lost: { since: 1 } } as never;
    let astray = 0;
    for (let i = 0; i < 4000; i++) {
      const x = tileOf(home.pos.x) - 400 + (i % 80) * 10;
      const y = tileOf(home.pos.y) - 400 + Math.floor(i / 80) * 16;
      if (!walkableAt(land, x, y)) continue;
      t.world.player.road = { x, y, steps: 0, from: t.world.player.site!, paid: {}, met: {}, seen: {} };
      const s = driftStep(t, 1, 0);
      if (!s.astray) continue;
      astray++;
      expect(walkableAt(land, x + s.dx, y + s.dy)).toBe(true);
    }
    expect(astray).toBeGreaterThan(100);
  });
});

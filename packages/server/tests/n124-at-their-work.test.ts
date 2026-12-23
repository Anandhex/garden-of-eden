/**
 * N124: people are at the work they are said to be at, and working. A farmer is in a field and called one who is; a miner is at the mine;
 * whoever is out there is not in the village as well; and they get on with it while the player looks on.
 */
import { describe, expect, it, vi } from "vitest";
import { chunkAt, CHUNK, Ground, isWorkings, mineHill, minePath } from "@garden-of-eden/shared";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { plotsOf } from "../src/game/farm/fields.js";
import { commutersNear, commuteWords, minersAt, workPlacesOf } from "../src/game/road/commute.js";
import { groundAt, landOf, walkableAt } from "../src/game/road/ground.js";
import { heldSpot, holdNear } from "../src/game/road/hold.js";
import { fieldsRound, placeNear } from "../src/game/road/placed.js";
import { shareOut } from "../src/game/road/shore.js";
import { newWorld } from "../src/game/save.js";
import { Town } from "../src/game/town.js";
import { siteMap } from "../src/web/sites.js";
import { always, FakeProvider } from "./helpers.js";
import { worldAt } from "./worlds.js";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const templates = loadCreatureTemplates();

/** A mining place on an ordinary dry working day, its people about their day. */
function miningTown() {
  const { realm, store } = worldAt(1, 10);
  const world = newWorld({}, templates, always(0.5), 1);
  world.realm = realm;
  world.day = realm.day;
  const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store });
  const land = landOf(realm);
  const mines = land.data.places.filter(isWorkings).map((p) => p.id.split(":")[1]!);
  for (let day = realm.day; day < realm.day + 10; day++) {
    world.day = day;
    for (const site of mines) {
      const s = realm.settlements[site]!;
      const f = land.footprints.get(site);
      if (!f || !s.fields?.kept || store.people.count(site) > 400) continue;
      placeNear(realm, land, { x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 }, 0);
      const { sim, day: today } = town.crowdSeen(site, siteMap(s, "village", realm));
      if (!sim || today.weather !== "clear" || today.service || today.festival || today.farm?.yard || today.shut?.length) continue;
      if (!sim.roster.people.some((p) => p.job === "miner" && sim.outOn(p, day, today).some((x) => x.from < 660 && x.to > 660))) continue;
      const at = { x: f.x0, y: f.y0 };
      return { town, world, realm, land, site, sim, today, day, at };
    }
  }
  throw new Error("no mining place with a dry working day");
}

describe("N124 at their work", () => {
  const w = miningTown();
  const near = (hour: number, minute = 0) => {
    w.world.hour = hour;
    w.world.minute = minute;
    return commutersNear(w.town, 3000, w.at).filter((c) => c.from === w.site);
  };

  it("farmers work their fields and are said to; miners work at the mine", () => {
    const here = near(11).filter((c) => c.where === "working");
    const farmers = here.filter((c) => c.job === "farmer");
    const miners = here.filter((c) => c.job === "miner");
    expect(farmers.length).toBeGreaterThan(0);
    const plots = new Map(fieldsRound(plotsOf(w.realm, w.realm.settlements[w.site]!, w.day), w.land, w.site).map((p) => [p.id, p]));
    for (const c of farmers) {
      const p = plots.get(c.to)!;
      expect(commuteWords(c)).not.toMatch(/mine/);
      expect(c.x >= p.x - 4 && c.x < p.x + p.w + 4 && c.y >= p.y - 4 && c.y < p.y + p.h + 4, c.name).toBe(true);
    }
    const mine = workPlacesOf(w.land.draw, w.site).mine!;
    for (const c of miners) {
      expect(commuteWords(c)).toMatch(/mine|dinner/);
      expect(Math.hypot(c.x - mine.at.x, c.y - mine.at.y)).toBeLessThan(12);
      expect(walkableAt(w.land, c.x, c.y)).toBe(true);
    }
    expect(minersAt(w.town, w.site).length).toBeGreaterThanOrEqual(miners.length);
  });

  it("nobody is out at work and in the village at once, and each trade goes to its own place", () => {
    for (const hour of [7, 9, 12, 15, 18]) {
      for (const c of near(hour)) {
        const p = w.sim.person(c.person)!;
        expect(w.sim.at(p, w.day, hour * 60, w.today).visible, `${c.name} at ${hour}`).toBe(false);
        expect(c.to.split(":")[0]).toBe({ farmer: "pl", miner: "workings", carter: "workings", hunter: "woods", herbalist: "woods", fisher: "water", guard: "workings" }[c.job]);
      }
    }
    expect(near(23)).toHaveLength(0);
  });

  it("they get on with it: moving along the row, a tool in hand, and only those beside the player keep to their spot", () => {
    const before = new Map(near(10).filter((c) => c.where === "working").map((c) => [c.person, c]));
    const after = near(10, 12).filter((c) => c.where === "working" && c.job === "farmer" && before.has(c.person));
    expect(after.length).toBeGreaterThan(0);
    expect(after.filter((c) => c.x !== before.get(c.person)!.x || c.y !== before.get(c.person)!.y).length).toBeGreaterThan(after.length / 2);
    expect(after.filter((c) => c.hold).length).toBeGreaterThan(after.length / 2);
    const c = near(10, 12).find((x) => x.where === "working" && x.job === "farmer")!;
    w.world.player.road = { x: c.x + 8, y: c.y, steps: 0, from: w.site, paid: {}, met: {}, seen: {} };
    holdNear(w.town);
    expect(heldSpot(w.world.player.road, c.person)).toBeNull();
    w.world.player.road.x = c.x + 1;
    holdNear(w.town);
    expect(heldSpot(w.world.player.road, c.person)).toMatchObject({ x: c.x, y: c.y });
    w.world.player.road.x = c.x + 10;
    holdNear(w.town);
    expect(heldSpot(w.world.player.road, c.person)).toBeNull();
    delete w.world.player.road;
  });

  it("fishers stand on dry ground with water before them, each at their own spot, and come and go on foot", () => {
    const { town, world, realm, land } = w;
    const day = world.day;
    let seen = 0;
    for (const s of Object.values(realm.settlements)) {
      if (!/coast|marsh/.test(s.terrain) || s.abandoned || s.fallen || s.population > 400 || seen >= 2) continue;
      const f = land.footprints.get(s.id);
      if (!f || !town.store!.people.loadSite(s.id, "full").some((r) => r.job === "fisher")) continue;
      const at = { x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 };
      placeNear(realm, land, at, 0);
      const fishers = (hour: number, minute = 0) => {
        world.hour = hour;
        world.minute = minute;
        return commutersNear(town, 3000, at).filter((c) => c.from === s.id && c.job === "fisher");
      };
      for (let d = day; d < day + 4; d++) {
        world.day = d;
        const working = fishers(11).filter((c) => c.where === "working");
        if (working.length === 0) continue;
        seen++;
        for (const c of working) {
          const [dx, dy] = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[c.facing!] as [number, number];
          expect(walkableAt(land, c.x, c.y), c.name).toBe(true);
          expect(groundAt(land, c.x + dx, c.y + dy), c.name).toBe(Ground.water);
          expect(commuteWords(c)).toMatch(/water/);
        }
        expect(new Set(working.map((c) => `${c.x},${c.y}`)).size).toBe(working.length);
        for (let m = 300; m < 1260; m += 7) for (const c of fishers(Math.floor(m / 60), m % 60)) expect(walkableAt(land, c.x, c.y), `${c.name} at ${m}`).toBe(true);
        expect(fishers(23)).toHaveLength(0);
        break;
      }
    }
    world.day = day;
    expect(seen).toBeGreaterThan(0);
  });

  it("a big crew of fishers spreads over the waters round, a few to each, and nobody shares a spot", () => {
    const shore = (x: number) => ({ gate: { x: 0, y: 0 }, at: { x, y: 0 }, banks: [0, 1, 2, 3, 4, 5].map((i) => ({ x, y: i * 3, facing: "n" as const, way: [] })) });
    const shores = [40, 80, 120, 160, 200].map(shore);
    const crew = (n: number) => Array.from({ length: n }, (_, k) => shareOut(shores, k, n)!);
    const each = (n: number) => shores.map((s) => crew(n).filter((c) => c.shore === s && c.bank).length);
    expect(each(3)).toEqual([3, 0, 0, 0, 0]);
    expect(each(18)).toEqual([4, 4, 4, 3, 3]);
    expect(each(52)).toEqual([6, 6, 6, 6, 6]);
    expect(new Set(crew(18).map((c) => c.bank)).size).toBe(18);
    expect(shareOut([], 0, 4)).toBeNull();
  });

  it("a working mine is a hill with its mouth to the south, and the path to it goes round, whichever side the road is on", () => {
    const at = { x: 40, y: 40 };
    for (const on of [{ x: 40, y: 54 }, { x: 40, y: 26 }, { x: 54, y: 40 }, { x: 28, y: 30 }]) {
      const p = { id: "workings:x", kind: "mine" as const, name: "a mine", road: "r", t: 0, at, on };
      const h = mineHill(p);
      const way = minePath(p);
      expect(way[0]).toEqual(on);
      for (let i = 1; i < way.length; i++) for (let k = 0; k <= 60; k++) {
        const x = Math.round(way[i - 1]!.x + ((way[i]!.x - way[i - 1]!.x) * k) / 60);
        const y = Math.round(way[i - 1]!.y + ((way[i]!.y - way[i - 1]!.y) * k) / 60);
        expect(x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h, `${JSON.stringify(on)} ${x},${y}`).toBe(false);
      }
    }
    const mine = workPlacesOf(w.land.draw, w.site).mine!;
    const c = chunkAt(w.land.draw, Math.floor(mine.at.x / CHUNK), Math.floor(mine.at.y / CHUNK));
    expect(c.tiles[(mine.at.y - c.cy * CHUNK) * CHUNK + mine.at.x - c.cx * CHUNK]).toBe(Ground.cave);
  });
});

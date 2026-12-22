/**
 * N106: one open world. Settlements lie on the road's land at their true size, joined to its roads; the player walks over their edge and back
 * with no other map; and the land is kept in a square round the player.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { LAND_KEEP, LAND_LOAD, LAND_PATCH, landFar } from "@garden-of-eden/shared/view";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { landOf, walkableAt } from "../src/game/road/ground.js";
import { placedAt, placeNear, tileIn, type PlacedMap, type Way } from "../src/game/road/placed.js";
import { PLAYER_PACE } from "../src/game/road/walk.js";
import { heldSpot, holdNear, partiesNear, partySpots } from "../src/game/road/hold.js";
import { launch } from "../src/game/road/journeys.js";
import { crowdMapOf, wayToWork } from "../src/game/road/leaving.js";
import { needsOf } from "../src/game/road/needs.js";
import { newWorld } from "../src/game/save.js";
import { Town } from "../src/game/town.js";
import { always, FakeProvider } from "./helpers.js";

beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.realm = true;
});

function townOf(seed: number, openLand = true, generate = false): Town {
  const templates = loadCreatureTemplates();
  const town = new Town({ personas: {}, creatureTemplates: templates, world: newWorld({}, templates, always(0.5), seed), llm: new FakeProvider(), generate });
  town.openLand = openLand;
  return town;
}

/** Can a building's door be walked to from here, inside the place? */
function reachesDoor(p: PlacedMap, from: { x: number; y: number }, solid: (x: number, y: number) => boolean): boolean {
  const seen = new Set<string>([`${from.x},${from.y}`]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    if (tileIn(p, c.x - p.x0, c.y - p.y0) === "door" && p.built[(c.y - p.y0) * p.map.w + c.x - p.x0]) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = { x: c.x + dx, y: c.y + dy };
      if (n.x < p.x0 || n.y < p.y0 || n.x > p.x1 || n.y > p.y1 || seen.has(`${n.x},${n.y}`) || solid(n.x, n.y)) continue;
      seen.add(`${n.x},${n.y}`);
      queue.push(n);
    }
  }
  return false;
}

describe("N106 places on the open land", () => {
  it("the places round the start lie at their true size, clear of each other, each with a road in that leads to its doors; the road data is untouched", () => {
    const town = townOf(1);
    const realm = town.world.realm!;
    const data = JSON.stringify(roadDataOf(realm));
    const land = landOf(realm);
    const here = land.footprints.get(town.site())!;
    const middle = (f: typeof here) => ({ x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 });
    const c = middle(here);
    const near = [...land.footprints.values()].sort((a, b) => Math.hypot(middle(a).x - c.x, middle(a).y - c.y) - Math.hypot(middle(b).x - c.x, middle(b).y - c.y)).slice(0, 8);
    const placed: PlacedMap[] = [];
    for (const f of near) {
      placeNear(realm, land, middle(f), 0);
      const p = land.placed.get(f.id)!;
      expect(p, f.id).toBeTruthy();
      expect([p.x1 - p.x0 + 1, p.y1 - p.y0 + 1]).toEqual([p.map.w, p.map.h]);
      expect(p.ways.length, `${f.id} has no road in`).toBeGreaterThan(0);
      for (const w of p.ways) {
        expect(placedAt(land, w.at.x, w.at.y)).toBe(p);
        expect(placedAt(land, w.out.x, w.out.y)).not.toBe(p);
      }
      expect(p.ways.some((w) => reachesDoor(p, w.at, (x, y) => !walkableAt(land, x, y))), `${f.id}: no road leads to a door`).toBe(true);
      placed.push(p);
    }
    placed.forEach((a, i) => {
      for (const b of placed.slice(i + 1)) expect(a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0, `${a.id} and ${b.id} overlap`).toBe(true);
    });
    // The simulation's own roads and distances don't know of it.
    expect(JSON.stringify(roadDataOf(realm))).toBe(data);
  });
});

describe("N106 over the edge", () => {
  it("out of a place and back in: the same spot on the land, wherever along the edge", () => {
    const town = townOf(1);
    const realm = town.world.realm!;
    const site = town.site();
    const p = town.placedHere()!;
    expect(p.id).toBe(site);
    const land = landOf(realm);
    const straight = (w: Way) => Math.abs(w.at.x - w.out.x) + Math.abs(w.at.y - w.out.y) === 1;
    // A road's way in, and an open spot of the edge no road comes to.
    const spots: Array<{ at: { x: number; y: number }; out: { x: number; y: number } }> = p.ways.filter(straight).slice(0, 1);
    for (let y = p.y0; y <= p.y1; y++) {
      if (!walkableAt(land, p.x0, y) || !walkableAt(land, p.x0 - 1, y) || p.ways.some((w) => Math.hypot(w.at.x - p.x0, w.at.y - y) < 6)) continue;
      spots.push({ at: { x: p.x0, y }, out: { x: p.x0 - 1, y } });
      break;
    }
    expect(spots.length).toBeGreaterThan(0);
    for (const s of spots) {
      town.stepOut(s.out);
      expect(town.world.player.road).toMatchObject({ x: s.out.x, y: s.out.y, from: site });
      expect(town.placedHere()).toBeNull();
      const r = town.road.step(s.at.x - s.out.x, s.at.y - s.out.y, () => []);
      expect(r).toMatchObject({ ok: true, entered: site, at: { x: s.at.x - p.x0, y: s.at.y - p.y0 } });
      expect(town.world.player.road).toBeUndefined();
      expect(town.site()).toBe(site);
    }
  });

  it("nobody is left standing on the road under a town's real map", () => {
    const town = townOf(1);
    const p = town.placedHere()!;
    town.stepOut({ x: (p.x0 + p.x1) >> 1, y: (p.y0 + p.y1) >> 1 });
    town.clearOfPlaces();
    const at = town.world.player.road!;
    expect(placedAt(landOf(town.world.realm!), at.x, at.y)).toBeUndefined();
  });

  it("switched off, the road map keeps its gates and no place is set down", () => {
    const town = townOf(1, false);
    expect(town.placedHere()).toBeNull();
    town.leaveByRoad();
    expect(town.world.player.road).toBeDefined();
    town.clearOfPlaces();
    town.road.step(1, 0, () => []);
    expect(landOf(town.world.realm!).placed.size).toBe(0);
  });
});

describe("N106 coming up on a place", () => {
  it("its notables and the village's animals are there before the player is over its edge, and they are the ones met inside", () => {
    const town = townOf(1, true, true);
    const world = town.world;
    const realm = world.realm!;
    const land = landOf(realm);
    const start = land.footprints.get(town.site())!;
    // The nearest place never visited that has farms (so a horse in its paddock) and someone of note.
    const site = [...land.footprints.values()]
      .filter((f) => f.id !== start.id && (realm.settlements[f.id]?.buildings.farms ?? 0) > 0 && Object.values(realm.figures).some((x) => x.alive && x.home === f.id && x.role !== "beast"))
      .sort((a, b) => Math.hypot(a.x0 - start.x0, a.y0 - start.y0) - Math.hypot(b.x0 - start.x0, b.y0 - start.y0))[0]!;
    placeNear(realm, land, { x: (site.x0 + site.x1) >> 1, y: (site.y0 + site.y1) >> 1 }, 0);
    const p = land.placed.get(site.id)!;
    const way = p.ways[0]!;
    expect(town.aboutAt(site.id)).toEqual([]);
    town.stepOut(way.out);
    town.comeNear();
    const seen = town.aboutAt(site.id);
    expect(seen.length).toBeGreaterThan(0);
    // Out and about by their own day, though the player isn't there.
    world.hour = 11;
    expect(seen.some((id) => town.placeOf(id, site.id) !== null)).toBe(true);
    const horse = Object.values(world.sites![site.id]!.creatures).find((c) => c.template === "horse")!;
    expect(horse.pos).toBeTruthy();
    const den = p.map.dens.paddock!;
    expect(horse.pos!.x >= den.x0 && horse.pos!.x <= den.x1 && horse.pos!.y >= den.y0 && horse.pos!.y <= den.y1).toBe(true);
    const at = { ...horse.pos! };
    // Inside, nobody is made twice and nothing has moved.
    town.arriveAt(site.id);
    town.respawn();
    expect(town.aboutAt(site.id).filter((id) => seen.includes(id))).toEqual(seen);
    const horses = Object.values(town.creaturesHere()).filter((c) => c.template === "horse");
    expect(horses.map((c) => c.uid)).toEqual([horse.uid]);
    expect(horses[0]!.pos).toEqual(at);
  });
});

describe("N106 the square of land round the player", () => {
  it("what is sent is never dropped at once, and what is far behind is", () => {
    const player = { x: 1000, y: -500 };
    const first = (v: number) => Math.floor(v / LAND_PATCH) * LAND_PATCH;
    for (const d of [-LAND_LOAD, 0, LAND_LOAD]) expect(landFar(first(player.x + d), first(player.y + d), player)).toBe(false);
    expect(landFar(first(player.x + LAND_KEEP + LAND_PATCH), player.y, player)).toBe(true);
    expect(landFar(player.x, first(player.y - LAND_KEEP - LAND_PATCH), player)).toBe(true);
  });
});

describe("N106 one pace of time", () => {
  const minuteOf = (t: Town) => t.world.day * 1440 + t.world.hour * 60 + (t.world.minute ?? 0);

  it("seven tiles of the road pass a minute, the pace of everyone on it, and tire the player by the distance", () => {
    const town = townOf(1);
    town.leaveByRoad();
    const p = town.world.player;
    const start = minuteOf(town);
    const food = needsOf(p, start).food;
    let cost = 0;
    let steps = 0;
    for (let i = 0; i < 40; i++) {
      const c = town.road.cost();
      const r = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => (i % 2 ? [-dx!, -dy!] : [dx!, dy!])).some(([dx, dy]) => {
        if (!p.road || !walkableAt(landOf(town.world.realm!), p.road.x + dx!, p.road.y + dy!)) return false;
        const out = town.road.step(dx!, dy!);
        return out.ok && !out.entered;
      });
      if (!r || !p.road || p.road.pending) break;
      steps++;
      cost += c;
    }
    expect(steps).toBeGreaterThan(5);
    expect(minuteOf(town) - start).toBeGreaterThanOrEqual(Math.floor(cost / PLAYER_PACE) - 1);
    expect(minuteOf(town) - start).toBeLessThanOrEqual(Math.ceil(cost / PLAYER_PACE) + 1);
    // Seven steps tire as a minute of a traveller's walk does: next to nothing in a few dozen steps.
    expect(food - needsOf(p, 0).food).toBeLessThan(1);
  });

  it("a party stops as the player comes near, and goes on once they have gone", () => {
    const town = townOf(1);
    const realm = town.world.realm!;
    const land = landOf(realm);
    const r = land.data.roads.find((x) => !x.id.startsWith("spur:") && x.length > 1500 && !x.pass)!;
    town.leaveByRoad();
    const m = town.road.minute();
    const j = launch(realm, land.data, { kind: "market", party: [{ person: "tst:1", name: "Ann", role: "farmer", gender: "female" }, { person: "tst:2", name: "Bet", role: "farmer", gender: "female" }], path: [r.a, r.b], depart: m - 60, purpose: "going to market" })!;
    expect(j).toBeTruthy();
    // Some minute of it that they are walking, on the open road.
    const first = partySpots(null, land.data, j, m);
    const later = partySpots(null, land.data, j, m + 20);
    expect(Math.hypot(first[0]!.x - later[0]!.x, first[0]!.y - later[0]!.y)).toBeGreaterThan(50);
    const road = town.world.player.road!;
    road.x = Math.round(first[0]!.x) + 8;
    road.y = Math.round(first[0]!.y);
    holdNear(town);
    expect(heldSpot(road, "tst:1")).toMatchObject({ x: first[0]!.x, y: first[0]!.y });
    expect(partySpots(road, land.data, j, m + 20)).toEqual(first.map((p) => expect.objectContaining({ x: p.x, y: p.y })));
    expect(partiesNear(town, 20)).toContain(j);
    // Far off, they are let go, and walk where their day has them.
    road.x += 60;
    holdNear(town);
    expect(heldSpot(road, "tst:1")).toBeNull();
    expect(partySpots(road, land.data, j, m + 20)[0]).toMatchObject({ x: later[0]!.x, y: later[0]!.y });
  });
});

describe("N106 no edge to a village", () => {
  it("those who work outside go out where the road to their work leaves the place, not by a west gate", () => {
    const town = townOf(1);
    const realm = town.world.realm!;
    const land = landOf(realm);
    const works = land.data.places.filter((q) => q.id.startsWith("workings:")).slice(0, 3);
    expect(works.length).toBeGreaterThan(0);
    for (const w of works) {
      const site = w.id.split(":")[1]!;
      const f = land.footprints.get(site)!;
      placeNear(realm, land, { x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 }, 0);
      const p = land.placed.get(site)!;
      const way = wayToWork(p, land.data, w.id)!;
      const ground = crowdMapOf(p.map, p, land.data);
      const zone = ground.zones.find((z) => z.id === "exit_road")!;
      const [x, y] = [way.at.x - p.x0, way.at.y - p.y0];
      expect(x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1, site).toBe(true);
      // The lane they walk out by is on the ground they walk on, and the same map gives the same ground.
      expect(ground.tiles[y]![x]).toBe(tileIn(p, x, y));
      expect(crowdMapOf(p.map, p, land.data)).toBe(ground);
      if (p.ways.some((q) => q.road === w.road)) expect(way.road).toBe(w.road);
    }
    // The map by itself (a world with no open land) keeps the way out it was made with.
    const map = land.placed.get(works[0]!.id.split(":")[1]!)!.map;
    expect(crowdMapOf(map, null, null).zones).toBe(map.zones);
  });
});

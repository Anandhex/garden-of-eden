import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { landOf, walkableAt } from "../src/game/road/ground.js";
import { localityOf } from "../src/game/road/localities.js";
import { placedAt, placeNear, type PlacedMap } from "../src/game/road/placed.js";
import { newWorld } from "../src/game/save.js";
import type { AreaId } from "../src/game/schedule.js";
import { Town } from "../src/game/town.js";
import { always, FakeProvider } from "./helpers.js";

/** N117: woods, camps and mine mouths lie on the open land, clear of everything, and are walked into and out of over any edge. */
beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.realm = true;
});

function townOf(seed: number): Town {
  const templates = loadCreatureTemplates();
  const town = new Town({ personas: {}, creatureTemplates: templates, world: newWorld({}, templates, always(0.5), seed), llm: new FakeProvider(), generate: false });
  town.openLand = true;
  return town;
}

const meet = (a: PlacedMap, b: PlacedMap) => !(a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0);

/** An open spot on an edge of a placed map with open land beyond it. */
function edgeOf(land: ReturnType<typeof landOf>, p: PlacedMap): { at: { x: number; y: number }; out: { x: number; y: number } } | null {
  for (let y = p.y0; y <= p.y1; y++) for (const [x, dx] of [[p.x0, -1], [p.x1, 1]] as const) if (walkableAt(land, x, y) && walkableAt(land, x + dx, y) && !placedAt(land, x + dx, y)) return { at: { x, y }, out: { x: x + dx, y } };
  for (let x = p.x0; x <= p.x1; x++) for (const [y, dy] of [[p.y0, -1], [p.y1, 1]] as const) if (walkableAt(land, x, y) && walkableAt(land, x, y + dy) && !placedAt(land, x, y + dy)) return { at: { x, y }, out: { x, y: y + dy } };
  return null;
}

describe("N117 woods, camps and mines on the open land", () => {
  it("each is set down whole and clear of the others and of the villages; the road data is untouched", () => {
    const town = townOf(1);
    const realm = town.world.realm!;
    const land = landOf(realm);
    const data = JSON.stringify(roadDataOf(realm));
    const wanted = [
      ...land.data.places.filter((m) => m.area && m.kind !== "mine").slice(0, 5).map((m) => [m.area!.site, m.area!.id] as const),
      ...land.data.places.filter((m) => m.area && m.kind === "mine").slice(0, 3).map((m) => [m.area!.site, "mine"] as const),
    ];
    expect(wanted.length).toBeGreaterThan(5);
    const placed = [...new Set(wanted.map(([site, area]) => localityOf(realm, land, site, area as AreaId)).filter((p) => !!p))] as PlacedMap[];
    // Room is found for nearly all of them; one with none keeps the old way in.
    expect(placed.length).toBeGreaterThanOrEqual(wanted.length - 2);
    for (const p of placed) {
      expect([p.x1 - p.x0 + 1, p.y1 - p.y0 + 1]).toEqual([p.map.w, p.map.h]);
      for (const q of land.placed.values()) if (q !== p) expect(meet(p, q), `${p.id} lies on ${q.id}`).toBe(false);
      expect(edgeOf(land, p), `${p.id} can't be walked into`).toBeTruthy();
    }
    expect(JSON.stringify(roadDataOf(realm))).toBe(data);
  });

  it("over the edge into the woods and out again: the same spot of the land, with no other map between", () => {
    const town = townOf(1);
    const realm = town.world.realm!;
    const land = landOf(realm);
    const mark = land.data.places.filter((m) => m.area && m.kind !== "mine")[0]!;
    const site = mark.area!.site;
    const p = localityOf(realm, land, site, mark.area!.id as AreaId)!;
    const e = edgeOf(land, p)!;
    town.stepOut(e.out);
    placeNear(realm, land, e.out, 60);
    expect(town.placedHere()).toBeNull();
    const r = town.road.step(e.at.x - e.out.x, e.at.y - e.out.y, () => []);
    expect(r).toMatchObject({ ok: true, entered: site, at: { x: e.at.x - p.x0, y: e.at.y - p.y0 } });
    expect(town.area()).toBe(p.area);
    expect(town.placedHere()?.id).toBe(p.id);
    town.stepOut(e.out);
    expect(town.world.player.road).toMatchObject(e.out);
    expect(town.area()).toBe("village");
  });
});

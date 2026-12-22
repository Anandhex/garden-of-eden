/**
 * The scenes of the 2.5D view: every one has ground of its own on the place's map (never on a building, a street or a wall), and the only
 * people in them are the place's own, sent there by the server for a few hours (view/cast.ts).
 */
import { CrowdSim, type CrowdDay } from "@garden-of-eden/shared";
import { SCENES, layStage, type Stage } from "@garden-of-eden/shared/view";
import { beforeAll, describe, expect, it } from "vitest";
import { generateRealm } from "../../server/src/game/realm/generate.js";
import { rosterFor } from "../../server/src/game/realm/townsfolk.js";
import type { Realm } from "../../server/src/game/realm/types.js";
import { castOf } from "../../server/src/view/cast.js";
import type { Locale } from "../../server/src/view/locale.js";
import { siteMap } from "../../server/src/web/sites.js";
import { outfitOf } from "../src/adapter/web/iso/dress";

let realm: Realm;
let site: string;
let map: ReturnType<typeof siteMap>;
let stage: Stage;

beforeAll(() => {
  realm = generateRealm(7);
  const s = Object.values(realm.settlements).find((x) => x.kind === "town")!;
  site = s.id;
  map = siteMap(s, "village", realm);
  stage = layStage(map);
});

describe("the ground each scene has", () => {
  it("lays nearly every scene, the same way each time", () => {
    expect(Object.keys(stage.spots).length).toBeGreaterThan(SCENES.length * 0.9);
    expect(layStage(map)).toEqual(stage);
  });

  it("keeps scenes on the map and off buildings, walls, water and trees", () => {
    for (const [id, s] of Object.entries(stage.spots)) {
      expect(s.x >= 1 && s.y >= 1 && s.x + s.w < map.w && s.y + s.h < map.h, id).toBe(true);
      // A battle is fought over whatever is there.
      if (id === "battle") continue;
      for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) expect(["grass", "path"], `${id} at ${x},${y}`).toContain(map.tiles[y]![x]);
      expect(map.buildings.some((b) => s.x < b.x + b.w && s.x + s.w > b.x && s.y < b.y + b.h && s.y + s.h > b.y), id).toBe(false);
    }
  });

  it("keeps the ditch and palisade off the streets", () => {
    expect(stage.ring.length).toBeGreaterThan(0);
    for (const r of stage.ring) for (let y = Math.min(r.y0, r.y1); y <= Math.max(r.y0, r.y1); y++) for (let x = Math.min(r.x0, r.x1); x <= Math.max(r.x0, r.x1); x++) expect(map.tiles[y]![x]).toBe("grass");
  });
});

describe("who is in the scenes", () => {
  it("sends only the place's own people, each to one part, and the crowd walks them there", () => {
    const roster = rosterFor(realm, site, map, 1)!;
    const people = roster.people;
    const locale = { devotion: { preacher: { name: "Brother Odo", crowd: 10 } } } as unknown as Locale;
    const today = { weather: "clear" as const, festival: false };
    const cast = castOf({ realm, site, day: 1, locale, stage, map, people, today });
    expect(cast.length).toBeGreaterThan(0);
    const ids = new Set(people.map((p) => p.id));
    expect(cast.every((c) => ids.has(c.id))).toBe(true);
    expect(new Set(cast.map((c) => c.id)).size).toBe(cast.length);
    expect(new Set(cast.map((c) => `${c.x},${c.y}`)).size).toBe(cast.length);

    const sim = new CrowdSim(map, roster);
    const day: CrowdDay = { ...today, cast };
    const c = cast[0]!;
    const at = sim.at(people.find((p) => p.id === c.id)!, 1, Math.floor((c.from + c.to) / 2), day);
    expect({ x: at.x, y: at.y, doing: at.doing }).toEqual({ x: c.x, y: c.y, doing: c.doing });
  });

  it("sends nobody out into a storm", () => {
    const roster = rosterFor(realm, site, map, 1)!;
    const people = roster.people;
    const locale = { devotion: { preacher: { name: "Brother Odo", crowd: 10 } } } as unknown as Locale;
    expect(castOf({ realm, site, day: 1, locale, stage, map, people, today: { weather: "storm", festival: false } })).toEqual([]);
  });
});

describe("what people wear", () => {
  it("shows a people, a trade and an age", () => {
    const look = (l: object) => outfitOf({ sprite: "people/body", ...l } as Parameters<typeof outfitOf>[0], 7);
    expect(look({ species: "elf" }).ears).toBe(true);
    expect(look({ species: "orc" }).tusks).toBe(true);
    expect(look({ species: "dwarf", sex: "m", age: "adult" }).beard).toBe(true);
    expect(look({ job: "guard", age: "adult" }).hat).toBe("helmet");
    expect(look({ job: "guard", age: "child" }).hat).toBeNull();
    expect(look({ job: "blacksmith", age: "adult" }).apron).not.toBeNull();
  });
});

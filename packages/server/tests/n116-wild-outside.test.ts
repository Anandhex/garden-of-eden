/** N116: the animals outside a village are seen from inside it, the same ones the road shows from the same spot. */
import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { animalsNear } from "../src/game/nature/wild.js";
import { landOf } from "../src/game/road/ground.js";
import { wildNear } from "../src/game/road/wild.js";
import { newWorld } from "../src/game/save.js";
import { Town } from "../src/game/town.js";
import { always, FakeProvider } from "./helpers.js";

beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.realm = true;
});

describe("N116 the wild past the last house", () => {
  it("shows nothing without a place to look from, and from a village the same animals as the road does", () => {
    const templates = loadCreatureTemplates();
    const town = new Town({ personas: {}, creatureTemplates: templates, world: newWorld({}, templates, always(0.5), 1), llm: new FakeProvider(), generate: false });
    town.openLand = true;
    expect([...wildNear(town), ...animalsNear(town)]).toEqual([]);
    const f = landOf(town.world.realm!).footprints.get(town.site())!;
    let seen = 0;
    for (const hour of [6, 12, 20]) {
      town.world.hour = hour;
      for (const at of [{ x: f.x0, y: f.y0 }, { x: f.x1, y: f.y1 }]) {
        const inside = [wildNear(town, 60, at), animalsNear(town, 60, at)];
        town.world.player.road = { ...at, steps: 0, from: town.site(), paid: {}, met: {}, seen: {} };
        expect([wildNear(town), animalsNear(town)]).toEqual(inside);
        delete town.world.player.road;
        seen += inside.flat().length;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

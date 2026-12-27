/**
 * The Jump page (game/town.ts jumpTo, realm/view.ts jumpsOf): stand in any place of the realm at once, to look it over.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { jumpsOf } from "../src/game/realm/view.js";
import { makeWorldTown } from "./helpers.js";

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
});

describe("jumping between places", () => {
  it("lists every place people live in, the greatest kinds first, and none that is given up", () => {
    const realm = makeWorldTown().world.realm!;
    const all = Object.values(realm.settlements);
    const gone = all.find((s) => s.kind === "hamlet")!;
    gone.abandoned = true;
    const list = jumpsOf(realm);
    expect(list).toHaveLength(all.filter((s) => !s.abandoned).length);
    expect(list.some((j) => j.id === gone.id)).toBe(false);
    const kinds = [...new Set(list.map((j) => j.kind))];
    expect(kinds).toEqual(["capital", "city", "town", "village", "hamlet"].filter((k) => kinds.includes(k)));
  });

  it("puts the player at the gate, out of the room or off the road they were on, with no time or coin gone", () => {
    const town = makeWorldTown();
    const { world } = town;
    const to = jumpsOf(world.realm!).find((j) => j.kind === "town" && j.id !== town.site())!.id;
    const was = { day: world.day, hour: world.hour, minute: world.minute, money: world.player.money };
    town.leaveByRoad();
    expect(world.player.road).toBeDefined();
    expect(town.jumpTo(to).ok).toBe(true);
    expect(town.site()).toBe(to);
    expect(world.player.road).toBeUndefined();
    expect(world.player.inside).toBeUndefined();
    expect(world.player.place).toBe("gate");
    expect({ day: world.day, hour: world.hour, minute: world.minute, money: world.player.money }).toEqual(was);
  });

  it("stays put for a place that isn't there", () => {
    const town = makeWorldTown();
    const from = town.site();
    expect(town.jumpTo("nowhere").ok).toBe(false);
    expect(town.site()).toBe(from);
  });
});

import { describe, expect, it, vi } from "vitest";
import { adjustRel } from "../src/game/chatter/rel.js";
import { callBeside, callerHere, callTick, reasonOf } from "../src/game/live/callers.js";
import { livePlace, liveState } from "../src/game/live/model.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { worldAt } from "./worlds.js";

/** N119: people speak to the player under a roof and on the road too, with nobody walking over. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const here = (where: Record<string, unknown>) => {
  const w = worldAt(1, 1);
  const day = w.realm.day;
  const world = { day, hour: 10, minute: 0, realm: w.realm, seed: w.realm.seed, position: { x: 10, y: 10 }, player: { name: "Wren", money: 50, hp: 30, maxHp: 30, renown: 0, inventory: {}, place: "square", attributes: { strength: 12, agility: 12, endurance: 12, intelligence: 12, charisma: 12 }, ...where }, events: [] } as never as Parameters<typeof reasonOf>[1];
  const ctx = { realm: w.realm, store: w.store };
  const [a, b] = (w.store.people.loadSite(w.start, "full") as PersonRow[]).filter((r) => r.death === null && day - r.born_day > 48 * 16) as [PersonRow, PersonRow];
  const lv = liveState(w.realm);
  lv.day = day;
  lv.hold = [w.start];
  const place = livePlace(w.realm, w.start);
  place.calls = { next: 0, n: 0, done: [] };
  adjustRel(w.store, a.id, "player", { affection: 40, trust: 30 }, day);
  return { ...w, day, world, ctx, a, b, place };
};

describe("N119 people beside the player", () => {
  it("someone in the room turns to them, and is answered there; not in another room", () => {
    const w = here({ inside: { site: "x", building: 3, x: 1, y: 1 } });
    const room = { on: "inside" as const, ids: [w.a.id], building: 3 };
    callBeside(w.ctx, w.world, w.start, 600, w.place, room);
    expect(w.place.calls!.now).toMatchObject({ who: w.a.id, on: "inside", building: 3 });
    expect(callTick(w.ctx, w.world, w.day, 601, w.place, undefined, room)[0]).toMatch(/turns to you\. “/);
    expect(callerHere(w.ctx, w.world, w.start)?.who).toBe(w.a.id);
    w.world.player.inside!.building = 4;
    expect(callerHere(w.ctx, w.world, w.start)).toBeNull();
    w.world.player.inside!.building = 3;
  });

  it("a traveller who has stopped with them on the road falls in; nobody there, nobody speaks", () => {
    const w = here({ road: { x: 100, y: 100, steps: 0, from: "x", paid: {}, met: {}, seen: {} } });
    callBeside(w.ctx, w.world, w.start, 600, w.place, { on: "road", ids: [] });
    expect(w.place.calls!.now).toBeUndefined();
    w.world.player.road!.held = { [w.a.id]: { x: 102, y: 100 } } as never;
    const party = { on: "road" as const, ids: [w.a.id] };
    callBeside(w.ctx, w.world, w.start, 600, w.place, party);
    expect(callTick(w.ctx, w.world, w.day, 601, w.place, undefined, party)[0]).toMatch(/falls in beside you/);
    expect(callerHere(w.ctx, w.world, w.start)?.who).toBe(w.a.id);
    w.world.player.road!.x += 60;
    expect(callerHere(w.ctx, w.world, w.start)).toBeNull();
  });
});

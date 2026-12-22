import { describe, expect, it, vi } from "vitest";
import type { CrowdCast } from "@garden-of-eden/shared";
import { viewOf, adjustRel } from "../src/game/chatter/rel.js";
import { attendHours, beenLine } from "../src/game/live/attend.js";
import { callAct, callDue, callerHere, callOffers, callTick, reasonOf } from "../src/game/live/callers.js";
import { livePlace, liveState } from "../src/game/live/model.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { worldAt } from "./worlds.js";

/** N115: people come up to the player with something true to say, and whoever stood in a scene was there. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const here = () => {
  const w = worldAt(1, 1);
  const day = w.realm.day;
  const world = { day, hour: 10, minute: 0, realm: w.realm, seed: w.realm.seed, position: { x: 10, y: 10 }, player: { name: "Wren", money: 50, hp: 30, maxHp: 30, renown: 0, inventory: {}, place: "square", attributes: { strength: 12, agility: 12, endurance: 12, intelligence: 12, charisma: 12 } }, events: [] } as never as Parameters<typeof reasonOf>[1];
  const ctx = { realm: w.realm, store: w.store };
  const rows = (w.store.people.loadSite(w.start, "full") as PersonRow[]).filter((r) => r.death === null && day - r.born_day > 48 * 16);
  liveState(w.realm).day = day;
  const place = livePlace(w.realm, w.start);
  const stand = (who: string, kind: string) => (place.calls = { next: 9999, n: 1, done: [], now: { who, kind, line: "A word?", from: 590, at: 595, until: 610, x: 11, y: 10 } });
  return { ...w, day, world, ctx, rows, place, stand };
};

describe("N115 people who come up to the player", () => {
  it("what they say is how they stand with the player", () => {
    const w = here();
    const [a, b] = w.rows as [PersonRow, PersonRow];
    adjustRel(w.store, a.id, "player", { affection: 30, trust: 20 }, w.day);
    adjustRel(w.store, b.id, "player", { affection: -30, trust: -20 }, w.day);
    expect(reasonOf(w.ctx, w.world, a)?.kind).toBe("thanks");
    expect(reasonOf(w.ctx, w.world, b)?.kind).toBe("wrong");
  });

  it("they speak when they get there, wait, and go; an answer changes how they feel", () => {
    const w = here();
    const r = w.rows[2]!;
    w.stand(r.id, "beg");
    expect(callDue(w.place)).toBe(595);
    expect(callerHere(w.ctx, w.world, w.start)).toBeNull();
    expect(callTick(w.ctx, w.world, w.day, 600, w.place, { x: 10, y: 10 })[0]).toContain("A word?");
    expect(callOffers(w.ctx, w.world, w.start)!.actions).toHaveLength(2);
    const before = viewOf(w.store, r.id, "player", w.day).affection;
    expect(callAct(w.ctx, w.world, w.start, "give", () => 0.5).ok).toBe(true);
    expect(w.world.player.money).toBe(45);
    expect(viewOf(w.store, r.id, "player", w.day).affection).toBeGreaterThan(before);
    expect(callerHere(w.ctx, w.world, w.start)).toBeNull();
    // Walked away from: they mind.
    w.stand(r.id, "beg");
    callTick(w.ctx, w.world, w.day, 600, w.place, { x: 10, y: 10 });
    const then = viewOf(w.store, r.id, "player", w.day).affection;
    callTick(w.ctx, w.world, w.day, 610, w.place, { x: 10, y: 10 });
    expect(viewOf(w.store, r.id, "player", w.day).affection).toBeLessThan(then);
    expect(w.place.calls!.now).toBeUndefined();
  });

  it("whoever stood in a scene to its end was there, beside someone, and so was the player", () => {
    const w = here();
    const [a, b, c] = w.rows as [PersonRow, PersonRow, PersonRow];
    const part = (id: string, to: number): CrowdCast => ({ id, x: 11, y: 11, via: [11, 11], from: 600, to, doing: "at the moot under the old tree" });
    const was = viewOf(w.store, a.id, b.id, w.day).affection;
    attendHours(w.ctx, w.world, w.start, { day: w.day, hour: 12 }, 1, [part(a.id, 780), part(b.id, 780), part(c.id, 900)]);
    expect(viewOf(w.store, a.id, b.id, w.day).affection).toBeGreaterThan(was);
    expect(viewOf(w.store, a.id, "player", w.day).affection).toBeGreaterThan(0);
    expect(beenLine(w.realm, a.id, w.day + 1)[0]).toBe(`Yesterday you were at the moot under the old tree, beside ${b.name}.`);
    expect(beenLine(w.realm, c.id, w.day + 1)).toEqual([]);
  });
});

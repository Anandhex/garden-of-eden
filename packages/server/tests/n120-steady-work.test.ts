import { describe, expect, it, vi } from "vitest";
import { travelCold } from "../src/game/body/day.js";
import { viewOf } from "../src/game/chatter/rel.js";
import { reasonOf } from "../src/game/live/callers.js";
import { deedAct, deedOffers } from "../src/game/society/deeds.js";
import { JOB, jobOf } from "../src/game/society/steadyJob.js";
import { worldAt } from "./worlds.js";

/** N120: steady work with a real person of the place, and the cold of a journey told in one go. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const here = () => {
  const w = worldAt(1, 1);
  const world = { day: w.realm.day, hour: 7, minute: 0, realm: w.realm, seed: w.realm.seed, position: { x: 10, y: 10 }, player: { name: "Wren", money: 50, hp: 30, maxHp: 30, renown: 0, inventory: {}, skills: {}, skillProgress: {}, place: "square", attributes: { strength: 12, agility: 12, endurance: 12, intelligence: 12, charisma: 12 } }, events: [] } as never as Parameters<typeof deedAct>[0]["world"];
  const h = { ctx: { realm: w.realm, store: w.store }, world, site: w.start } as Parameters<typeof deedAct>[0];
  const offer = (op: string) => deedOffers(h).flatMap((r) => r.actions ?? []).find((a) => a.op === op);
  const go = (op: string) => {
    const a = offer(op)!;
    return deedAct(h, a.op!, (a.args ?? {}) as Record<string, unknown>, () => 0.5, []);
  };
  return { ...w, world, h, offer, go };
};

describe("N120 steady work", () => {
  it("someone of the place takes them on; a day is worked once, paid, and remembered", () => {
    const w = here();
    expect(w.offer("gotowork")).toBeUndefined();
    expect(w.go("takejob").ok).toBe(true);
    const j = jobOf(w.world)!;
    expect(w.store.people.get(j.who)?.site).toBe(w.start);
    expect(w.offer("takejob")).toBeUndefined();
    const trust = viewOf(w.store, j.who, "player", w.world.day).trust;
    const r = w.go("gotowork");
    expect(r).toMatchObject({ ok: true, hours: 8 });
    expect(w.world.player.money + j.owed).toBeGreaterThan(50);
    expect(viewOf(w.store, j.who, "player", w.world.day).trust).toBeGreaterThan(trust);
    // One day's work a day, and not in the evening.
    expect(w.offer("gotowork")!.enabled).toBe(false);
    w.world.day++;
    w.world.hour = 18;
    expect(w.offer("gotowork")!.enabled).toBe(false);
  });

  it("a hand who stays is paid better; one who stays away is missed, and then replaced", () => {
    const w = here();
    w.go("takejob");
    const j = jobOf(w.world)!;
    const wages: number[] = [];
    for (let i = 0; i <= JOB.useful(); i++) {
      w.world.day++;
      const before = w.world.player.money + j.owed;
      expect(w.go("gotowork").ok).toBe(true);
      wages.push(w.world.player.money + j.owed - before);
    }
    expect(wages.at(-1)!).toBeGreaterThan(wages[0]!);
    const boss = w.store.people.get(j.who)!;
    w.world.day += 3;
    expect(reasonOf(w.h.ctx, w.world, boss)?.line).toMatch(/coming in|dead/);
    w.world.day += JOB.away();
    expect(w.offer("gotowork")).toBeUndefined();
    expect(deedOffers(w.h).some((r) => r.text.includes("given your place"))).toBe(true);
  });
});

describe("N120 the cold of a journey", () => {
  const winter = (cloak = false) => {
    const w = here();
    if (cloak) w.world.player.inventory["warm cloak"] = 1;
    const from = (44 - 1) * 1440 + 8 * 60;
    return { ...w, day: (wind: number) => [{ t0: from, t1: from + 720, wind, d0: 0, d1: 3000 }], night: { t0: from + 720, t1: from + 1200, wind: 0, d0: 3000, d1: 3000 } };
  };

  it("a winter's day on the road costs warmth, less in a coach or a cloak, and a night under a roof gives it back", () => {
    const a = winter();
    const open = travelCold(a.world, a.day(1), { dry: true });
    const coach = travelCold(a.world, a.day(0.5), { dry: true });
    const b = winter(true);
    const cloaked = travelCold(b.world, b.day(1), { dry: true });
    expect(open.warm).toBeLessThan(coach.warm);
    expect(open.warm).toBeLessThan(cloaked.warm);
    expect(open.stopAt).toBeGreaterThan(0);
    expect(a.world.player.hp).toBe(30);
    expect(travelCold(a.world, [...a.day(1), a.night]).warm).toBeGreaterThan(open.warm);
  });

  it("it never takes the last of their blood", () => {
    const a = winter();
    a.world.player.hp = 2;
    const from = 40 * 1440;
    travelCold(a.world, [{ t0: from, t1: from + 5 * 1440, wind: 1 }]);
    expect(a.world.player.hp).toBe(1);
  });
});

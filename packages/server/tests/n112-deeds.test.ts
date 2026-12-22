import { describe, expect, it, vi } from "vitest";
import { deedAct, deedOffers, personDeeds } from "../src/game/society/deeds.js";
import { estatesPart, placeEst } from "../src/game/estates/state.js";
import { placeHu } from "../src/game/husbandry/state.js";
import { justicePart, placeJus } from "../src/game/justice/state.js";
import { inner } from "../src/game/mind/state.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { worldAt } from "./worlds.js";

/** N112: the player can put a hand to what goes on among the townsfolk, and it is the townsfolk's own state that changes. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const here = () => {
  const w = worldAt(1, 1);
  const world = { day: w.realm.day, hour: 9, minute: 0, realm: w.realm, seed: w.realm.seed, player: { name: "Wren", money: 500, hp: 30, maxHp: 30, renown: 0, inventory: {}, place: "square", attributes: { strength: 12, agility: 12, endurance: 12, intelligence: 12, charisma: 12 } }, events: [] } as never as Parameters<typeof deedOffers>[0]["world"];
  const h = { ctx: { realm: w.realm, store: w.store }, world, site: w.start };
  const rows = (w.store.people.loadSite(w.start, "full") as PersonRow[]).filter((r) => r.death === null && r.home !== null && r.job !== "child");
  const does = (op: string, args: Record<string, unknown> = {}, roll = 0.99) => deedAct(h, op, args, () => roll, []);
  const ops = () => deedOffers(h).flatMap((r) => r.actions ?? []).map((a) => a.op);
  return { ...w, world, h, rows, does, ops };
};

describe("N112 a hand in things", () => {
  it("nothing can be done that is not going on", () => {
    const w = here();
    placeEst(w.realm, w.start).bailiff = [];
    expect(w.ops()).not.toContain("paydebt");
    expect(w.does("paydebt", { home: 1 }).ok).toBe(false);
  });

  it("a debt paid is a household without a debt, and without bailiffs", () => {
    const w = here();
    const r = w.rows[0]!;
    const purse = { coin: 0, debt: 30, lender: "hh:x", missed: 5, inc: 0, out: 0, rent: 0, tax: 0, week: 0 };
    estatesPart(w.realm).purses[`hh:${w.start}:${r.home}`] = purse;
    placeEst(w.realm, w.start).bailiff = [r.home!];
    const had = w.world.player.money;
    expect(w.does("paydebt", { home: r.home }).ok).toBe(true);
    expect([purse.debt, purse.missed, purse.lender, had - w.world.player.money]).toEqual([0, 0, undefined, 30]);
    expect(placeEst(w.realm, w.start).bailiff).toEqual([]);
    expect(w.ops()).not.toContain("paydebt");
  });

  it("a ransom paid brings them home", () => {
    const w = here();
    const r = w.rows[0]!;
    w.store.people.update(r.id, { captive: JSON.stringify({ by: "x", since: 1 }) });
    justicePart(w.realm).captives[r.id] = { id: r.id, name: r.name, home: w.start, band: "x", bandName: "the band", since: 1, asked: 40 };
    expect(w.does("ransomfor", { who: r.id }).ok).toBe(true);
    expect(w.store.people.get(r.id)!.captive).toBeNull();
    expect(justicePart(w.realm).captives[r.id]!.fate).toBe("ransomed");
  });

  it("a swindler shown up goes before the court; one who isn't stays, and laughs", () => {
    const w = here();
    const r = w.rows[1]!;
    const put = () => (justicePart(w.realm).swindlers[r.id] = { id: r.id, name: r.name, home: w.start, at: w.start, kind: "quack", since: 0, arrived: -1, gulled: 0, coin: 0, paint: 1 });
    put();
    expect(w.does("callout", { who: r.id }, 0).ok).toBe(true);
    expect(justicePart(w.realm).swindlers[r.id]!.fate).toBeUndefined();
    // Once a day.
    expect(w.does("callout", { who: r.id }).ok).toBe(false);
    w.world.player.society = {};
    w.does("callout", { who: r.id });
    expect(justicePart(w.realm).swindlers[r.id]!.fate).toBe("caught");
    expect(w.store.records.open("case", (c) => c.b === r.id).length).toBeGreaterThan(0);
  });

  it("a day's work is one a day, by daylight, and a plague ends sooner for it", () => {
    const w = here();
    const day = w.world.day;
    const hu = placeHu(w.realm, w.start);
    hu.pest = { kind: "rats", since: day - 1, until: day + 20, dead: 0 };
    w.world.hour = 20;
    expect(w.does("pestwork").ok).toBe(false);
    w.world.hour = 9;
    expect(w.does("pestwork")).toMatchObject({ ok: true, hours: 5 });
    expect(hu.pest.until).toBeLessThan(day + 20);
    expect(w.does("pestwork").ok).toBe(false);
  });

  it("somebody worn through is less so for company", () => {
    const w = here();
    const r = w.rows[2]!;
    inner(w.realm, r.id).s = 0.8;
    expect(personDeeds(w.h, r).map((a) => a.op)).toContain("sitwith");
    w.does("sitwith", { npc: r.id });
    expect(inner(w.realm, r.id).s).toBeCloseTo(0.65);
  });

  it("the hungry in the cells are fed", () => {
    const w = here();
    Object.assign(placeJus(w.realm, w.start), { week: w.world.day, hungry: 2 });
    expect(w.does("feedgaol").ok).toBe(true);
    expect(placeJus(w.realm, w.start).hungry).toBe(0);
  });
});

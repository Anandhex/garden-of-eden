import { describe, expect, it, vi } from "vitest";
import { hostFor } from "../src/game/choice/day.js";
import { borrow, giveAlms, makePeace } from "../src/game/choice/actions/neighbourly.js";
import type { ChoiceCtx, ChoiceHost, Deed, Other } from "../src/game/choice/types.js";
import { estatesPart } from "../src/game/estates/state.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { worldAt } from "./worlds.js";

/** N109: what is in the purse, and what lies between two people, are reasons to act; and the coin moves. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const them = (x: Partial<Other>): Other => ({ id: "b", name: "Bess", place: "square", rank: 2, hate: 0, trust: 20, affection: 20, fear: 0, protected: false, carries: false, suitable: false, sameFaction: false, sells: false, restless: false, ...x });
const me = (x: Partial<ChoiceCtx>, other: Other): ChoiceCtx => ({ who: "a", name: "Alf", grain: "day", kind: "townsperson", rank: 2, money: 50, broke: false, hunger: 0, mood: 0, traits: { bravery: 0.5, temper: 0.3, honesty: 0.6, sociability: 0.5, forgiveness: 0.7, greed: 0.2, ambition: 0.4 }, present: [other], ...x }) as unknown as ChoiceCtx;
const run = (a: typeof borrow, ctx: ChoiceCtx, roll: number): Deed[] => {
  const deeds: Deed[] = [];
  const host = { roll: () => roll, deed: (d: Deed) => void deeds.push(d) } as unknown as ChoiceHost;
  const o = a.available(ctx)[0]!;
  a.apply(ctx, o, [], host);
  return deeds;
};

describe("N109 what neighbours do for one another", () => {
  it("only the broke ask, of someone with enough, and once", () => {
    const rich = them({ purse: 100 });
    expect(borrow.available(me({ broke: true }, rich)).length).toBe(1);
    expect(borrow.available(me({ broke: false }, rich)).length).toBe(0);
    expect(borrow.available(me({ broke: true, owes: true }, rich)).length).toBe(0);
    expect(borrow.available(me({ broke: true }, them({ purse: 5 }))).length).toBe(0);
    expect(run(borrow, me({ broke: true }, rich), 0)[0]).toMatchObject({ kind: "loan", loan: true });
    expect(run(borrow, me({ broke: true }, rich), 0.99)[0]!.kind).toBe("slight");
  });

  it("those with coin to spare give to those with none", () => {
    expect(giveAlms.available(me({}, them({ needy: true }))).length).toBe(1);
    expect(giveAlms.available(me({ money: 3 }, them({ needy: true }))).length).toBe(0);
    expect(run(giveAlms, me({}, them({ needy: true })), 0)[0]!.coin).toBeLessThan(0);
  });

  it("a quarrel can be put right, from either side of it", () => {
    expect(makePeace.available(me({}, them({}))).length).toBe(0);
    expect(makePeace.available(me({}, them({ sore: 0.4 }))).length).toBe(1);
    expect(run(makePeace, me({}, them({ hate: 0.3 })), 0)[0]).toMatchObject({ kind: "apology", interaction: "apologise" });
  });

  it("a loan moves the coin between the purses and is owed to the lender's house; no more is taken than there is", () => {
    const w = worldAt(1, 1);
    const ctx = { realm: w.realm, store: w.store };
    const grown = (w.store.people.loadSite(w.start, "full") as PersonRow[]).filter((r) => r.home !== null && r.job !== "child" && !r.persona);
    // Purses are weighed in a place's first week; here two are given as they would be.
    const purses = estatesPart(w.realm).purses;
    const key = (r: PersonRow) => `hh:${r.site}:${r.home}`;
    const a = grown[0]!;
    const b = grown.find((r) => r.home !== a.home)!;
    const purse = (coin: number) => ({ coin, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0 });
    const [pa, pb] = [(purses[key(a)] = purse(1)), (purses[key(b)] = purse(40))] as Array<ReturnType<typeof purse> & { lender?: string }>;
    const host = hostFor(ctx, a, 2, () => {});
    host.deed({ kind: "loan", actor: a.id, target: b.id, details: "lent", importance: 2, why: [], coin: 12, loan: true });
    expect([pa!.coin, pb!.coin, pa!.debt, pa!.lender]).toEqual([13, 28, 12, key(b)]);
    host.deed({ kind: "theft", actor: a.id, target: b.id, details: "took", importance: 2, why: [], coin: 90 });
    expect([pa!.coin, pb!.coin]).toEqual([41, 0]);
  });
});

/**
 * N80 parts 2, A and D: every person keeps a memory book in the database, what happens to them moves their traits (small, capped, once
 * per event), and children are told their parents' strongest memories.
 */
import { describe, expect, it } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import type { GameEvent } from "../src/game/events.js";
import { DRIFT, fullTraitsOf, nudgeTraits } from "../src/game/people/drift.js";
import { inheritMemories, lifeMemoryLine } from "../src/game/people/memories.js";
import { MEMORY_CAP } from "../src/store/memoryBookStore.js";
import { temperOf } from "../src/game/chatter/person.js";

function world() {
  const realm = generateRealm(1, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const rows = Object.keys(realm.settlements).flatMap((id) => store.people.loadSite(id, "full") as PersonRow[]);
  return { realm, store, rows };
}

const ev = (p: Partial<GameEvent> & Pick<GameEvent, "id" | "kind" | "actor" | "target">): GameEvent => ({ day: 5, hour: 10, details: `${p.kind} happened`, importance: 6, witnesses: [], ...p });

describe("N80 memory book", () => {
  const { store, rows } = world();
  const family = rows.find((r) => r.spouse && store.people.childrenOf(r.id).some((c) => c.job !== "child"))!;
  const spouse = store.people.get(family.spouse!)!;
  const stranger = rows.find((r) => r.site === family.site && r.id !== family.id && r.id !== spouse.id && !r.spouse && r.job !== "child")!;

  it("the people an event happened to remember it, once", () => {
    store.archiveEvent(ev({ id: "t1", kind: "attacked", actor: stranger.id, target: family.id, details: `${stranger.name} struck ${family.name}` }));
    store.archiveEvent(ev({ id: "t1", kind: "attacked", actor: stranger.id, target: family.id, details: `${stranger.name} struck ${family.name}` }));
    const mine = store.book.of(family.id).filter((m) => m.ref === "e:t1");
    expect(mine).toHaveLength(1);
    expect(mine[0]!.valence).toBe(-1);
    expect(mine[0]!.about).toBe(stranger.id);
    expect(store.book.of(stranger.id).some((m) => m.ref === "e:t1" && m.source === "did")).toBe(true);
    // Their family hears of it.
    expect(store.book.of(spouse.id).some((m) => m.ref === "e:t1" && m.source === "kin")).toBe(true);
  });

  it("moves traits a little, once per event, and the stored temper is what everything reads", () => {
    const before = fullTraitsOf(store.people.get(family.id)!);
    // The attack above already moved them; archiving it again changed nothing.
    expect(before.drift.bravery).toBeLessThan(0);
    store.archiveEvent(ev({ id: "t1", kind: "attacked", actor: stranger.id, target: family.id }));
    expect(fullTraitsOf(store.people.get(family.id)!).drift.bravery).toBe(before.drift.bravery);
    expect(temperOf(store.people.get(family.id)!).temper).toBe(fullTraitsOf(store.people.get(family.id)!).temper);
  });

  it("never moves a trait past the caps", () => {
    for (let i = 0; i < 40; i++) nudgeTraits(store.people, stranger.id, { greed: 0.5 });
    const t = fullTraitsOf(store.people.get(stranger.id)!);
    expect(t.drift.greed).toBeLessThanOrEqual(DRIFT.lifetime + 1e-9);
    expect(t.greed).toBeLessThanOrEqual(1);
  });

  it("keeps at most the cap of memories", () => {
    for (let i = 0; i < MEMORY_CAP + 10; i++) store.archiveEvent(ev({ id: `g${i}`, kind: "gift", actor: stranger.id, target: family.id, day: 6 + i, importance: 2 + (i % 5) }));
    expect(store.book.of(family.id).length).toBeLessThanOrEqual(MEMORY_CAP);
  });

  it("children are told their parents' strongest memories, and talkers hear theirs", () => {
    const child = store.people.childrenOf(family.id).find((c) => c.job !== "child")!;
    const n = inheritMemories(store, { deaths: [], grownUp: [child.id] }, 60);
    expect(n).toBeGreaterThan(0);
    expect(store.book.of(child.id).some((m) => m.source === "inherited" && /told you/.test(m.text))).toBe(true);
    expect(lifeMemoryLine(store, family.id, 60)).toMatch(/^From your own life you remember:/);
  });
});

describe("N80 memories in the choice menu", () => {
  it("a wrong remembered is hate toward whoever did it; a kindness is warmth", async () => {
    const { memoryFeelings } = await import("../src/game/people/memories.js");
    const { store, rows } = world();
    const [a, b] = rows.filter((r) => r.job !== "child" && !r.spouse).slice(0, 2) as [PersonRow, PersonRow];
    store.archiveEvent(ev({ id: "h1", kind: "attacked", actor: b.id, target: a.id, importance: 8 }));
    store.archiveEvent(ev({ id: "w1", kind: "gift", actor: a.id, target: b.id, importance: 6 }));
    expect(memoryFeelings(store, a.id, 6).get(b.id)!.hate).toBeGreaterThan(0.3);
    expect(memoryFeelings(store, b.id, 6).get(a.id)!.warmth).toBeGreaterThan(0);
    // The one wronged is among the next day's choosers.
    expect(store.book.wronged(0, 6).has(a.id)).toBe(true);
    expect(store.book.wronged(0, 5).has(a.id)).toBe(false);
  });

  it("the unhappy keep to their routine less", async () => {
    const { habitWeight } = await import("../src/game/choice/actions/basic.js");
    expect(habitWeight({ mood: -3 })).toBeLessThan(habitWeight({ mood: 0 }));
    expect(habitWeight({ mood: 2 })).toBe(habitWeight({ mood: 0 }));
  });
});

describe("N80 monthly look back and the model's trait shifts", () => {
  it("a month of wrongs hardens someone, and old memories fold into a chapter", async () => {
    const { monthlyReview } = await import("../src/game/people/memories.js");
    const { store, rows } = world();
    const [a, b] = rows.filter((r) => r.job !== "child" && !r.spouse).slice(0, 2) as [PersonRow, PersonRow];
    for (let i = 0; i < 4; i++) store.archiveEvent(ev({ id: `w${i}`, kind: "affront", actor: b.id, target: a.id, day: 40 + i, importance: 5 }));
    for (let i = 0; i < 12; i++) store.archiveEvent(ev({ id: `o${i}`, kind: "gift", actor: b.id, target: a.id, day: 2 + i, importance: 2 }));
    const before = fullTraitsOf(store.people.get(a.id)!);
    const r = monthlyReview(store, a.id, 50);
    expect(r.moved.temper ?? 0).toBeGreaterThan(0);
    expect(fullTraitsOf(store.people.get(a.id)!).forgiveness).toBeLessThan(before.forgiveness);
    expect(store.book.of(a.id).some((m) => m.kind === "chapter")).toBe(true);
  });

  it("a review's trait shift must cite something that happened, and is clipped", async () => {
    const { checkProposal } = await import("../src/npc/review/validate.js");
    const input = {
      who: { id: "x", name: "Ada Fen", job: "smith", cls: "artisan", site: "s", siteName: "Town", age: 30, minor: false, traits: {}, goals: [], fears: [], loves: [], secrets: [], money: 0, owed: 0 },
      day: 10, since: 1, news: [{ ref: "e:1", text: "Odo struck Ada", importance: 6, day: 9, kind: "attacked", tone: -1 as const }], recalled: [], people: [],
      place: { name: "Town", conditions: [] }, opinions: [], rumours: [], candidates: [], arcs: [], names: ["Ada Fen", "Odo"],
    };
    const out = checkProposal({ changes: [{ kind: "trait", trait: "bravery", delta: -0.2, because: ["e:1"], why: "struck down" }, { kind: "trait", trait: "temper", delta: 0.02, because: ["self"], why: "no reason" }] }, input as never);
    expect(out.accepted).toHaveLength(1);
    expect((out.accepted[0] as { delta: number }).delta).toBe(-0.05);
    expect(out.rejected).toHaveLength(1);
  });
});

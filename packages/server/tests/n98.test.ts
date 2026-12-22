import { describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { config } from "../src/config.js";
import { estatesPart } from "../src/game/estates/state.js";
import { estatesWeek } from "../src/game/estates/week.js";
import { beliefCell, beliefOf } from "../src/game/faith/model.js";
import { griefTurned, inner, MIND, mindPart, mindPulls, peekMind, placeMind, strainMood } from "../src/game/mind/state.js";
import { giftsBorn, mindWeek } from "../src/game/mind/week.js";
import { mindMoves } from "../src/game/mind/moves.js";
import { mindDay } from "../src/game/mind/day.js";
import { folkMind, likeness, localeMind, mindTalkLines } from "../src/game/mind/view.js";
import { grown } from "../src/game/liveness/common.js";
import { EVENT_KINDS } from "../src/game/events.js";
import { worldAt } from "./worlds.js";

/**
 * N98, inner life (plans/n98-inner-life.md). Each part is driven directly on a fresh realm with its people as rows, a place's week at a
 * time (mindWeek, mindMoves); people are found by what they are, never by name. Rolls that are rare by design are forced by setting the
 * state that leads to them (a high strain, a habit, an oath come due).
 */
vi.setConfig({ testTimeout: 120_000 });

function world(seed = 1) {
  const { realm, store } = worldAt(seed, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= 120)!;
  const rows = () => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away);
  return { realm, store, site, rows, s: realm.settlements[site]! };
}
const tune = MIND as unknown as Record<string, number>;

describe("N98 P1 strain and coping", () => {
  it("debts and missed payments strain a household; past 0.7 they cope by temperament; the menu and the review feel it from the next day", () => {
    const { realm, store, s, rows } = world();
    estatesWeek(realm, store, s, rows(), 7);
    const e = estatesPart(realm);
    const r = rows().find((x) => grown(x, 14) && x.home !== null && e.purses[`hh:${s.id}:${x.home}`])!;
    const p = e.purses[`hh:${s.id}:${r.home}`]!;
    p.debt = 200;
    p.coin = 0;
    p.missed = 3;
    inner(realm, r.id).s = 0.9;
    mindWeek(realm, store, s, rows(), 14);
    const i = peekMind(realm)!.people[r.id]!;
    expect(i.s).toBeGreaterThan(0.7);
    expect(i.why).toMatch(/debt|missed/);
    expect(i.cope).toBeDefined();
    // Not read on the day it was written (a place's day reads only what was weighed before today).
    expect(mindPulls(realm, r, 14)).toEqual([]);
    expect(mindPulls(realm, r, 15).some((x) => x.label === "strain")).toBe(true);
    expect(strainMood(realm, r.id, 14)).toBe(0);
    expect(strainMood(realm, r.id, 15)).toBeLessThan(0);
    // Seen: the strain on the figure, the words, the talk.
    const f = folkMind(realm, r.id, r.name, 12)!;
    expect(f.mind.strain).toBeGreaterThan(0.7);
    expect(mindTalkLines(realm, r, 15).join(" ")).toMatch(/not slept in a week/);
  });
});

describe("N98 P3 habits", () => {
  it("a drinker pays the innkeeper's household, is drunk at night with a red nose, and the habit draws them to the inn", () => {
    const { realm, store, s, rows } = world();
    estatesWeek(realm, store, s, rows(), 7);
    const e = estatesPart(realm);
    const inn = rows().find((x) => x.job === "innkeeper" && x.home !== null);
    const r = rows().find((x) => grown(x, 14) && !x.spouse && x.home !== null && x.home !== inn?.home && e.purses[`hh:${s.id}:${x.home}`])!;
    store.people.update(r.id, { faith: null });
    const i = inner(realm, r.id);
    i.habits = { drink: 0.8 };
    i.s = 0.9;
    i.cope = "drink";
    const p = e.purses[`hh:${s.id}:${r.home}`]!;
    p.coin = 100;
    const innBefore = inn ? e.purses[`hh:${s.id}:${inn.home}`]?.coin ?? 0 : 0;
    mindWeek(realm, store, s, rows(), 14);
    if (inn && e.purses[`hh:${s.id}:${inn.home}`]) {
      expect(p.coin).toBeLessThan(100);
      expect(e.purses[`hh:${s.id}:${inn.home}`]!.coin).toBeGreaterThan(innBefore);
    }
    const night = folkMind(realm, r.id, r.name, 22)!;
    expect(night.mind.tags).toContain("drunk");
    expect(night.mind.tags).toContain("red_nose");
    expect(folkMind(realm, r.id, r.name, 10)!.mind.tags).not.toContain("drunk");
    expect(mindPulls(realm, r, 15).find((x) => x.label === "habit: drink")!.parts.play).toBeGreaterThan(0);
  });
  it("N93's grief that turns to drink starts the habit; to the faith raises devotion", () => {
    const { realm, store, rows } = world();
    const [a, b] = rows().filter((x) => grown(x, 10));
    griefTurned(realm, store, a!, "drink", 10, beliefCell);
    expect(peekMind(realm)!.people[a!.id]!.habits!.drink).toBeGreaterThanOrEqual(0.35);
    store.people.update(b!.id, { faith: beliefCell("old", 0.3) });
    griefTurned(realm, store, store.people.get(b!.id)!, "faith", 10, beliefCell);
    expect(beliefOf(store.people.get(b!.id)!)!.devotion).toBeCloseTo(0.5, 2);
  });
});

describe("N98 P4 madness", () => {
  it("the mad show on the figure and in the place, and the talk knows it", () => {
    const { realm, s, rows } = world();
    const r = rows().find((x) => grown(x, 14))!;
    inner(realm, r.id).mad = { kind: "holy", since: 10, seen: "worship" };
    placeMind(realm, s.id).madSeen = "worship";
    expect(folkMind(realm, r.id, r.name, 12)!.mind.tags).toContain("holy_mad");
    expect(mindTalkLines(realm, r, 14).join(" ")).toMatch(/gods speak/);
    expect(localeMind(realm, s.id, 14)!.mad).toBeGreaterThanOrEqual(1);
  });
});

describe("N98 P5 friendships", () => {
  it("strong affection between two adults makes named friends who appear on the person card; a grievance between them breaks it", () => {
    const { realm, store, s, rows } = world();
    const [a, b] = rows().filter((x) => grown(x, 7) && !x.spouse);
    store.social.putRel({ a: a!.id, b: b!.id, trust: 50, affection: 90, respect: 40, fear: 0, since: 1 });
    store.social.putRel({ a: b!.id, b: a!.id, trust: 50, affection: 90, respect: 40, fear: 0, since: 1 });
    let made = false;
    for (let d = 7; d <= 140 && !made; d += 7) {
      mindWeek(realm, store, s, [store.people.get(a!.id)!, store.people.get(b!.id)!], d);
      made = Object.keys(mindPart(realm).friends).length > 0;
    }
    expect(made).toBe(true);
    expect(folkMind(realm, a!.id, a!.name, 12)!.mind.with).toBe(b!.id);
    expect(mindTalkLines(realm, a!, 150).join(" ")).toMatch(/friend/);
  });
});

describe("N98 P9 oaths and honour", () => {
  it("a drinker who prays vows at the shrine; still drinking when it comes due, they are an oathbreaker", () => {
    const { realm, store, s, rows } = world();
    const r = rows().find((x) => grown(x, 14) && !x.spouse)!;
    store.people.update(r.id, { faith: null });
    const i = inner(realm, r.id);
    i.s = 1;
    i.cope = "pray";
    i.habits = { drink: 0.9 };
    mindWeek(realm, store, s, rows(), 14);
    const oath = mindPart(realm).oaths[`shrine:${r.id}`]!;
    expect(oath.kind).toBe("shrine");
    expect(localeMind(realm, s.id, 15)!.oath).toBe("temple");
    oath.due = 21;
    inner(realm, r.id).habits = { drink: 0.9 };
    mindWeek(realm, store, s, rows(), 21);
    if (!mindPart(realm).oaths[`shrine:${r.id}`]) expect(peekMind(realm)!.people[r.id]!.honour).toBeDefined();
  });
});

describe("N98 P10 faith that changes with life", () => {
  it("coping by prayer raises devotion; a spouse of another, more devout faith may bring them over", () => {
    const { realm, store, s, rows } = world();
    const r = rows().find((x) => grown(x, 14) && !x.spouse)!;
    store.people.update(r.id, { faith: beliefCell("old", 0.5) });
    const i = inner(realm, r.id);
    i.s = 1;
    i.cope = "pray";
    mindWeek(realm, store, s, rows(), 14);
    expect(beliefOf(store.people.get(r.id)!)!.devotion).toBeGreaterThan(0.5);
  });
});

describe("N98 D1 everyday trouble, D2 envy, D5 circles", () => {
  it("neighbours quarrel each week, the same two again and again make a grudge; the poorest envy the richest of their class; circles form", () => {
    const { realm, store, s, rows } = world();
    estatesWeek(realm, store, s, rows(), 7);
    const e = estatesPart(realm);
    // One household made rich: the poor of its class look at its roof.
    const rich = rows().find((x) => x.cls === "commoner" && grown(x, 14) && x.home !== null && e.purses[`hh:${s.id}:${x.home}`])!;
    e.purses[`hh:${s.id}:${rich.home}`]!.coin = 500;
    mindWeek(realm, store, s, rows(), 14);
    const m = mindPart(realm);
    expect(m.counts.quarrels ?? 0).toBeGreaterThan(0);
    expect(localeMind(realm, s.id, 15)!.quarrel?.homes.length).toBe(2);
    expect(Object.values(m.people).some((i) => i.envy?.of === rich.id)).toBe(true);
    expect(placeMind(realm, s.id).circles.length).toBeGreaterThan(0);
    expect(localeMind(realm, s.id, 15)!.circles[0]!.faces).toBeGreaterThan(0);
  });
});

describe("N98 P7 moving for a reason, D3 love against the family", () => {
  it("debtors who cannot pay flee down the road and leave a shut house", () => {
    const { realm, store, s, rows } = world();
    estatesWeek(realm, store, s, rows(), 7);
    const e = estatesPart(realm);
    for (const r of rows()) {
      const p = r.home !== null ? e.purses[`hh:${s.id}:${r.home}`] : undefined;
      if (p) Object.assign(p, { missed: 5, debt: 300, coin: 0 });
    }
    const was = tune.moveChance!;
    tune.moveChance = 1;
    try {
      // Day 2: the fixed world has lived day 1, and a household only moves to a place worked out to yesterday (`ready`), so on a later
      // day nobody could go and the test checked nothing.
      mindMoves(realm, store, s, rows(), 2);
    } finally {
      tune.moveChance = was;
    }
    const m = mindPart(realm);
    // Every household is deep in debt and sure to move: some flee (otherwise this checks nothing), and their houses are shut.
    expect(m.counts["fled-debt"] ?? 0).toBeGreaterThan(0);
    expect(placeMind(realm, s.id).shut.length).toBeGreaterThan(0);
  });
  it("forbidden lovers meet in secret, and may run off together wed", () => {
    const { realm, store, s, rows } = world();
    const all = rows().filter((x) => grown(x, 14) && !x.spouse);
    const her = all.find((x) => x.gender === "female")!;
    const him = all.find((x) => x.gender === "male")!;
    store.people.update(her.id, { cls: "noble" });
    store.people.update(him.id, { cls: "serf" });
    store.social.putRel({ a: her.id, b: him.id, trust: 50, affection: 90, respect: 40, fear: 0, since: 1 });
    let found = false;
    for (let d = 14; d <= 14 + 7 * 60 && !found; d += 7) {
      mindMoves(realm, store, s, [store.people.get(her.id)!, store.people.get(him.id)!], d);
      found = Object.keys(mindPart(realm).lovers).length > 0;
    }
    expect(found).toBe(true);
    const l = Object.values(mindPart(realm).lovers)[0]!;
    expect(mindTalkLines(realm, her, 500).join(" ")).toMatch(/in secret/);
    l.since = 0;
    const was = tune.elope!;
    tune.elope = 1;
    try {
      mindMoves(realm, store, s, [store.people.get(her.id)!, store.people.get(him.id)!], 600);
    } finally {
      tune.elope = was;
    }
    expect(store.people.get(her.id)!.spouse).toBe(him.id);
    expect(mindPart(realm).eloped.length).toBe(1);
  });
});

describe("N98 M1 looks and gifts that run in families", () => {
  it("one family name gives one nose and build; gifts are born of the dice and handed down", () => {
    expect(likeness("t_a_1", "Ann Miller").nose).toBe(likeness("t_a_2", "Tom Miller").nose);
    expect(likeness("t_a_1", "Ann Miller").build).toBe(likeness("t_a_2", "Tom Miller").build);
    const realm = { seed: 3 };
    const ids = Array.from({ length: 200 }, (_, k) => `t_x_${k}`);
    const gifted = ids.filter((id) => giftsBorn(realm, id).length > 0).length;
    expect(gifted).toBeGreaterThan(15);
    expect(gifted).toBeLessThan(80);
  });
});

describe("N98 switches and kinds", () => {
  it("MIND=off does nothing; the new event kinds are known", () => {
    const { realm, store } = world();
    const was = config.society.mind;
    (config.society as { mind: boolean }).mind = false;
    try {
      for (let d = 1; d <= 7; d++) mindDay(realm, store, d);
      expect(peekMind(realm)).toBeUndefined();
    } finally {
      (config.society as { mind: boolean }).mind = was;
    }
    for (const k of ["strain", "habit", "madness", "friendship", "oath-broken", "faith-changed", "quarrel", "envy", "elopement", "moved-for-reason"]) expect(EVENT_KINDS as readonly string[]).toContain(k);
  });
});

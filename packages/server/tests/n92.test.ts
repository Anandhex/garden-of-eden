import { describe, expect, it, vi } from "vitest";
import type { AdminContext } from "../src/admin/context.js";
import { alarmsCard, causeTree, chronicleCard, followedCard, heatLayer, lifeOnOnePage, placeHistory, yearsCard } from "../src/admin/chronicle.js";
import { config } from "../src/config.js";
import { heartbeat, heartbeatBoard, heartbeatsDay, peekHeartbeats, registerHeartbeat, WINDOW, yearlyRates } from "../src/game/chronicle/heartbeat.js";
import { chronicleCopyDay, chronicleLines, keptNews } from "../src/game/chronicle/log.js";
import { placeSeries, sampleEvery, samplePlaces } from "../src/game/chronicle/places.js";
import { reviewId, yearReviewDay, yearReviews, type YearReview } from "../src/game/chronicle/review.js";
import { WorldStore } from "../src/game/db.js";
import type { GameEvent } from "../src/game/events.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { realmNews } from "../src/game/realm/log.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { playerDays, playerFollowed, playerYearPast } from "../src/view/known/chronicle.js";
import type { PlayerState } from "../src/npc/types.js";

/**
 * N92, reading the world (plans/n92-reading-the-world.md): the chronicle (A1), a life on one page (A2), a place's history (A3), the cause
 * tree (A4), the stuck alarms (A5) and bounds card (A11), the followed feed (A8), the heat layer (A9), the year in review (A10), and the
 * player's journal pages cut to what they know. People are found by what they are, never by name.
 */
vi.setConfig({ testTimeout: 120_000 });

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= 60 && !!realm.settlements[id]!.kingdom)!;
  const rows = () => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);
  const player = { name: "Tester", site, known: {}, follows: {} } as unknown as PlayerState;
  const ctx = (day: number) =>
    ({
      world: () => ({ realm, day, hour: 8, minute: 0, events: [], player, npcStates: {} }),
      town: () => ({ personas: {}, homeSiteOf: () => null, store, figureOf: () => undefined }),
      store,
      queueLength: () => 0,
    }) as unknown as AdminContext;
  return { realm, store, site, rows, player, ctx };
}

let n = 0;
function event(store: WorldStore, e: Partial<GameEvent> & Pick<GameEvent, "kind" | "day" | "actor">): GameEvent {
  const ev: GameEvent = { id: `t${++n}`, hour: 9, target: "", details: `${e.kind} on day ${e.day}`, importance: 5, ...e } as GameEvent;
  store.archiveEvent(ev);
  return ev;
}

describe("N92 A5 heartbeats and the stuck alarms", () => {
  it("counts yesterday's events, counters and given beats, and marks a beat quiet when it stops", () => {
    const { realm, store, site, rows } = world();
    const [a, b] = rows();
    heartbeatsDay(realm, store, 2); // the first day only sets the marks
    for (let d = 2; d <= 5; d++) {
      event(store, { kind: "marriage", day: d, actor: a!.id, target: b!.id, site });
      event(store, { kind: "birth", day: d, actor: a!.id, target: b!.id, site });
      heartbeat(realm, "prices", 3);
      heartbeatsDay(realm, store, d + 1);
    }
    const st = peekHeartbeats(realm)!;
    expect(st.moved.weddings).toBe(5);
    expect(st.window.weddings!.reduce((x, y) => x + y, 0)).toBe(4);
    expect(yearlyRates(realm)[0]!.counts.prices).toBe(12);
    // Weddings stop: after their quiet days the board says red, and why.
    const quiet = 5 + 17 + 1;
    for (let d = 7; d <= quiet; d++) heartbeatsDay(realm, store, d);
    const board = heartbeatBoard(realm, quiet);
    const w = board.find((r) => r.key === "weddings")!;
    expect(w.status).toBe("quiet");
    expect(w.why).toMatch(/nothing for \d+ days/);
    // A system's switch off is grey, not red.
    expect(board.find((r) => r.key === "expeditions")!.status).not.toBe("runaway");
  });

  it("a runaway beat is flagged, and an unregistered key still shows; other systems can register theirs", () => {
    const { realm, store } = world(2);
    registerHeartbeat({ key: "test-works", label: "Test works", phase: "N95", perYear: [1, 2], quietDays: 100 });
    heartbeatsDay(realm, store, 1);
    for (let d = 2; d <= WINDOW() + 3; d++) {
      heartbeat(realm, "test-works", 5);
      heartbeat(realm, "made-up", 1);
      heartbeatsDay(realm, store, d);
    }
    const board = heartbeatBoard(realm, WINDOW() + 3);
    expect(board.find((r) => r.key === "test-works")!.status).toBe("runaway");
    const made = board.find((r) => r.key === "made-up")!;
    expect(made.bounds).toBeNull();
    expect(made.thisYear).toBeGreaterThan(0);
  });

  it("the alarms card (A5) and bounds card (A11) read without writing", () => {
    const { realm, store, ctx } = world();
    heartbeatsDay(realm, store, 2);
    heartbeatsDay(realm, store, 3);
    const before = JSON.stringify(realm);
    const card = alarmsCard(ctx(3));
    expect(JSON.stringify(realm)).toBe(before);
    expect(card.sections.map((s) => s.title).join(" ")).toMatch(/Heartbeats \(A5\)/);
    expect(card.sections.map((s) => s.title).join(" ")).toMatch(/Bounds card \(A11\)/);
  });
});

describe("N92 A1 the daily chronicle", () => {
  it("keeps the realm's news for good, past the realm's 200, and filters by kingdom, place and kind", () => {
    const { realm, store, site, ctx } = world();
    const other = Object.keys(realm.settlements).find((id) => realm.settlements[id]!.kingdom !== realm.settlements[site]!.kingdom)!;
    realmNews(realm, 3, site, "feast", "A feast was held for the harvest.", 6);
    realmNews(realm, 3, other, "disaster", "Fire took the mill.", 7);
    chronicleCopyDay(realm, store, 4);
    realm.news.splice(0, realm.news.length);
    expect(keptNews(store, 3).map((l) => l.kind).sort()).toEqual(["disaster", "feast"]);
    const k = realm.settlements[site]!.kingdom!;
    expect(chronicleLines(realm, store, { from: 3, to: 4, kingdom: k }).map((l) => l.kind)).toEqual(["feast"]);
    expect(chronicleLines(realm, store, { from: 3, to: 4, site: other }).map((l) => l.kind)).toEqual(["disaster"]);
    expect(chronicleLines(realm, store, { from: 3, to: 4, kind: "feast" })).toHaveLength(1);
    // Copying again adds nothing.
    expect(chronicleCopyDay(realm, store, 5)).toBe(0);
    const card = chronicleCard(ctx(4), { days: 7 });
    expect(card.sections[0]!.title).toMatch(/Day 3/);
    expect(card.filters!.kinds).toEqual(expect.arrayContaining(["disaster", "feast"]));
  });

  it("the player's journal shows only what they heard, dated when it happened", () => {
    const { realm, store, site, player } = world();
    realmNews(realm, 3, site, "feast", "A feast was held for the harvest.", 6);
    realmNews(realm, 3, site, "disaster", "Fire took the mill.", 7);
    chronicleCopyDay(realm, store, 4);
    const heard = realm.news.find((x) => x.kind === "feast")!;
    player.known = { [`n:${heard.id}`]: { day: 6, how: "told" } } as unknown as PlayerState["known"];
    const page = playerDays(realm, store, player, 8)!;
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]!.text).toMatch(/Day 3/);
    expect(page.rows[0]!.text).toMatch(/feast/);
  });
});

describe("N92 A2 a life on one page", () => {
  it("lists birth, marriage and the child in order, with links", () => {
    const { store, site, rows, ctx } = world();
    const [a, b] = rows().filter((r) => r.job !== "child");
    event(store, { kind: "marriage", day: 5, actor: a!.id, target: b!.id, site, details: "they married" });
    const s = lifeOnOnePage(ctx(10), a!);
    expect("rows" in s).toBe(true);
    const r = (s as { rows: string[][] }).rows;
    expect(r[0]![0]).toMatch(/Born/);
    const m = r.find((x) => /Married/.test(x[0]!))!;
    expect(m[2]).toBe(`town:${b!.id}`);
  });
});

describe("N92 A3 a place's history", () => {
  it("samples a place a dozen times a year and draws people, food, coin and care", () => {
    const { realm, store, site, ctx } = world();
    for (let d = 1; d <= 3 * sampleEvery() + 1; d += sampleEvery()) {
      realm.settlements[site]!.population += 10;
      samplePlaces(realm, store, d);
    }
    const y = placeSeries(store, site)[0]!;
    expect(y.pop.length).toBe(4);
    expect(y.pop[3]! - y.pop[0]!).toBe(30);
    const h = placeHistory(ctx(20), site);
    expect(h.charts.map((c) => c.title)).toEqual(expect.arrayContaining(["People", "Coin in its coffers"]));
    expect(h.sections[0]!.title).toMatch(/Its history/);
  });
});

describe("N92 A4 the cause tree", () => {
  it("walks back to the causes and forward to what an event set off", () => {
    const { store, rows, ctx } = world();
    const [a] = rows();
    const insult = event(store, { kind: "insulted", day: 2, actor: a!.id, details: "an insult" });
    const fight = event(store, { kind: "npc-fight", day: 3, actor: a!.id, details: "a fight", causedBy: [insult.id] });
    const feud = event(store, { kind: "feud", day: 4, actor: a!.id, details: "a feud", causedBy: [fight.id] });
    const t = causeTree(ctx(5), `e:${fight.id}`)!;
    expect(t.back.children.map((c) => c.text)).toEqual(["an insult"]);
    expect(t.forward.children.map((c) => c.text)).toEqual(["a feud"]);
    const deep = causeTree(ctx(5), `e:${feud.id}`)!;
    expect(deep.back.children[0]!.children[0]!.text).toBe("an insult");
  });
});

describe("N92 A8 follow a person, a family or a place", () => {
  it("one feed of what happened to the pinned person and their nearest family, and to a pinned place", () => {
    const { realm, store, site, rows, ctx } = world();
    const [kid0, mother] = rows();
    const kid = store.people.update(kid0!.id, { mother: mother!.id })!;
    event(store, { kind: "injury", day: 6, actor: mother!.id, site, details: "the mother hurt her hand" });
    event(store, { kind: "gift", day: 7, actor: kid.id, site, details: "the child gave a gift" });
    realmNews(realm, 7, site, "feast", "A feast at the place.", 6);
    const c = followedCard(ctx(8), [`town:${kid.id}`, `place:${site}`]);
    const text = JSON.stringify(c.sections);
    expect(text).toMatch(/the child gave a gift/);
    expect(text).toMatch(/the mother hurt her hand/);
    expect(text).toMatch(/A feast at the place/);
  });

  it("the journal's followed page shows last known whereabouts and what was heard", () => {
    const { realm, player, site } = world();
    player.follows = { x: { name: "Someone", since: 1, why: "chosen", heard: [{ ref: "e:1", day: 4, text: "was seen at market", from: "a neighbour", sure: 0.9 }], lastKnown: { site, day: 4, how: "told", sure: 0.9 } } };
    const p = playerFollowed(realm, player, 5)!;
    expect(p.rows[0]!.text).toMatch(/last heard of at/);
    expect(p.rows[1]!.text).toMatch(/seen at market/);
  });
});

describe("N92 A9 liveness by place", () => {
  it("counts the kinds of thing that happened at each place lately", () => {
    const { store, site, rows, ctx } = world();
    const [a] = rows();
    for (const kind of ["gift", "theft", "feud"] as const) event(store, { kind, day: 9, actor: a!.id, site });
    const heat = heatLayer(ctx(10));
    expect(heat.find((h) => h.site === site)!.kinds).toBe(3);
  });
});

describe("N92 A10 the year in review", () => {
  it("writes a review per kingdom on New Year's day, with its numbers, and the player sees their kingdom's", () => {
    const { realm, store, site, rows, player, ctx } = world();
    const per = config.daysPerYear;
    yearReviewDay(realm, store, 2); // marks the kingdoms
    const [a, b] = rows();
    const k = realm.settlements[site]!.kingdom!;
    event(store, { kind: "birth", day: 10, actor: a!.id, target: b!.id, site, kingdom: k });
    realmNews(realm, 12, site, "disaster", "Fire took the granary.", 8);
    chronicleCopyDay(realm, store, 13);
    expect(yearReviewDay(realm, store, per)).toBe(0);
    expect(yearReviewDay(realm, store, per + 1)).toBeGreaterThan(0);
    const r = store.records.get<YearReview>(reviewId(1, k))!.data;
    expect(r.numbers.births).toBe(1);
    expect(r.lines.join(" ")).toMatch(/Fire took the granary/);
    expect(yearReviews(store).length).toBeGreaterThan(0);
    expect(yearsCard(ctx(per + 1)).sections[0]!.title).toMatch(/Year 1/);
    // The player's copy keeps the count but only the happenings they heard of.
    const page = playerYearPast(realm, store, player, per + 2, per)!;
    expect(page.rows[0]!.text).toMatch(/1 born/);
    expect(page.rows.map((x) => x.text).join(" ")).not.toMatch(/granary/);
  });
});

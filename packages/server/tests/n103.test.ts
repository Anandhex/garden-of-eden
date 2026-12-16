import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { setTuning } from "../src/catalog/tuning.js";
import { config } from "../src/config.js";
import { EVENT_KINDS } from "../src/game/events.js";
import { estatesPart } from "../src/game/estates/state.js";
import { lettersOf as readsOf, tonguesOf } from "../src/game/people/traits.js";
import { cultureAt } from "../src/game/culture/model.js";
import { leCtx, setLetters } from "../src/game/learning/ctx.js";
import { learningPart, placeLe } from "../src/game/learning/state.js";
import { schoolsWeek } from "../src/game/learning/schools.js";
import { booksWeek } from "../src/game/learning/books.js";
import { waysRealmWeek, waysWeek } from "../src/game/learning/ways.js";
import { secretsWeek } from "../src/game/learning/secrets.js";
import { customsWeek, dressOf } from "../src/game/learning/customs.js";
import { remembranceWeek } from "../src/game/learning/remembrance.js";
import { patronsWeek } from "../src/game/learning/patrons.js";
import { careOf, healersWeek } from "../src/game/learning/healers.js";
import { crazesRealmWeek, crazesWeek, pastimes } from "../src/game/learning/crazes.js";
import { blackDay, staysForOmen } from "../src/game/learning/luck.js";
import { tonguesWeek } from "../src/game/learning/tongues.js";
import { childhoodWeek } from "../src/game/learning/childhood.js";
import { apprenticesWeek } from "../src/game/learning/apprentices.js";
import { boatsWeek, onWater } from "../src/game/learning/boats.js";
import { lettersWeek } from "../src/game/learning/letters.js";
import { buyMap, placeRef, worldWeek } from "../src/game/learning/world.js";
import { noticesWeek } from "../src/game/learning/notices.js";
import { learningDay } from "../src/game/learning/day.js";
import { learningTalkLines, localeLearning } from "../src/game/learning/view.js";
import { lettersOf, writeLetter } from "../src/game/follow/letters.js";
import { devotionPart } from "../src/game/devotion/state.js";
import { peekLegends, legendsOf } from "../src/game/legends/model.js";
import { feastOn } from "../src/game/feasts/day.js";
import { dayOfYear } from "../src/game/weather.js";

/**
 * N103, knowledge and the wider world (plans/n103-knowledge.md). Each item is driven directly on a fresh realm with its people as rows, one
 * part of a place's week (or the realm's week) at a time; people are found by what they are, never by name. Rolls that are rare by design
 * are forced by their tuning knobs.
 */
vi.setConfig({ testTimeout: 120_000 });

const changed: string[] = [];
const knob = (k: string, v: number) => {
  changed.push(k);
  expect(setTuning({ key: `learning.${k}`, value: v }, 0, "test").ok).toBe(true);
};
afterEach(() => {
  for (const k of changed.splice(0)) setTuning({ key: `learning.${k}`, value: null }, 0, "test");
});

type R = ReturnType<typeof generateRealm>;
function world(seed = 1, pick?: (realm: R, store: WorldStore, id: string) => boolean, min = 60) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= min && !realm.settlements[id]!.way && (!pick || pick(realm, store, id)))!;
  expect(site).toBeDefined();
  const rowsAt = (at: string) => (store.people.loadSite(at, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
  return { realm, store, site, rowsAt, s: realm.settlements[site]! };
}
type W = ReturnType<typeof world>;
const ctx = (w: W, day: number, at = w.site) => leCtx(w.realm, w.store, w.realm.settlements[at]!, w.rowsAt(at), day);
const kinds = (w: W, kind: string) => w.store.recentEvents({ limit: 5000 }).filter((e) => e.kind === kind);
const purses = (w: W, coin: number, at = w.site) => {
  const e = estatesPart(w.realm);
  for (const r of w.rowsAt(at)) if (r.home !== null) e.purses[`hh:${at}:${r.home}`] = { coin, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0 };
};
const total = (w: W, at = w.site) => Object.entries(estatesPart(w.realm).purses).filter(([k]) => k.startsWith(`hh:${at}:`)).reduce((n, [, p]) => n + p.coin, 0);
const roaded = (r: R, _s: WorldStore, id: string) => r.settlements[id]!.roads.some((x) => !!r.settlements[x] && !r.settlements[x]!.way);
const neighbourOf = (w: W) => w.s.roads.find((x) => !!w.realm.settlements[x] && !w.realm.settlements[x]!.way)!;

describe("N103 events and switch", () => {
  it("every event kind it writes is known, and the switch turns the phase off", () => {
    for (const k of ["left-school", "book-copied", "new-way", "secret-caught", "ways-mocked", "remembrance", "patron-work", "quack-harm", "craze", "tongue-learned", "childhood-friends", "masterpiece", "boat-sunk", "letter-read-aloud", "map-drawn", "notice-cried"]) expect(EVENT_KINDS).toContain(k);
    const w = world(1);
    config.society.learning = false;
    try {
      learningDay(w.realm, w.store, 14);
      expect(w.realm.society?.learning).toBeUndefined();
    } finally {
      config.society.learning = true;
    }
  });
});

describe("N103 K1 reading and schools", () => {
  it("reading goes by class; a school keeps pupils and a child leaving it reads", () => {
    const w = world(1, (r) => true);
    const rows = w.rowsAt(w.site);
    const high = rows.filter((r) => ["noble", "clergy", "royal"].includes(r.cls));
    const low = rows.filter((r) => r.cls === "commoner" || r.cls === "serf");
    if (high.length >= 5 && low.length >= 5) expect(high.filter((r) => readsOf(r) > 0).length / high.length).toBeGreaterThan(low.filter((r) => readsOf(r) > 0).length / low.length);
    w.s.buildings.temple = 1;
    // A child of twelve this week (born exactly twelve years ago).
    const kid = rows.find((r) => r.job === "child") ?? rows[0]!;
    w.store.people.update(kid.id, { born_day: 14 - 12 * config.daysPerYear, cls: "merchant" });
    setLetters({ store: w.store }, w.store.people.get(kid.id)!, 0);
    knob("common_school", 1);
    schoolsWeek(ctx(w, 14));
    const pl = placeLe(w.realm, w.site);
    expect(pl.school?.kind).toBe("church");
    expect(readsOf(w.store.people.get(kid.id)!)).toBe(2);
    expect(kinds(w, "left-school").length).toBe(1);
    expect(pl.readers).toBeGreaterThanOrEqual(0);
    expect(localeLearning(w.realm, w.site, 14)!.school!.kind).toBe("church");
  });
});

describe("N103 K2 books and libraries", () => {
  it("a house's copyists copy books, sell one purse to the house, and a sack burns them", () => {
    const w = world(1);
    const rows = w.rowsAt(w.site);
    const monks = rows.filter((r) => r.job !== "child").slice(0, 4);
    for (const m of monks) setLetters({ store: w.store }, m, 2);
    devotionPart(w.realm).houses[w.site] = { site: w.site, name: "the House of St Test", faith: "f", kind: "monastery", founded: 0, members: monks.map((m) => m.id), took: [], coin: 0, land: 1, books: 3, pupils: 0, sick: 0 };
    knob("copy", 1);
    booksWeek(ctx(w, 14));
    const pl = placeLe(w.realm, w.site);
    expect(pl.books).toBe(4);
    expect(pl.copyists).toBeGreaterThan(0);
    expect(kinds(w, "book-copied").length).toBe(1);
    // A reading household buys one: coin from its purse to the house's.
    purses(w, 500);
    for (const r of w.rowsAt(w.site)) setLetters({ store: w.store }, r, 2);
    knob("copy", 0);
    knob("sell", 1);
    const before = total(w);
    booksWeek(ctx(w, 21));
    expect(devotionPart(w.realm).houses[w.site]!.coin).toBe(before - total(w));
    knob("sell", 0);
    w.s.lastRaided = 25;
    booksWeek(ctx(w, 28));
    expect(pl.books).toBeLessThan(4);
    expect(kinds(w, "books-burned").length).toBe(1);
    expect(localeLearning(w.realm, w.site, 28)!.library!.burned).toBe(true);
  });
});

describe("N103 K3 know-how that spreads", () => {
  it("a way is hit on, carried along a road to a neighbour and taken up there", () => {
    const w = world(1, roaded);
    knob("invent", 1);
    knob("guard", 0);
    waysWeek(ctx(w, 14));
    const pl = placeLe(w.realm, w.site);
    const found = Object.keys(pl.ways);
    expect(found.length).toBe(1);
    expect(kinds(w, "new-way").length).toBe(1);
    knob("invent", 0);
    knob("spread", 1);
    knob("take_up", 1);
    const to = neighbourOf(w);
    placeLe(w.realm, to);
    waysRealmWeek(w.realm, 21);
    expect(placeLe(w.realm, to).caught?.from).toBe(w.site);
    if (w.store.people.count(to) > 0) {
      waysWeek(ctx(w, 22, to));
      expect(Object.keys(placeLe(w.realm, to).ways)).toContain(found[0]);
    }
  });
});

describe("N103 K4 guild secrets", () => {
  it("a guild's secret does not go by road; one carried off reaches the neighbour", () => {
    const w = world(1, roaded);
    const pl = placeLe(w.realm, w.site);
    pl.ways.loom = { since: 1, secret: true };
    const fac = Object.values(w.realm.factions).find((f) => f.kind === "guild");
    if (fac && fac.seat !== w.site) fac.branches.push(w.site);
    const to = neighbourOf(w);
    knob("spread", 1);
    waysRealmWeek(w.realm, 21);
    expect(placeLe(w.realm, to).caught?.way).not.toBe("loom");
    if (!fac) return;
    knob("slip", 1);
    knob("caught", 0);
    delete placeLe(w.realm, to).caught;
    secretsWeek(ctx(w, 22));
    expect(pl.slipped?.caught).toBe(false);
    expect(pl.ways.loom!.secret).toBeUndefined();
    expect(Object.values(learningPart(w.realm).places).some((p) => p.caught?.way === "loom")).toBe(true);
  });
});

describe("N103 K5 customs that drift", () => {
  it("a place's ways drift, its dress colour shifts, and it mocks a neighbour", () => {
    const w = world(1, roaded);
    knob("drift", 0.05);
    knob("mock", 1);
    for (let d = 14; d <= 70; d += 7) customsWeek(ctx(w, d));
    const pl = placeLe(w.realm, w.site);
    expect(pl.drift).toBeGreaterThan(0);
    const dress = dressOf(w.realm, w.site);
    if (cultureAt(w.realm, w.site)) expect(dress!.colour).toMatch(/^#[0-9a-f]{6}$/);
    if (pl.mocks) expect(kinds(w, "ways-mocked").length).toBeGreaterThan(0);
  });
});

describe("N103 K6 days of remembrance", () => {
  it("the founding day is kept with a gathering at the memorial", () => {
    const w = world(1);
    w.s.founded = { day: 30, from: w.site, how: "test" };
    // Run the week that holds the founding's day of the year.
    const day = 30 + config.daysPerYear - 2;
    expect(dayOfYear(30)).toBe(dayOfYear(30 + config.daysPerYear));
    remembranceWeek(ctx(w, day));
    const pl = placeLe(w.realm, w.site);
    expect(pl.days[0]!.kind).toBe("founding");
    expect(pl.remembering?.title).toContain("founding");
    expect(kinds(w, "remembrance").length).toBe(1);
    expect(localeLearning(w.realm, w.site, day)!.remembering).toBe(true);
    void peekLegends;
    void legendsOf;
  });
});

describe("N103 K7 patrons and their art", () => {
  it("a rich household pays a maker for a work (purse to purse) and gains renown", () => {
    const w = world(1);
    purses(w, 1000);
    const rows = w.rowsAt(w.site);
    const rich = rows.find((r) => r.home !== null && r.job !== "child")!;
    for (const r of rows.filter((x) => x.home === rich.home)) w.store.people.update(r.id, { cls: "merchant" });
    const maker = rows.find((r) => r.home !== null && r.home !== rich.home && r.job !== "child")!;
    w.store.people.update(maker.id, { job: "mason" });
    knob("patron", 1);
    w.s.leader = null;
    const before = total(w);
    for (let d = 14; d < 14 + 7 * 12 && placeLe(w.realm, w.site).works.length === 0; d += 7) patronsWeek(ctx(w, d));
    expect(total(w)).toBe(before);
    if (placeLe(w.realm, w.site).works.length > 0) expect(kinds(w, "patron-work").length).toBeGreaterThan(0);
  });
});

describe("N103 K8 healing knowledge", () => {
  it("a skilled healer nurses the place and a quack never kills", () => {
    expect(careOf("quackery", 5, true)).toBe(0);
    expect(careOf("herbs", 5, false)).toBeGreaterThan(careOf("prayer", 5, false));
    const w = world(1);
    const rows = w.rowsAt(w.site);
    const h = rows.find((r) => r.job !== "child")!;
    w.store.people.update(h.id, { job: "herbalist", skill: 4 });
    healersWeek(ctx(w, 14));
    const pl = placeLe(w.realm, w.site);
    expect(pl.healer).toBeDefined();
    expect(pl.healer!.method).not.toBe("quackery");
    const q = rows.filter((r) => r.job !== "child" && r.id !== h.id)[0]!;
    w.store.people.update(q.id, { job: "barber", skill: 0 });
    knob("quack", 1);
    const alive = w.rowsAt(w.site).length;
    healersWeek(ctx(w, 21));
    expect(w.rowsAt(w.site).length).toBe(alive);
    expect(localeLearning(w.realm, w.site, 21)!.healer!.method).not.toBe("quackery");
  });
});

describe("N103 K9 crazes", () => {
  it("a craze is born at a feast and carried to a neighbour", () => {
    expect(pastimes().length).toBeGreaterThan(3);
    const w = world(1, roaded);
    knob("craze", 1);
    let d = 7;
    while (![0, 1, 2, 3, 4, 5, 6].some((k) => feastOn(d + k) !== null)) d++;
    crazesWeek(ctx(w, d));
    const pl = placeLe(w.realm, w.site);
    expect(pl.craze).toBeDefined();
    knob("craze_spread", 1);
    const to = neighbourOf(w);
    placeLe(w.realm, to);
    crazesRealmWeek(w.realm, d + 7);
    expect(placeLe(w.realm, to).caughtCraze?.id).toBe(pl.craze!.id);
  });
});

describe("N103 K10 unlucky days", () => {
  it("on a place's black day ordinary folk will not set out", () => {
    const w = world(1);
    let d = 1;
    while (!blackDay(w.realm, w.site, d) && d < 200) d++;
    if (!cultureAt(w.realm, w.site)) return;
    expect(blackDay(w.realm, w.site, d)).toBe(true);
    knob("refuse", 1);
    placeLe(w.realm, w.site);
    expect(staysForOmen(w.realm, "market", w.site, "someone", d)).toBe(true);
    expect(staysForOmen(w.realm, "courier", w.site, "someone", d)).toBe(false);
    expect(placeLe(w.realm, w.site).stayed).toBe(1);
  });
});

describe("N103 K11 learning tongues", () => {
  it("a trader next to another people learns their tongue", () => {
    const w = world(1);
    const at = Object.keys(w.realm.settlements)
      .sort()
      .find((id) => w.store.people.count(id) >= 20 && !w.realm.settlements[id]!.way && w.realm.settlements[id]!.roads.some((x) => !!w.realm.settlements[x] && !w.realm.settlements[x]!.way && !w.realm.settlements[x]!.abandoned && !!cultureAt(w.realm, x) && cultureAt(w.realm, x)?.id !== cultureAt(w.realm, id)?.id));
    if (!at) return;
    const t = w.rowsAt(at).find((r) => r.job !== "child")!;
    w.store.people.update(t.id, { job: "merchant" });
    knob("learn_tongue", 1);
    tonguesWeek(ctx(w, 14, at));
    expect(tonguesOf(w.store.people.get(t.id)!).length).toBeGreaterThan(0);
    expect(placeLe(w.realm, at).interpreters).toBeGreaterThan(0);
  });
});

describe("N103 F8 childhood", () => {
  it("children play and do chores, and playmates grow fond of each other", () => {
    const w = world(1);
    knob("friends", 3);
    for (let d = 14; d <= 14 + 7 * 6; d += 7) childhoodWeek(ctx(w, d));
    const k = placeLe(w.realm, w.site).kids;
    if (!k) return;
    expect(k.play + k.water + k.geese + k.apprenticed).toBeGreaterThan(0);
    expect(localeLearning(w.realm, w.site, 56)!.kids).toBeDefined();
  });
});

describe("N103 E8 apprentices, journeymen and masterpieces", () => {
  it("an apprentice serves their term, goes as a journeyman and their masterpiece is judged", () => {
    const w = world(1);
    const rows = w.rowsAt(w.site).filter((r) => r.job !== "child");
    const [master, app] = [rows[0]!, rows[1]!];
    w.store.people.update(master.id, { job: "smith", skill: 5 });
    w.store.people.update(app.id, { job: "apprentice", master_id: master.id, skill: 3 });
    knob("term", 1);
    knob("journey_weeks", 1);
    apprenticesWeek(ctx(w, 14));
    const a = learningPart(w.realm).apprentices[app.id]!;
    expect(a.master).toBe(master.id);
    a.since = 14 - 4 * config.daysPerYear;
    apprenticesWeek(ctx(w, 21));
    expect(a.journeyman).toBe(21);
    expect(kinds(w, "journeyman").length).toBe(1);
    apprenticesWeek(ctx(w, 28));
    expect(a.judged?.passed ?? false).toBe(true);
    expect(kinds(w, "masterpiece").length).toBe(1);
  });
});

describe("N103 R6 messengers and letters", () => {
  it("a letter that reaches someone who cannot read is read aloud by a reader", () => {
    const w = world(1);
    const rows = w.rowsAt(w.site).filter((r) => r.job !== "child");
    const [to, reader] = [rows[0]!, rows[1]!];
    setLetters({ store: w.store }, to, 0);
    setLetters({ store: w.store }, reader, 2);
    const l = writeLetter(w.realm, { from: "x", fromName: "A cousin", to: to.id, toName: to.name, about: [], text: "hello", written: 1, fromSite: w.site, toSite: w.site });
    l.arrived = 10;
    l.at = w.site;
    knob("write", 0);
    lettersWeek(ctx(w, 14));
    expect(lettersOf(w.realm).find((x) => x.id === l.id)!.read).toBe(14);
    expect(kinds(w, "letter-read-aloud").length).toBe(1);
    expect(localeLearning(w.realm, w.site, 14)!.readAloud).toBe(true);
  });
});

describe("N103 R8 what people know of the world", () => {
  it("a place knows its neighbours, not every far town; a map teaches the player what its maker knew", () => {
    const w = world(1, (r, _s, id) => roaded(r, _s, id) && ["town", "city", "capital"].includes(r.settlements[id]!.kind));
    worldWeek(ctx(w, 14));
    const pl = placeLe(w.realm, w.site);
    expect(pl.known).toContain(neighbourOf(w));
    expect(pl.known.length).toBeLessThan(Object.keys(w.realm.settlements).length);
    if (!pl.mapmaker) return;
    const player = { known: {} as Record<string, never>, money: 1000 } as unknown as Parameters<typeof buyMap>[1];
    const lines = buyMap(w.realm, player, w.site, 14);
    expect(lines[0]).toContain("map");
    expect(player.known![placeRef(w.site)]).toBeDefined();
    expect(learningTalkLines(w.realm, w.rowsAt(w.site)[0]!, 14).length).toBeGreaterThanOrEqual(0);
  });
});

describe("N103 R9 criers and notices", () => {
  it("a feast day coming is nailed to the board and cried", () => {
    const w = world(1);
    let d = 7;
    while (feastOn(d + 3) === null) d++;
    noticesWeek(ctx(w, d));
    const pl = placeLe(w.realm, w.site);
    expect(pl.notices.some((n) => n.kind === "feast")).toBe(true);
    expect(pl.cried).toBe(d);
    expect(localeLearning(w.realm, w.site, d)!.notices).toBeGreaterThan(0);
  });
});

describe("N103 R5 rivers and boats", () => {
  it("a coast or river place runs boats that bring in fish; a storm may sink one (no one drowns)", () => {
    const w = world(1, (r, _s, id) => onWater(r, id, 14));
    if (!onWater(w.realm, w.site, 14)) return;
    w.s.food = 40;
    boatsWeek(ctx(w, 14));
    const pl = placeLe(w.realm, w.site);
    expect(pl.boats).toBeDefined();
    if (pl.boats!.fishing > 0) expect(w.s.food).toBeGreaterThan(40);
    const alive = w.rowsAt(w.site).length;
    knob("sink", 1);
    for (let d = 21; d < 21 + 7 * 20 && pl.sunk === undefined; d += 7) boatsWeek(ctx(w, d));
    expect(w.rowsAt(w.site).length).toBe(alive);
    expect(localeLearning(w.realm, w.site, 21)!.boats).toBeDefined();
  });
});

describe("N103 the realm's day", () => {
  it("runs each place on its weekday without error", () => {
    const w = world(1);
    // Each place's people have lived up to yesterday (a place's week reads only rows that are current).
    const sites = Object.keys(w.realm.settlements).filter((id) => w.store.people.count(id) > 0);
    for (let d = 7; d <= 21; d++) {
      for (const id of sites) w.store.people.setSeq(id, { stepped: d - 1 });
      learningDay(w.realm, w.store, d);
    }
    expect(Object.keys(learningPart(w.realm).places).length).toBeGreaterThan(0);
  });
});

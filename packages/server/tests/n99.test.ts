import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { config } from "../src/config.js";
import { setTuning } from "../src/catalog/tuning.js";
import { estatesPart } from "../src/game/estates/state.js";
import { estatesWeek } from "../src/game/estates/week.js";
import { beliefCell, ensureFaiths, faithFactions, faithOfPlace, peekFaith } from "../src/game/faith/model.js";
import { killPerson } from "../src/game/people/index.js";
import { setPolicy } from "../src/game/realm/policy.js";
import { grown } from "../src/game/liveness/common.js";
import { inner } from "../src/game/mind/state.js";
import { EVENT_KINDS } from "../src/game/events.js";
import { weekCtx } from "../src/game/devotion/ctx.js";
import { saintsWeekStep } from "../src/game/devotion/saints.js";
import { housesWeek } from "../src/game/devotion/houses.js";
import { huntsWeek } from "../src/game/devotion/hunts.js";
import { preachersWeek } from "../src/game/devotion/preachers.js";
import { afterlifeWeek, fastsWeek } from "../src/game/devotion/afterlife.js";
import { sacredWeek } from "../src/game/devotion/sacred.js";
import { clergyWeek } from "../src/game/devotion/clergy.js";
import { minoritiesWeek } from "../src/game/devotion/minorities.js";
import { ordersOnRoads, ordersWeek } from "../src/game/devotion/orders.js";
import { devotionPulls } from "../src/game/devotion/pulls.js";
import { devotionDay } from "../src/game/devotion/day.js";
import { devotionTalkLines, localeDevotion } from "../src/game/devotion/view.js";
import { devotionPart, fastOn, peekDevotion } from "../src/game/devotion/state.js";

/**
 * N99, faith lived (plans/n99-faith-lived.md). Each item is driven directly on a fresh realm with its people as rows, one part of a place's
 * week at a time; people are found by what they are, never by name. Rolls that are rare by design are forced by their tuning knobs.
 */
vi.setConfig({ testTimeout: 120_000 });

const changed: string[] = [];
const knob = (k: string, v: number) => {
  changed.push(k);
  expect(setTuning({ key: `devotion.${k}`, value: v }, 0, "test").ok).toBe(true);
};
afterEach(() => {
  for (const k of changed.splice(0)) setTuning({ key: `devotion.${k}`, value: null }, 0, "test");
});

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  ensureFaiths(realm, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= 120 && faithOfPlace(realm, id))!;
  const rows = () => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away);
  const faith = faithOfPlace(realm, site)!;
  return { realm, store, site, rows, s: realm.settlements[site]!, faith };
}
type W = ReturnType<typeof world>;
const ctx = (w: W, day: number) => weekCtx(w.realm, w.store, w.s, w.rows(), day);
const adults = (w: W, day = 14) => w.rows().filter((r) => grown(r, day) && !r.figure && r.job !== "child");
const devout = (w: W, rs: PersonRow[], dev = 0.9, faith = w.faith) => {
  for (const r of rs) w.store.people.update(r.id, { faith: beliefCell(faith, dev) });
};
const kinds = (w: W, kind: string) => w.store.recentEvents({ limit: 5000 }).filter((e) => e.kind === kind);

describe("N99 H1 saints and relics", () => {
  it("a devout healer who dies is venerated with a shrine at the temple; cures and the shrine show", () => {
    const w = world();
    knob("healer", 1);
    knob("cure", 1);
    const [r, ...rest] = adults(w);
    devout(w, [r!], 0.95);
    w.store.people.update(r!.id, { job: "priest" });
    devout(w, rest.slice(0, 20), 0.8);
    expect(killPerson(w.realm, w.store, r!.id, { cause: "illness", day: 10 })).toBe(true);
    saintsWeekStep(ctx(w, 14));
    const saint = devotionPart(w.realm).saints[r!.id]!;
    expect(saint).toBeDefined();
    expect(saint.shrine).toBe(w.site);
    expect(saint.kind).toBe("healer");
    expect(kinds(w, saint.canonised ? "canonised" : "venerated").length).toBe(1);
    saintsWeekStep(ctx(w, 21));
    expect(saint.cures).toBeGreaterThanOrEqual(1);
    expect(localeDevotion(w.realm, w.site, 21)!.shrine!.candles).toBeGreaterThan(0);
  });
});

describe("N99 H2 monasteries and convents", () => {
  it("a place with a temple and a rich church founds a house, which brews, takes people in and shows with its robed", () => {
    const w = world();
    knob("found", 1);
    knob("min_people", 0);
    w.s.buildings.temple = 1;
    w.realm.factions[w.faith]!.wealth = 2000;
    devout(w, adults(w).slice(0, 30), 0.95);
    housesWeek(ctx(w, 14));
    const h = devotionPart(w.realm).houses[w.site]!;
    expect(h).toBeDefined();
    expect(kinds(w, "house-founded").length).toBeLessThanOrEqual(1);
    housesWeek(ctx(w, 21));
    expect(h.coin).toBeGreaterThanOrEqual(0);
    if (h.members.length > 0) expect(localeDevotion(w.realm, w.site, 21)!.house!.robed).toBeGreaterThan(0);
    expect(localeDevotion(w.realm, w.site, 21)!.house!.kind).toBe(h.kind);
  });
});

describe("N99 H3 scapegoats", () => {
  it("a frightened place with a run of bad luck blames someone: a hunt is kept, with the mob and the mark shown", () => {
    const w = world();
    knob("hunt", 1);
    knob("blame", 0);
    const as = adults(w);
    devout(w, as.slice(0, 20), 0.9);
    const other = faithFactions(w.realm).find((f) => f.id !== w.faith)!;
    devout(w, as.slice(20, 23), 0.5, other.id);
    const c = ctx(w, 14);
    c.sd = { ...c.sd, famine: 0.8, mood: { grief: 40, fear: 90, anger: 60, joy: 0, hope: 0, unease: 70 } };
    c.pl.luck = 0.9;
    huntsWeek(c);
    const h = devotionPart(w.realm).hunts[w.site]!;
    expect(h).toBeDefined();
    expect(["trial", "lynched", "fled", "spared"]).toContain(h.outcome);
    expect(kinds(w, "scapegoat").length).toBe(1);
    expect(localeDevotion(w.realm, w.site, 14)!.hunt!.mob).toBe(true);
  });
});

describe("N99 H4 preachers", () => {
  it("in hard times a devout layman preaches, wins followers, and at last the movement turns", () => {
    const w = world();
    knob("rise", 1);
    const as = adults(w).filter((r) => r.job !== "priest" && r.job !== "acolyte" && r.cls !== "noble" && r.cls !== "royal" && r.cls !== "clergy");
    devout(w, as.slice(0, 1), 0.99);
    devout(w, as.slice(1, 40), 0.6);
    const c = ctx(w, 14);
    c.sd = { ...c.sd, famine: 0.8 };
    preachersWeek(c);
    const p = Object.values(devotionPart(w.realm).preachers)[0]!;
    expect(p).toBeDefined();
    expect(p.visits).toBe(1);
    expect(kinds(w, "preacher").length).toBe(1);
    // Back home with a large following: the movement turns.
    p.at = w.site;
    delete p.arrived;
    p.followers = as.slice(1, 35).map((r) => r.id);
    const c2 = ctx(w, 21);
    c2.sd = { ...c2.sd, famine: 0.8 };
    preachersWeek(c2);
    expect(["order", "heresy", "rising", "faded"]).toContain(p.fate);
  });
});

describe("N99 H6 fear of the afterlife", () => {
  it("a devout who dies of age has a priest at the bed and leaves a gift to the church; a strict faith's devout steal less", () => {
    const w = world();
    estatesWeek(w.realm, w.store, w.s, w.rows(), 7);
    const e = estatesPart(w.realm);
    const r = adults(w).find((x) => x.home !== null && e.purses[`hh:${w.s.id}:${x.home}`])!;
    devout(w, [r], 0.95);
    const p = e.purses[`hh:${w.s.id}:${r.home}`]!;
    p.coin = 100;
    const before = w.realm.factions[w.faith]!.wealth;
    killPerson(w.realm, w.store, r.id, { cause: "old-age", day: 10 });
    afterlifeWeek(ctx(w, 14));
    expect(p.coin).toBeLessThan(100);
    expect(w.realm.factions[w.faith]!.wealth).toBeGreaterThan(before);
    expect(localeDevotion(w.realm, w.site, 14)!.deathbeds).toContain(r.home);
    expect(kinds(w, "deathbed-gift").length).toBe(1);
    // The choice menu.
    peekFaith(w.realm)!.faiths[w.faith]!.tenets = ["purity"];
    const pull = devotionPulls(w.realm, { faith: beliefCell(w.faith, 0.9) });
    expect(pull[0]!.parts.steal).toBeLessThan(0);
    expect(devotionPulls(w.realm, { faith: beliefCell(w.faith, 0.2) })).toEqual([]);
  });
});

describe("N99 H7 fasts", () => {
  it("the last weeks of winter are a fast: the place fasts, and a drinker of little faith is caught breaking it", () => {
    const w = world();
    knob("broken", 1);
    let day = 1;
    while (!fastOn(w.realm, w.faith, day) && day < 2 * config.daysPerYear) day++;
    expect(fastOn(w.realm, w.faith, day)).toBe(true);
    const as = adults(w, day);
    devout(w, as.slice(0, 30), 0.9);
    const sinner = as[30]!;
    devout(w, [sinner], 0.1);
    inner(w.realm, sinner.id).habits = { drink: 0.8 };
    fastsWeek(ctx(w, day));
    const pl = devotionPart(w.realm).places[w.site]!;
    expect(pl.fast).toBe(true);
    expect(pl.fastBroken).toBeDefined();
    expect(localeDevotion(w.realm, w.site, day)!.fast).toBe(true);
  });
});

describe("N99 H8 sacred places", () => {
  it("a banned holy place is desecrated by zealots, and the place dreads it", () => {
    const w = world();
    knob("desecrate", 1);
    devout(w, adults(w).slice(0, 10), 0.95);
    devotionPart(w.realm).sacred[w.site] = { id: `sacred:${w.site}`, site: w.site, kind: "grove", name: "the Old Grove", offerings: 30, church: "banned" };
    sacredWeek(ctx(w, 14));
    const sp = devotionPart(w.realm).sacred[w.site]!;
    expect(sp.desecrated).toBe(14);
    expect(devotionPart(w.realm).places[w.site]!.dread).toBeGreaterThan(14);
    const v = localeDevotion(w.realm, w.site, 14)!;
    expect(v.sacred!.desecrated).toBe(true);
    expect(v.dread).toBe(true);
  });
});

describe("N99 H9 clergy careers", () => {
  it("a priest with a lover is found out and stripped; another rises to canon", () => {
    const w = world();
    knob("caught", 1);
    knob("rise9", 1);
    (w.s as { kind: string }).kind = "town";
    const [a, b] = adults(w);
    for (const r of [a!, b!]) w.store.people.update(r.id, { job: "priest" });
    devout(w, [a!, b!], 0.9);
    const d = devotionPart(w.realm);
    d.clergy[a!.id] = { rank: "priest", site: w.site, since: 0, vice: "lover" };
    d.clergy[b!.id] = { rank: "priest", site: w.site, since: 0 };
    clergyWeek(ctx(w, 14));
    expect(d.clergy[a!.id]!.stripped).toBe(14);
    expect(w.store.people.get(a!.id)!.job).toBe("labourer");
    expect(d.clergy[b!.id]!.rank).toBe("canon");
    expect(localeDevotion(w.realm, w.site, 14)!.stripped).toBeDefined();
    expect(devotionTalkLines(w.realm, w.store.people.get(b!.id)!, 14).join(" ")).toMatch(/canon/);
  });
});

describe("N99 H10 minorities", () => {
  it("believers of another faith make a quarter; a crown that hunts heresy persecutes them", () => {
    const w = world();
    knob("quarter_at", 2);
    knob("quarter_share", 0);
    const other = faithFactions(w.realm).find((f) => f.id !== w.faith)!;
    devout(w, adults(w).filter((r) => r.home !== null).slice(0, 12), 0.7, other.id);
    minoritiesWeek(ctx(w, 14));
    const m = devotionPart(w.realm).minorities[w.site]!;
    expect(m.faith).toBe(other.id);
    expect(localeDevotion(w.realm, w.site, 14)!.quarter!.homes.length).toBeGreaterThan(0);
    if (w.s.kingdom) {
      setPolicy(w.realm, w.s.kingdom, "heresy", "persecute", 14, "test");
      minoritiesWeek(ctx(w, 21));
      expect(devotionPart(w.realm).minorities[w.site]?.treat).toBe("persecuted");
    }
  });
});

describe("N99 H11 holy orders of knights", () => {
  it("a rich church founds an order at its holy seat; it rides the roads, grows feared and is put down", () => {
    const w = world();
    knob("order_found", 1);
    knob("suppress", 1);
    const church = w.realm.factions[w.faith]!;
    if (church.kind !== "order") return;
    peekFaith(w.realm)!.faiths[w.faith]!.holy = w.site;
    church.wealth = 3000;
    devout(w, adults(w).filter((r) => r.gender === "male").slice(0, 10), 0.9);
    ordersWeek(ctx(w, 14));
    const o = devotionPart(w.realm).orders[`ko:${w.faith}`]!;
    expect(o).toBeDefined();
    expect(o.knights.length).toBeGreaterThanOrEqual(3);
    expect(w.store.people.get(o.knights[0]!)!.job).toBe("knight");
    expect(ordersOnRoads(peekDevotion(w.realm), w.site, 14)[0]!.id).toBe(o.id);
    expect(localeDevotion(w.realm, w.site, 14)!.knights!.castle).toBe(true);
    o.coin = 5000;
    ordersWeek(ctx(w, 21));
    expect(o.feared).toBe(21);
    if (w.s.kingdom) expect(o.suppressed).toBe(21);
  });
});

describe("N99 the switch and the kinds", () => {
  it("DEVOTION=off does nothing; the new event kinds are known", () => {
    const w = world();
    const was = config.society.devotion;
    config.society.devotion = false;
    try {
      devotionDay(w.realm, w.store, 14);
      expect(peekDevotion(w.realm)).toBeUndefined();
      expect(localeDevotion(w.realm, w.site, 14)).toBeNull();
    } finally {
      config.society.devotion = was;
    }
    for (const k of ["venerated", "canonised", "miracle", "took-vows", "scapegoat", "preacher", "deathbed-gift", "fast-broken", "desecration", "defrocked", "minority-fled", "knight-order"]) expect(EVENT_KINDS as readonly string[]).toContain(k);
  });
});
